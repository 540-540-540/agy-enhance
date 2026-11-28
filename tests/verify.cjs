'use strict';
/*
 * persistent-9.0.2 跨环境零依赖回归验证套件。
 * 同时支持在“源码仓库态（未安装）”与“已部署运行态（~/.antigravity/user-enhancements）”下直接执行：
 *   node tests/verify.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const firstExisting = names => names.map(n => path.join(root, n)).find(p => fs.existsSync(p));

const dictionary = readJSON(path.join(root, 'zh-CN.json'));
const config = readJSON(firstExisting(['config.json', 'config.example.json']));
const fonts = readJSON(firstExisting(['ui-fonts.json', 'ui-fonts.default.json']));
const preferences = readJSON(firstExisting(['preferences.json', 'preferences.default.json']));
const enhancementSource = fs.readFileSync(path.join(root, 'enhancements.js'), 'utf8');
const bootstrapPath = path.join(root, 'bootstrap.cjs');
const temporary = path.join(process.env.TEMP || process.env.TMP || '.', 'ag-verify-' + process.pid);

let passed = 0;
function ok(message) {
  passed++;
  console.log('PASS ' + message);
}
function hasChinese(value) {
  return typeof value === 'string' && /[\u4e00-\u9fff]/.test(value);
}

fs.mkdirSync(temporary, {recursive: true});

try {
  // 若在源码仓库态运行（尚无 config.json / ui-fonts.json），在临时副本目录构造与运行态一致的加载沙箱
  const sandboxRoot = fs.existsSync(path.join(root, 'config.json')) ? root : path.join(temporary, 'sandbox-root');
  if (sandboxRoot !== root) {
    fs.mkdirSync(sandboxRoot, {recursive: true});
    for (const file of ['bootstrap.cjs', 'enhancements.js', 'maintain.py', 'zh-CN.json']) {
      fs.copyFileSync(path.join(root, file), path.join(sandboxRoot, file));
    }
    fs.writeFileSync(path.join(sandboxRoot, 'config.json'), JSON.stringify(config, null, 2));
    fs.writeFileSync(path.join(sandboxRoot, 'ui-fonts.json'), JSON.stringify(fonts, null, 2));
    fs.writeFileSync(path.join(sandboxRoot, 'preferences.json'), JSON.stringify(preferences, null, 2));
  }

  const enhancementModule = path.join(temporary, 'enhancements.verify.cjs');
  fs.writeFileSync(enhancementModule, enhancementSource
    .replace('/*__AG_TRANSLATIONS__*/ {}', () => JSON.stringify(dictionary))
    .replace(/\/\*__AG_FONT_CONFIG__\*\/ \{[^\n]+\}/, () => JSON.stringify(fonts))
    .replace('/*__AG_CONTEXT_DEFAULTS__*/ {}', () => JSON.stringify(config.contextDefaults ?? {}))
    .replace('/*__AG_USER_PREFERENCES__*/ {}', () => JSON.stringify(preferences)));
  const enhancement = require(enhancementModule);
  assert.equal(typeof enhancement.translateText, 'function');
  assert.equal(typeof enhancement.theoreticalContextMax, 'function');
  assert.equal(typeof enhancement.showThinkingEffort, 'function');
  assert.match(enhancementSource, /version:'persistent-9\.0\.2'/);

  // ---------------------------------------------------------------------------
  // 1. 词典与术语纯净度
  // ---------------------------------------------------------------------------
  const rawBytes = fs.readFileSync(path.join(root, 'zh-CN.json'));
  assert.notEqual(rawBytes[0], 0xef, 'zh-CN.json 不应含 UTF-8 BOM');
  assert.equal(rawBytes[0], 0x7b, 'zh-CN.json 应以 { 开头');
  const entries = Object.entries(dictionary);
  assert.ok(entries.length >= 1550, `词条数量过少：${entries.length}`);
  assert.equal(entries.filter(([, value]) => hasChinese(value) && value.includes('智能体')).length, 0,
    '词典中不应包含“智能体”');
  const agentKeys = entries.filter(([key]) => /(agent|coordinator|chief of staff)/i.test(key));
  assert.ok(agentKeys.length > 0, '缺少 Agent 相关词条');
  for (const [key, value] of agentKeys) {
    assert.ok(!String(value).includes('代理'), `${key} 的译文不应使用“代理”：${value}`);
  }
  for (const [key, value] of entries.filter(([key]) => /proxy/i.test(key))) {
    assert.ok(!/智能体|Agent/.test(String(value)), `${key} 的网络代理译文不应被 Agent 术语污染：${value}`);
  }
  ok(`词典纯净度（${entries.length} 条，0 处“智能体”，${agentKeys.length} 条 Agent 词条无“代理”）`);

  const literals = ['Sparkles', 'Wrench', 'Shield', 'Sliders', 'run_command', 'src/index.ts', 'app.asar'];
  for (const literal of literals) {
    assert.equal(enhancement.translateText(literal), literal, `${literal} 不应被误翻译`);
  }
  assert.equal(enhancement.translateText('Proxy'), 'Proxy', '未收录的 Proxy 不应被误翻');
  ok(`图标名/代码标识原样返回（${literals.length} 项）`);

  // ---------------------------------------------------------------------------
  // 2. 双进程大小写归一化与动态句式
  // ---------------------------------------------------------------------------
  const caseLabels = ['copy file path', 'open in new tab', 'context and quota indicator',
    'outside of folders file access policy'];
  for (const label of caseLabels) {
    const translated = enhancement.translateText(label);
    assert.ok(hasChinese(translated) && translated !== label,
      `enhancements.translateText(${JSON.stringify(label)}) 未命中：${translated}`);
  }
  ok(`enhancements 大小写归一化（${caseLabels.length} 条句首小写变体）`);

  assert.equal(enhancement.translateText('Select Sidebar Item 3'), '选择侧栏第 3 项');
  assert.equal(enhancement.translateText("Don't show this for 7 days"), '7 天内不再显示');
  assert.equal(enhancement.translateText('Gemini 5 Xenon (Extra High)'), 'Gemini 5 Xenon（极高）');
  ok('enhancements 动态句式（3 条）');

  const defaultModels = Object.freeze({geminiModelsOnly: true, hideThinkingEffort: true});
  const getCache = new Map();
  const features = {get: name => getCache.get(name) ?? (name === 'models' ? defaultModels : undefined), getCache};
  assert.equal(enhancement.showThinkingEffort(features), false);
  const shownModels = getCache.get('models');
  assert.deepEqual(shownModels, {...defaultModels, hideThinkingEffort: false});
  assert.equal(defaultModels.hideThinkingEffort, true);
  assert.equal(enhancement.showThinkingEffort(features), false);
  assert.equal(getCache.get('models'), shownModels);
  getCache.clear();
  assert.equal(enhancement.showThinkingEffort(features), false);
  const oldModels = {geminiModelsOnly: true};
  getCache.set('models', oldModels);
  assert.equal(enhancement.showThinkingEffort(features), undefined);
  assert.equal(getCache.get('models'), oldModels);
  assert.equal(enhancement.translateText('Thinking effort'), '思考强度');
  ok('恢复原生思考强度选择开关（不可变覆盖 + 兼容旧版）');

  const stub = path.join(temporary, 'node_modules', 'electron');
  fs.mkdirSync(stub, {recursive: true});
  fs.writeFileSync(path.join(stub, 'package.json'),
    JSON.stringify({name: 'electron', version: '0.0.0', main: 'index.js'}));
  fs.writeFileSync(path.join(stub, 'index.js'), `'use strict';
const app = {on(){}, getVersion(){return '2.35.2';}, getPath(){return process.env.TEMP || process.cwd();}, isPackaged: false};
const ipcMain = {handle(){return {};}, on(){}};
class BaseWindow {static getAllWindows(){return [];}}
class BrowserWindow {static getAllWindows(){return [];}}
class Notification {show(){}}
class MenuItem {constructor(options){Object.assign(this, options || {});}}
class Menu {static getApplicationMenu(){return null;} static setApplicationMenu(){} static buildFromTemplate(){return new Menu();}}
class Tray {}
module.exports = {app, ipcMain, BaseWindow, BrowserWindow, webContents: {getAllWebContents(){return [];}},
  Notification, Menu, MenuItem, Tray};
`);
  const bootstrapTarget = path.join(sandboxRoot, 'bootstrap.cjs');
  const bootstrapChild = path.join(temporary, 'bootstrap-child.cjs');
  fs.writeFileSync(bootstrapChild, `'use strict';
const bootstrap = require(process.argv[2]);
const labels = JSON.parse(process.argv[3]);
const out = {};
for (const label of labels) out[label] = bootstrap.translateLabel(label);
process.stdout.write(JSON.stringify(out));
`);
  const child = spawnSync(process.execPath, [bootstrapChild, bootstrapTarget, JSON.stringify(caseLabels)], {
    encoding: 'utf8', timeout: 120000,
    env: {...process.env, NODE_PATH: path.join(temporary, 'node_modules')}
  });
  assert.equal(child.status, 0, 'bootstrap.translateLabel 子进程失败：' + (child.stderr || ''));
  const labels = JSON.parse(child.stdout);
  for (const label of caseLabels) {
    assert.ok(hasChinese(labels[label]) && labels[label] !== label,
      `bootstrap.translateLabel(${JSON.stringify(label)}) 未命中：${labels[label]}`);
    assert.equal(labels[label], enhancement.translateText(label),
      `双进程归一化结果不一致：${label}`);
  }
  ok(`bootstrap.translateLabel 大小写归一化（${caseLabels.length} 条，与渲染层一致）`);

  // ---------------------------------------------------------------------------
  // 3. 跨代模型上限计算与数值简写格式化
  // ---------------------------------------------------------------------------
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 1048576, maxOutputTokens: 262144}), 786432);
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 1048576, maxOutputTokens: 32768}), 900000);
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 2097152, maxOutputTokens: 32768}), 2031616);
  assert.equal(enhancement.formatCompactTokens(29340), '29.3K');
  assert.equal(enhancement.formatCompactTokens(786432), '786.4K');
  assert.equal(enhancement.formatCompactTokens(1048576), '1.05M');
  ok('theoreticalContextMax 与 K/M 紧凑格式化');

  // ---------------------------------------------------------------------------
  // 4. 默认/当前偏好合法性与 ASAR 内存构建自检
  // ---------------------------------------------------------------------------
  const windows = preferences.contextWindows;
  assert.equal(preferences.language, 'zh-CN');
  assert.equal(windows.argon, '900K', 'argon 默认档位应为 900K');
  assert.equal(windows.carbon, '768K', 'carbon 默认档位应为 768K');
  assert.equal(windows['orchestrator-argon'], '900K');
  for (const [key, value] of Object.entries(windows)) {
    assert.ok(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key), `不应包含会话 UUID 键：${key}`);
    assert.match(value, /^(?:default|\d+(?:\.\d+)?[KM])$/i, `窗口值不合法：${key}=${value}`);
  }
  ok('上下文默认偏好（全家族最高档、无 UUID 堆积）');

  const python = [process.env.AG_PYTHON, 'python', 'python3', 'py']
    .filter(Boolean)
    .find(candidate => spawnSync(candidate, ['-c', 'import sys; raise SystemExit(0 if sys.version_info >= (3,9) else 1)'],
      {encoding: 'utf8'}).status === 0);
  assert.ok(python, '未找到可用的 Python 3.9+ 解释器');

  const backupsDir = path.join(root, 'backups');
  const realBackups = fs.existsSync(backupsDir)
    ? fs.readdirSync(backupsDir).filter(f => /^app-.*\.original\.asar$/.test(f)).sort()
    : [];
  const latestBackup = realBackups.length ? path.join(backupsDir, realBackups[realBackups.length - 1]) : '';

  const archiveCheck = `
import hashlib, json, struct, sys
from pathlib import Path

root = Path(${JSON.stringify(sandboxRoot.replace(/\\/g, '/'))})
sys.path.insert(0, str(root))
import maintain

backup_str = ${JSON.stringify(latestBackup.replace(/\\/g, '/'))}
backup_path = Path(backup_str) if backup_str else None
if backup_path and backup_path.is_file():
    data = backup_path.read_bytes()
    mode = 'real-backup'
else:
    # 源码仓库态：在内存中构造带 SHA256 integrity 的合成最小 Antigravity ASAR 进行无损打包测试
    pkg = json.dumps({'name': 'antigravity', 'version': '2.36.0', 'main': 'dist/main.js'}).encode('utf-8')
    main_js = b'"use strict";\\nconst { app } = require("electron");\\n'
    preload_js = b'const { contextBridge } = require("electron"); globalThis.nativeStorage = {}; globalThis.electronNative = {};'
    def sha_meta(buf):
        h = hashlib.sha256(buf).hexdigest()
        return {'algorithm': 'SHA256', 'hash': h, 'blockSize': 4194304, 'blocks': [h]}
    payload = pkg + main_js + preload_js
    header = {
        'files': {
            'package.json': {'size': len(pkg), 'offset': '0', 'integrity': sha_meta(pkg)},
            'dist': {'files': {
                'main.js': {'size': len(main_js), 'offset': str(len(pkg)), 'integrity': sha_meta(main_js)},
                'preload.js': {'size': len(preload_js), 'offset': str(len(pkg) + len(main_js)), 'integrity': sha_meta(preload_js)},
            }}
        }
    }
    raw = json.dumps(header, separators=(',', ':')).encode('utf-8')
    pad = bytes((-len(raw)) % 4)
    pickle = struct.pack('<II', 4 + len(raw) + len(pad), len(raw)) + raw + pad
    data = struct.pack('<II', 4, len(pickle)) + pickle + payload
    mode = 'synthetic-asar'

prepared, version = maintain.build_archive(data, root / 'bootstrap.cjs')
assert prepared is not None, 'First build_archive must return patched bytes'
second, version2 = maintain.build_archive(prepared, root / 'bootstrap.cjs')
assert second is None and version2 == version, 'Idempotency check failed'
print(json.dumps({'ok': True, 'mode': mode, 'version': version}))
`;
  const archive = spawnSync(python, ['-c', archiveCheck], {encoding: 'utf8', cwd: sandboxRoot, timeout: 180000});
  assert.equal(archive.status, 0, 'maintain.build_archive 校验失败：' + (archive.stderr || ''));
  const result = JSON.parse(archive.stdout.trim().split(/\r?\n/).pop());
  assert.equal(result.ok, true);
  ok(`maintain.build_archive 无损打包与幂等校验（${result.mode} · v${result.version}）`);
} finally {
  try { fs.rmSync(temporary, {recursive: true, force: true}); } catch {}
}

console.log(`OK persistent-9.0.2 verify: ${passed} groups passed`);
