'use strict';
/*
 * agy-enhance 跨环境零依赖回归验证套件。
 * 同时支持在“源码仓库态（未安装）”与“已部署运行态（~/.antigravity/user-enhancements）”下直接执行：
 *   node tests/verify.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {runInNewContext} = require('node:vm');

const root = path.resolve(__dirname, '..');
const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const firstExisting = names => names.map(n => path.join(root, n)).find(p => fs.existsSync(p));

const dictionary = readJSON(path.join(root, 'zh-CN.json'));
const config = readJSON(firstExisting(['config.json', 'config.example.json']));
const fonts = readJSON(firstExisting(['ui-fonts.json', 'ui-fonts.default.json']));
const preferences = readJSON(firstExisting(['preferences.json', 'preferences.default.json']));
const enhancementSource = fs.readFileSync(path.join(root, 'enhancements.js'), 'utf8');
const rendererVersion = enhancementSource.match(/version:\s*['"]persistent-(\d+\.\d+\.\d+)['"]/)?.[1];
assert.ok(rendererVersion, '找不到补丁运行版本');
const bootstrapPath = path.join(root, 'bootstrap.cjs');
const bootstrapSource = fs.readFileSync(bootstrapPath, 'utf8');

let passed = 0;
function ok(message) {
  passed++;
  console.log('PASS ' + message);
}
function hasChinese(value) {
  return typeof value === 'string' && /[\u4e00-\u9fff]/.test(value);
}

const rendererSource = enhancementSource
  .replace('/*__AG_TRANSLATIONS__*/ {}', () => JSON.stringify(dictionary))
  .replace(/\/\*__AG_FONT_CONFIG__\*\/ \{[^\n]+\}/, () => JSON.stringify(fonts))
  .replace('/*__AG_CONTEXT_DEFAULTS__*/ {}', () => JSON.stringify(config.contextDefaults ?? {}))
  .replace('/*__AG_USER_PREFERENCES__*/ {}', () => JSON.stringify(preferences));

const Node = {ELEMENT_NODE: 1, TEXT_NODE: 3};
const NodeFilter = {SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2};
function splitSelector(value, delimiter) {
  let depth = 0, start = 0;
  const parts = [];
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (depth === 0 && char === delimiter) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

class Text {
  nodeType = Node.TEXT_NODE;
  constructor(value) { this.nodeValue = value; }
  get textContent() { return this.nodeValue; }
  get isConnected() { return this.parentElement?.isConnected ?? false; }
  get previousSibling() {
    const siblings = this.parentElement.childNodes;
    return siblings[siblings.indexOf(this) - 1] ?? null;
  }
}

class Element {
  nodeType = Node.ELEMENT_NODE;
  childNodes = [];
  dataset = {};
  constructor(tag, attributes = {}, content = []) {
    this.tagName = tag.toUpperCase();
    this.attributes = {...attributes};
    this.append(...content);
  }
  get children() { return this.childNodes.filter(node => node.nodeType === Node.ELEMENT_NODE); }
  get textContent() { return this.childNodes.map(node => node.textContent).join(''); }
  set textContent(value) { this.childNodes = []; this.append(value); }
  get isConnected() { return this.tagName === 'HTML' || (this.parentElement?.isConnected ?? false); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...nodes) {
    for (const item of nodes) {
      const node = typeof item === 'string' ? new Text(item) : item;
      node.parentElement = this;
      this.childNodes.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  remove() {
    const siblings = this.parentElement.childNodes;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  matches(selector) {
    return splitSelector(selector, ',').some(part => {
      const direct = splitSelector(part, '>');
      if (direct.length > 1) {
        return this.matches(direct.pop()) && this.parentElement?.matches(direct.join(' > '));
      }
      const descendant = splitSelector(part, ' ').filter(Boolean);
      if (descendant.length > 1) {
        return this.matches(descendant.pop()) && !!this.parentElement?.closest(descendant.join(' '));
      }
      const [base, ...pseudos] = splitSelector(part, ':');
      if (pseudos.length) {
        return (!base || this.matches(base)) && pseudos.every(pseudo => {
          if (pseudo.startsWith('is(')) return this.matches(pseudo.slice(3, -1));
          if (pseudo.startsWith('not(')) return !this.matches(pseudo.slice(4, -1));
          const directChild = /^has\(>\s*(.+)\)$/.exec(pseudo);
          return directChild && this.children.some(child => child.matches(directChild[1]));
        });
      }
      if (part.startsWith('.')) return this.getAttribute('class')?.split(/\s+/).includes(part.slice(1));
      const attribute = /^\[([^=^\]]+)(?:(\^?=)"([^"]*)")?\]$/.exec(part);
      if (!attribute) return this.tagName === part.toUpperCase();
      const [, name, operator, expected] = attribute;
      const actual = this.getAttribute(name);
      if (actual === null) return false;
      if (operator === '^=') return actual.startsWith(expected);
      return !operator || actual === expected;
    });
  }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
}

function domFixture(view) {
  const body = new Element('body', {}, [view]);
  const head = new Element('head');
  const documentElement = new Element('html', {}, [head, body]);
  function* descendants(element) {
    for (const child of element.children) {
      yield child;
      yield* descendants(child);
    }
  }
  const document = {body, head, documentElement,
    createElement: tag => new Element(tag),
    getElementById: id => [...descendants(documentElement)].find(node => node.id === id) ?? null,
    querySelectorAll: selector => [...descendants(documentElement)].filter(node => node.matches(selector)),
    createTreeWalker(root, whatToShow, filter) {
      assert.equal(whatToShow, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      function* walk(element) {
        for (const child of element.childNodes) {
          if (filter.acceptNode(child) === NodeFilter.FILTER_REJECT) continue;
          yield child;
          if (child.nodeType === Node.ELEMENT_NODE) yield* walk(child);
        }
      }
      const nodes = walk(root);
      return {currentNode: root, nextNode() { return (this.currentNode = nodes.next().value ?? null); }};
    }
  };
  let observed, scheduled;
  const storage = new Map();
  const globals = {Node, NodeFilter, document,
    localStorage: {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)},
    getComputedStyle: () => ({fontFamily: 'sans-serif', getPropertyValue: () => ''}),
    MutationObserver: class {
      constructor(callback) { observed = callback; }
      observe() {}
      disconnect() {}
    },
    console, addEventListener() {}, removeEventListener() {}, setInterval() {}, clearInterval() {},
    setTimeout(callback) { scheduled = callback; return 1; }, clearTimeout() { scheduled = undefined; }
  };
  return {globals, mutate(records) {
    observed(records);
    const run = scheduled;
    scheduled = undefined;
    run?.();
  }};
}

async function verifyLocalization() {
  const testId = id => ({'data-testid': id});
  const indicatorLabel = 'Context window 72% full';
  const indicator = new Element('button', {...testId('context-usage-indicator'), 'aria-label': indicatorLabel});
  const used = new Element('span', {}, ['72', '% used']);
  const counts = new Element('span', {}, ['566.3K', ' of', ' ', '786.4K', ' tokens']);
  const left = new Element('span', {}, ['85', '% left']);
  const resets = new Element('span', {}, ['Resets in 15m']);
  const contextPanel = new Element('div', testId('context-usage-panel'), [used, counts]);
  const quotaPanel = new Element('div', testId('model-quota-panel'), [left, resets]);
  const siblingFallback = new Element('span', {}, ['80', '% left']);
  const standalone = new Element('span', {}, ['% left']);
  const split = [used, counts, left, siblingFallback, standalone];
  const originalSplitText = split.map(element => element.childNodes.map(node => node.nodeValue));

  const welcomeText = "Here's how you and your agents work together";
  const compactedText = 'The conversation was compacted while generating this response.';
  const helpLabel = 'View 3 help items and 2 side questions';
  const welcome = new Element('div', {}, [welcomeText]);
  const compacted = new Element('div', {}, [compactedText]);
  const status = new Element('div', {'aria-label': helpLabel}, ['In progress']);
  const guarded = [new Element('div', {class: 'markdown'}), new Element('div', {class: 'cursor-edit'}),
    new Element('span', {class: 'font-mono'}), new Element('pre'), new Element('code'),
    new Element('div', {contenteditable: 'true'}),
    ...['planner-response-text', 'user-message-content', 'side-question-question', 'side-question-followup-user',
      'side-question-answer', 'side-question-followup-thinking', 'step-plan-item', 'feed-details-plan-content',
      'comment-card-text', 'attached-context-pill'].map(id => new Element('div', testId(id)))];
  for (const container of guarded) container.append(new Element('span', {title: 'In progress'}, ['In progress']));

  const rawQuestion = new Element('span', {class: 'line-clamp-2', title: 'In progress'}, ['In progress']);
  const rawResponse = new Element('span', {class: 'line-clamp-3'}, ['In progress']);
  const emptyPreview = new Element('span', {class: 'line-clamp-2'}, [new Element('span', {}, ['No message text'])]);
  const navigatorCard = new Element('button', testId('conversation-navigator-card'), [rawQuestion, rawResponse]);
  const emptyCard = new Element('button', testId('conversation-navigator-card'), [emptyPreview]);
  const generatedTitle = new Element('span', {'data-titled': 'true'}, ['In progress']);
  const untitledLabel = new Element('span', {}, ['In progress']);
  const rawGroupPreview = new Element('span', {class: 'min-w-0 truncate text-secondary-foreground'}, ['In progress']);
  const group = new Element('div', testId('conversation-navigator-group-card'), [
    new Element('button', testId('conversation-navigator-group-card-header'), [generatedTitle, untitledLabel]),
    new Element('ul', {}, [new Element('li', {}, [new Element('button', {}, [rawGroupPreview])])])
  ]);
  const sideTitle = new Element('span', testId('side-question-tab-header-name'), [new Element('span', {}, ['In progress'])]);
  const rawNavigation = [rawQuestion, rawResponse, generatedTitle, rawGroupPreview, sideTitle];
  const view = new Element('section', testId('conversation-view'),
    [indicator, contextPanel, quotaPanel, siblingFallback, standalone, welcome, compacted, status,
      ...guarded, navigatorCard, emptyCard, group, sideTitle]);
  const {globals, mutate} = domFixture(view);
  await runInNewContext(rendererSource, globals, {filename: 'enhancements.dom-fixture.js'});
  const live = globals.__antigravityEnhancements;
  assert.equal(live.version, 'persistent-' + rendererVersion);
  try {
    assert.equal(indicator.getAttribute('aria-label'), '上下文窗口已用 72%');
    assert.equal(used.textContent, '72% 已用');
    assert.equal(counts.textContent, '566.3K / 786.4K tokens');
    assert.equal(left.textContent, '85% 剩余');
    assert.equal(siblingFallback.textContent, '80% 剩余');
    assert.equal(standalone.textContent, '% left');
    assert.equal(resets.textContent, '15 分钟后重置');

    const nextReset = 'Resets in <1m';
    const nextIndicatorLabel = 'Context window 84% full';
    const resetText = resets.childNodes[0];
    resetText.nodeValue = nextReset;
    indicator.setAttribute('aria-label', nextIndicatorLabel);
    mutate([{target: resetText, type: 'characterData'}, {target: indicator, type: 'attributes'}]);
    assert.equal(resets.textContent, '不到 1 分钟后重置');
    assert.equal(indicator.getAttribute('aria-label'), '上下文窗口已用 84%');

    assert.equal(welcome.textContent, '了解你与 Agent 的协作方式');
    assert.equal(compacted.textContent, '生成此回复期间已自动压缩对话上下文。');
    assert.equal(status.textContent, '进行中');
    assert.equal(status.getAttribute('aria-label'), '查看 3 条帮助和 2 个旁支提问');
    for (const container of guarded) {
      assert.equal(container.textContent, 'In progress');
      assert.equal(container.children[0].getAttribute('title'), 'In progress');
    }
    for (const element of rawNavigation) assert.equal(element.textContent, 'In progress');
    assert.equal(rawQuestion.getAttribute('title'), 'In progress');
    assert.equal(emptyPreview.textContent, '消息没有文本');
    assert.equal(untitledLabel.textContent, '进行中');
    mutate([{target: guarded[0].childNodes[0].childNodes[0], type: 'characterData'},
      {target: guarded[1].childNodes[0], type: 'attributes'}]);
    assert.equal(guarded[0].textContent, 'In progress');
    assert.equal(guarded[1].children[0].getAttribute('title'), 'In progress');

    live.setLanguage('en');
    assert.equal(globals.document.documentElement.lang, 'en');
    assert.deepEqual(split.map(element => element.childNodes.map(node => node.nodeValue)), originalSplitText);
    assert.equal(resets.textContent, nextReset);
    assert.equal(indicator.getAttribute('aria-label'), nextIndicatorLabel);
    assert.equal(welcome.textContent, welcomeText);
    assert.equal(compacted.textContent, compactedText);
    assert.equal(status.textContent, 'In progress');
    assert.equal(status.getAttribute('aria-label'), helpLabel);
    assert.equal(emptyPreview.textContent, 'No message text');
    assert.equal(untitledLabel.textContent, 'In progress');
    ok('原生面板 React 拆分文本、倒计时更新及英文逐节点还原');
    ok(`主视图与导航外壳可汉化，${guarded.length + rawNavigation.length} 类正文、思考链、代码和动态标题保持原样`);
  } finally {
    live.dispose();
  }
}

async function verify() {
  // The installer deploys this suite without the repository documentation.
  if (fs.existsSync(path.join(root, 'package.json'))) {
    assert.equal(readJSON(path.join(root, 'package.json')).version, rendererVersion);
    const read = file => fs.readFileSync(path.join(root, file), 'utf8');
    const latest = read('CHANGELOG.md').split(/^## /m)[1];
    assert.ok(latest?.startsWith(rendererVersion + ' '), '更新记录首项和补丁版本不一致');
    const app = latest.match(/Antigravity Desktop (\d+\.\d+\.\d+)/)?.[1];
    assert.ok(app, '更新记录缺少客户端验证版本');
    for (const lang of ['zh', 'en']) {
      const doc = read(lang === 'zh' ? 'README.md' : 'README.en.md');
      for (const label of ['agy-enhance ' + rendererVersion, 'agy--enhance-' + rendererVersion + '-',
                           'Antigravity Desktop ' + app, 'Antigravity_Desktop-' + app + '-']) {
        assert.ok(doc.includes(label), lang + ' 首页版本不匹配 ' + label);
      }
      for (const src of doc.matchAll(/(?:src|srcset)="(\.\/assets\/[^"]+)"|\]\((\.\/assets\/[^)]+)\)/g)) {
        assert.ok(fs.existsSync(path.join(root, src[1] ?? src[2])), '首页资源缺失 ' + (src[1] ?? src[2]));
      }
    }
    ok('补丁版本、更新记录、双语首页版本徽章与本地预览资源');
  }
  const rendererModule = {exports: {}};
  new Function('module', rendererSource)(rendererModule);
  const enhancement = rendererModule.exports;
  assert.equal(typeof enhancement.translateText, 'function');
  assert.equal(typeof enhancement.theoreticalContextMax, 'function');

  assert.doesNotMatch(enhancementSource, /codex-context-meter|renderContextDetails|meterColor|contextHint|\.ag-context-(?:button|tooltip|bar|breakdown|hint)\b/);
  assert.doesNotMatch(bootstrapSource, /codex-context-meter|上下文圆环暂未显示/);
  assert.match(enhancementSource, /data-testid="codex-context-window-selector"|dataset\.testid\s*=\s*'codex-context-window-selector'/);
  ok('已退役自建圆环和卡片，保留上下文长度选择器');

  // ---------------------------------------------------------------------------
  // 1. 词典与术语纯净度
  // ---------------------------------------------------------------------------
  const rawBytes = fs.readFileSync(path.join(root, 'zh-CN.json'));
  assert.notEqual(rawBytes[0], 0xef, 'zh-CN.json 不应含 UTF-8 BOM');
  assert.equal(rawBytes[0], 0x7b, 'zh-CN.json 应以 { 开头');
  const entries = Object.entries(dictionary);
  assert.ok(entries.length >= 1800, `词条数量过少：${entries.length}`);
  assert.equal(entries.filter(([, value]) => hasChinese(value) && value.includes('智能体')).length, 0,
    '词典中不应再有“智能体”');
  const agentKeys = entries.filter(([key]) => /(agent|coordinator|chief of staff)/i.test(key));
  assert.ok(agentKeys.length > 0, '缺少 Agent 相关词条');
  for (const [key, value] of agentKeys) {
    assert.ok(!String(value).includes('代理'), `${key} 的译文不应使用“代理”：${value}`);
  }
  for (const [key, value] of entries.filter(([key]) => /proxy/i.test(key))) {
    assert.ok(!/智能体|Agent/.test(String(value)), `${key} 的网络代理译文不应被 Agent 术语污染：${value}`);
  }
  ok(`词典纯净度（${entries.length} 条，0 处“智能体”，${agentKeys.length} 条 Agent 词条无“代理”）`);

  const iconNames = ['Sparkles', 'Wrench', 'Shield', 'Sliders'];
  for (const name of iconNames) assert.ok(!Object.hasOwn(dictionary, name), `图标枚举 ${name} 不应入词典`);
  const literals = [...iconNames, 'run_command', 'src/index.ts', 'app.asar'];
  for (const literal of literals) {
    assert.equal(enhancement.translateText(literal), literal, `${literal} 不应被翻译`);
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

  const quotaLabels = {
    'Context window 72% full': '上下文窗口已用 72%',
    'Context window about 85% full, compacted since the last response': '上下文窗口约已用 85%（上次回复后已自动压缩）',
    '72% of the context window used': '上下文窗口已用 72%',
    '5h limit': '5 小时限额',
    '4 D limit': '4 天限额',
    '15m limit': '15 分钟限额',
    '30s limit': '30 秒限额',
    '5h limit, resets in 3h 20m': '5 小时限额，3 小时 20 分钟后重置',
    'Weekly limit, resets in 4d 12h': '每周限额，4 天 12 小时后重置',
    'Daily limit, resets in 15m': '每日限额，15 分钟后重置',
    'Resets in <1m': '不到 1 分钟后重置',
    'Resets in 15m': '15 分钟后重置',
    'Resets in 3h 20m': '3 小时 20 分钟后重置'
  };
  for (const [label, expected] of Object.entries(quotaLabels)) {
    assert.equal(enhancement.translateText(label), expected, label);
  }
  assert.equal(enhancement.translateText('Instructions and tools'), '系统指令与工具');
  assert.equal(enhancement.translateText('Banked Resets'), '备用额度重置');
  assert.equal(enhancement.translateText('/ 1M tokens'), '/ 1M tokens');
  ok('原生圆环无障碍标签、额度重置时长和限额组合文案');

  const interfaceLabels = {
    '1 Side Question': '1 个旁支提问',
    '3 Help · 2 Side Questions': '3 条帮助 · 2 个旁支提问',
    'View 2 side questions': '查看 2 个旁支提问',
    'View 1 help': '查看 1 条帮助',
    'View 3 help items and 2 side questions': '查看 3 条帮助和 2 个旁支提问',
    '3 Help': '3 条帮助',
    'Remove context from src/index.ts': '移除来自 src/index.ts 的上下文',
    'Generation Steps (3)': '生成步骤（3）',
    'Show more (7)': '显示更多（7）',
    'Show submitted (8)': '显示已提交项（8）',
    'Use 1 banked reset?': '要使用 1 次备用额度重置吗？',
    'Use 3 banked resets?': '要使用 3 次备用额度重置吗？',
    'Import cookies from Chrome (Profile 2)': '从 Chrome 导入 Cookie（Profile 2）',
    'Settings - Weekly limit': '设置 - 每周限额',
    'Settings - Uncataloged Section 548': '设置 - Uncataloged Section 548'
  };
  for (const [label, expected] of Object.entries(interfaceLabels)) {
    assert.equal(enhancement.translateText(label), expected, label);
  }
  ok(`主视图和设置动态句式（${Object.keys(interfaceLabels).length} 个用例）`);
  await verifyLocalization();
  const label=new Element('span',{},['Settings']);
  const {globals}=domFixture(new Element('div',{},[label]));
  globals.chrome={i18n:{getUILanguage:()=>'zh-CN'}};
  globals.document.documentElement.lang='zh-Hans';
  await runInNewContext(rendererSource,globals);
  const nativeUI=globals.__antigravityEnhancements;
  assert.equal(nativeUI.inspect().nativeLanguage,true);
  assert.equal(label.textContent,'Settings');
  assert.equal(globals.document.documentElement.lang,'zh-Hans');
  nativeUI.dispose();
  ok('官方简体中文下不接管界面翻译或文档语言');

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
  ok('恢复原生思考强度，只更新显示开关，兼容旧版模型设置');

  // 内存中的伪 Electron 模块加载 bootstrap.cjs（兼容未创建 config.json 的仓库态）
  const sanitizedBootstrap = bootstrapSource
    .replace("readJSON(path.join(root, 'config.json'))", "(() => { try { return readJSON(path.join(root, 'config.json')); } catch { return readJSON(path.join(root, 'config.example.json')); } })()")
    .replace("readJSON(path.join(root, 'ui-fonts.json'))", "(() => { try { return readJSON(path.join(root, 'ui-fonts.json')); } catch { return readJSON(path.join(root, 'ui-fonts.default.json')); } })()");
  const bootstrapModule = {exports: {}};
  const events = {};
  let hub = 'http://127.0.0.1:43210';
  const electron = {app: {on(name, cb) {events[name]=cb;}, getVersion: () => '2.40.0', getAppPath: () => root},
    ipcMain: {handle() {}}};
  const authFile = path.join(root, 'dist', 'authBootstrap.js');
  const mockFs = {...fs, existsSync: f => f===authFile || fs.existsSync(f), appendFileSync() {}};
  const requireFromBootstrap = createRequire(bootstrapPath);
  new Function('module', 'require', '__dirname', 'setInterval', sanitizedBootstrap)(
    bootstrapModule, name => name === 'electron' ? electron : name === 'fs' ? mockFs :
      name === authFile ? {getActiveLsBaseUrl: () => hub} : requireFromBootstrap(name), root, () => ({unref() {}})
  );
  const bootstrap = bootstrapModule.exports;
  const page = (url, extra={}) => ({isDestroyed: () => false, getURL: () => url, ...extra});
  const origin = bootstrap.applicationOrigin;
  assert.equal(origin(page(hub + '/#t=fixture')),hub);
  for (const invalid of ['http://127.0.0.1:43211','http://localhost:43210','http://127.0.0.1',
    'http://127.0.0.1.example.org:43210','http://user@127.0.0.1:43210','https://127.0.0.1:43210','about:blank']) {
    assert.equal(origin(page(invalid)),undefined);
  }
  for (const extra of [{hostWebContents:{}},{getType:()=> 'webview'},{isDestroyed:()=>true}])
    assert.equal(origin(page(hub,extra)),undefined);
  const oldHub = hub;
  hub = undefined;
  assert.equal(origin(page(oldHub)),undefined);
  assert.equal(origin(page(oldHub),()=>undefined),undefined);
  assert.equal(origin(page('https://localhost:43210'),()=>undefined),'https://localhost:43210');
  hub = 'http://127.0.0.1:43211';
  assert.equal(origin(page(oldHub)),undefined);
  assert.equal(origin(page(hub)),hub);
  ok('2.40 模拟兼容性测试：仅接受当前 Hub，隔离其他端口与访客页面，兼容旧版 HTTPS');

  let onLoad, injected;
  const contents=page(hub+'/#t=fixture',{on(name,cb){if(name==='did-finish-load')onLoad=cb;},
    async executeJavaScript(code){injected=code;}});
  events['web-contents-created']({},contents);
  await onLoad();
  assert.ok(injected.includes(JSON.stringify(hub)));
  assert.ok(!injected.includes('#t=fixture'));
  const wrong = {location:{origin:oldHub},nativeStorage:{getItems(){}},electronNative:{}};
  runInNewContext(injected,wrong);
  assert.equal(wrong.__antigravityEnhancements,undefined);
  assert.ok(enhancement.isCatalogOrigin(hub));
  assert.ok(enhancement.isCatalogOrigin('https://[::1]:5678'));
  for(const url of ['http://localhost:1234','http://127.0.0.1:0','http://127.0.0.1:65536','http://example.org:43211'])
    assert.equal(enhancement.isCatalogOrigin(url),false);
  ok('加载器绑定当前来源并排除地址片段，模型目录查询校验本机来源');

  for (const label of caseLabels) {
    assert.equal(bootstrap.translateLabel(label), enhancement.translateText(label), '双进程归一化结果不一致：' + label);
  }
  ok('bootstrap.translateLabel 大小写归一化（与渲染层一致）');

  assert.deepEqual(bootstrap.healthWarnings({modelPresent: true, composerPresent: true,
    nativeContextIndicator: false, enhancement: {meters: []}}), []);
  assert.deepEqual(bootstrap.healthWarnings({modelPresent: true, nativeContextIndicator: false,
    enhancement: {meters: [{modelApi: 'unavailable'}]}}), ['上下文长度入口暂不可用']);
  ok('空对话没有圆环时无告警，上下文长度入口异常仍告警');

  // ---------------------------------------------------------------------------
  // 3. 跨代模型上限计算
  // ---------------------------------------------------------------------------
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 1048576, maxOutputTokens: 262144}), 786432);
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 1048576, maxOutputTokens: 32768}), 900000);
  assert.equal(enhancement.theoreticalContextMax({maxTokens: 2097152, maxOutputTokens: 32768}), 2031616);
  assert.equal(enhancement.formatCompactTokens(786432), '786.4K');
  ok('theoreticalContextMax 与紧凑数值换算（786432 / 900000 / 2031616）');

  const {contextChoices,selectedOption,contextPolicy}=enhancement;
  const gemini={maxTokens:1048576,maxOutputTokens:262144};
  const claude={maxTokens:1000000,maxOutputTokens:128000};
  const modelKeys=new Set();
  for (const [id,levels] of [
    ['gemini-4-neon',4],['gemini-4-hydrogen',4],['gemini-4-carbon',3],['gemini-helium',4],
    ['gemini-pro-orchestrator-neon',1],['gemini-pro-orchestrator',1],
    ['claude-opus-5-5',3],['claude-sonnet-5-5',3]
  ]) {
    for(const level of ['low','medium','high','xhigh'].slice(0,levels)) {
      const modelId=levels===1?id:id+'-'+level;
      const isClaude=id.startsWith('claude');
      const choices=contextChoices({modelId},isClaude?claude:gemini);
      assert.equal(choices.preferenceKey,modelId);
      modelKeys.add(choices.preferenceKey);
      const max=selectedOption(choices),limit=isClaude?872000:786432;
      assert.equal(max.value,'max');assert.equal(max.tokens,limit);
      assert.equal(selectedOption(choices,'256K').tokens,256000);
      assert.equal(selectedOption(choices,'512K').tokens,512000);
      assert.equal(selectedOption(choices,max.label).value,'max');
      const base={plannerConfig:{planModel:1},checkpointConfig:{maxUserRequests:5}};
      const sent=contextPolicy(base,max);
      assert.deepEqual(sent.checkpointConfig,{maxUserRequests:5,maxTokenLimit:limit,useModelReportedTokenCount:true});
      assert.equal(contextPolicy(base,selectedOption(choices,'default')),base);
      assert.equal(base.checkpointConfig.maxTokenLimit,undefined);
      const reduced=contextChoices({modelId},isClaude?claude:gemini,420000);
      assert.equal(selectedOption(reduced,'max').tokens,420000);
    }
  }
  assert.equal(modelKeys.size,23);
  ok('23 个模型与强度组合，独立偏好、自动最大、固定档、后端收窄和官方默认');

  const unknown={modelId:'new-model'};
  assert.equal(enhancement.contextStats(null,{estimatedTokensUsed:60,maxContextTokens:800,lastStepIndex:4}).limit,800);
  assert.equal(selectedOption(contextChoices(unknown)).value,'default');
  assert.equal(contextChoices({...unknown,isCustom:true},gemini),null);
  assert.equal(contextChoices({...unknown,disabled:true},gemini),null);
  const native=contextChoices({...unknown,contextWindowOptions:[{name:'Default'},{name:'Extended'},
    {name:'512K'},{name:'1M',expensive:true}]},gemini);
  assert.equal(selectedOption(native).nativeValue,'512K');
  assert.equal(selectedOption(native,'native:1M').expensive,true);
  const named=contextPolicy({planner_config:{plan_model:2},checkpoint_config:{max_token_limit:123,extra:1}},
    selectedOption(native,'native:Extended'));
  assert.deepEqual(named.checkpoint_config,{extra:1,context_window:'Extended'});
  const custom={plannerConfig:{customModelInfoOverride:{modelName:'test'}}};
  assert.equal(contextPolicy(custom,{value:'max',tokens:872000}),custom);
  assert.deepEqual(enhancement.migrateContextPreferences([{model:'max',other:'native:Extended',bad:'native:\n'}]),
    {model:'max',other:'native:Extended'});
  ok('保留原生档名与高消耗提示，未知容量与自定义模型透传');

  // ---------------------------------------------------------------------------
  // 4. 配置与打包健康校验
  // ---------------------------------------------------------------------------
  const windows = preferences.contextWindows;
  assert.ok(['en','zh-CN'].includes(preferences.language));
  assert.ok(Object.keys(windows).length <= 64, '偏好最多保存 64 项');
  for (const [key, value] of Object.entries(windows)) {
    assert.ok(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key), `不应残留会话 UUID 键：${key}`);
    assert.match(value, /^(?:max|default|\d+(?:\.\d+)?[KM]|native:[^\x00-\x1f]{1,96})$/i);
  }
  ok('上下文偏好格式与数量，无 UUID 堆积');

  assert.ok(!fs.existsSync(path.join(root, 'compatibility-notice.json')),
    '陈旧 compatibility-notice.json 应已清理');
  ok('无陈旧 compatibility-notice.json');

  const python = [process.env.AG_PYTHON, 'python', 'python3', 'py']
    .filter(Boolean)
    .find(candidate => spawnSync(candidate, ['-c', 'import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)'],
      {encoding: 'utf8', timeout: 10000}).status === 0);
  assert.ok(python, '未找到可用的 Python 3.10+ 解释器');

  const backupsDir = path.join(root, 'backups');
  const realBackups = fs.existsSync(backupsDir)
    ? fs.readdirSync(backupsDir).filter(f => /^app-.*\.original\.asar$/.test(f)).sort()
    : [];
  const latestBackup = realBackups.length ? path.join(backupsDir, realBackups[realBackups.length - 1]) : '';

  const archiveCheck = `
import hashlib, json, struct, sys
from pathlib import Path

root = Path(${JSON.stringify(root.replace(/\\/g, '/'))})
sys.path.insert(0, str(root))
import maintain
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
with TemporaryDirectory() as folder:
    user_data = Path(folder)
    log = user_data / 'logs' / 'main.log'
    log.parent.mkdir()
    def accepted(url):
        return maintain.recovery_origin_allowed(urlsplit(url), user_data)
    url = 'http://127.0.0.1:43210'
    assert not accepted(url)
    log.write_text('[AuthBootstrap] Loading Hub window URL: ' + url + '/#t=REDACTED')
    assert accepted(url) and accepted('https://localhost:43210')
    assert not accepted(url[:-1]) and not accepted('http://localhost:43210')
    assert not accepted('http://127.0.0.1:43211') and not accepted('http://user@127.0.0.1:43210')
    log.write_text('Shutting down language server')
    assert not accepted(url)

backup_str = ${JSON.stringify(latestBackup.replace(/\\/g, '/'))}
backup_path = Path(backup_str) if backup_str else None
if backup_path and backup_path.is_file():
    data = backup_path.read_bytes()
    mode = 'real-backup'
else:
    # A historical compatibility fixture, independent of the installed app version.
    pkg = json.dumps({'name': 'antigravity', 'version': '2.40.0', 'main': 'dist/main.js'}).encode('utf-8')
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
assert prepared is not None, 'expected an original archive'
assert maintain.build_archive(prepared, root / 'bootstrap.cjs') == (None, version)
print(json.dumps({'ok': True, 'mode': mode, 'version': version}))
`;
  const archive = spawnSync(python, ['-B', '-c', archiveCheck], {encoding: 'utf8', cwd: root, timeout: 180000});
  assert.equal(archive.status, 0, 'maintain.build_archive 校验失败：' + (archive.stderr || ''));
  const result = JSON.parse(archive.stdout.trim().split(/\r?\n/).pop());
  assert.equal(result.ok, true);
  ok('后台恢复仅匹配最近一次 Hub 启动的 HTTP 端口');
  ok(`maintain.build_archive 无损打包与幂等校验（${result.mode} · v${result.version}）`);
  console.log(`OK persistent-${rendererVersion} verify: ${passed} groups passed`);
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
