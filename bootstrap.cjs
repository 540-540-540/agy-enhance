'use strict';
// Kept outside the application directory so updates replace only a small loader.
const {app, ipcMain, BaseWindow, BrowserWindow, webContents, Notification, Menu, MenuItem, Tray} = require('electron');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const root = __dirname;
const readJSON = file => JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const config = readJSON(path.join(root, 'config.json'));
const dictionary = readJSON(path.join(root, 'zh-CN.json'));
const fonts = readJSON(path.join(root, 'ui-fonts.json'));
const preferencesFile=path.join(root,'preferences.json');
function readPreferences() {
  try{return readJSON(preferencesFile);}catch{}
  try{return JSON.parse(readJSON(path.join(app.getPath('userData'),'app_storage.json'))['codex.antigravity.enhancementPreferences']??'{}');}catch{return {};}
}
function loadSource() {
  return fs.readFileSync(path.join(root, 'enhancements.js'), 'utf8')
    .replace('/*__AG_TRANSLATIONS__*/ {}', () => JSON.stringify(dictionary))
    .replace(/\/\*__AG_FONT_CONFIG__\*\/ \{[^\n]+\}/, () => JSON.stringify(fonts))
    .replace('/*__AG_CONTEXT_DEFAULTS__*/ {}', () => JSON.stringify(config.contextDefaults ?? {}))
    .replace('/*__AG_USER_PREFERENCES__*/ {}', () => JSON.stringify(readPreferences()));
}
function installationSource(contents) {
  const origin = applicationOrigin(contents);
  if (!origin) return 'false';
  return 'if(location.origin==='+JSON.stringify(origin)+' && globalThis.nativeStorage?.getItems && globalThis.electronNative){'+loadSource()+'\n}';
}
function formatError(error) {
  try {return error?.stack || error?.message || JSON.stringify(error) || String(error);}
  catch {return String(error);}
}
const log = (value) => {
  fs.appendFileSync(path.join(root, 'runtime.log'), new Date().toISOString()+' '+value+'\n');
};
function atomicWrite(file, content) {
  const temporary = file+'.'+process.pid+'.tmp';
  try {
    fs.writeFileSync(temporary, content);
    fs.renameSync(temporary, file);
  } catch(error) {
    try {fs.unlinkSync(temporary);} catch {}
    throw error;
  }
}
function chinese() {
  return readPreferences()?.language !== 'en';
}
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const normKey = text => text.trim().replace(/\s+/g, ' ').replace(/…/g, '...').toLowerCase();
const shortWord = /^[a-z]{1,3}$/;
const normalizedDictionary = new Map();
for (const [source, value] of Object.entries(dictionary)) {
  const key = normKey(source);
  if (typeof value === 'string' && !shortWord.test(key) && !normalizedDictionary.has(key)) {
    normalizedDictionary.set(key, value);
  }
}
function translateLabel(label) {
  if (typeof label !== 'string') return label;
  if (Object.hasOwn(dictionary, label) && typeof dictionary[label] === 'string') return dictionary[label];
  const trimmed = label.trim();
  if (!trimmed) return label;
  const matched = Object.hasOwn(dictionary, trimmed) ? dictionary[trimmed] : normalizedDictionary.get(normKey(trimmed));
  return typeof matched === 'string' ? label.replace(trimmed, () => matched) : label;
}
function translate(items) {
  if (!Array.isArray(items)) return items;
  return items.map(item => {
    if (!item || typeof item !== 'object') return item;
    const id=typeof item.id==='string'?item.id:'';
    // The group submenu carries user-entered names beside its static commands.
    const userLabel=(id.startsWith('group-') && id!=='group-new' && id!=='group-remove') || uuidPattern.test(id);
    return {...item,label:userLabel?item.label:translateLabel(item.label),
      ...(item.submenu ? {submenu:translate(item.submenu)} : {})};
  });
}
const nativeMenuLabels=new WeakMap();
function nativeMenuSource(item) {
  const previous=nativeMenuLabels.get(item);
  return previous && item?.label===previous.display ? previous.source : item?.label;
}
function menuHasWsl(menu) {
  const file=menu?.items?.find(item=>nativeMenuSource(item)==='File');
  return !!file?.submenu?.items?.some(item=>nativeMenuSource(item)==='Connect to WSL');
}
function localizeNativeMenu(menu, enabled, keepFile=false) {
  if (!Array.isArray(menu?.items)) return;
  for (const item of menu.items) {
    if (!item || typeof item.label!=='string') continue;
    const source=nativeMenuSource(item);
    const count=item.id==='running-agents' && /^(\d+) agents? running$/.exec(source);
    const display=enabled && !(keepFile && source==='File')
      ? (count ? '有 '+count[1]+' 个 Agent 正在运行' : translateLabel(source)) : source;
    if (item.label!==display) item.label=display;
    nativeMenuLabels.set(item,{source,display});
    // The WSL submenu contains distro names.
    if (source!=='Connect to WSL') localizeNativeMenu(item.submenu,enabled);
  }
}
let applicationMenu;
function attachWindowsMenus() {
  if (process.platform!=='win32') return () => {};
  const setApplicationMenu=Menu?.setApplicationMenu;
  const getApplicationMenu=Menu?.getApplicationMenu;
  const setTrayMenu=Tray?.prototype?.setContextMenu;
  let activeTray, trayMenu, fileTimer, probingMenu;
  if (typeof getApplicationMenu==='function' && typeof MenuItem==='function') {
    const stockLabels=['File','Edit','View','Window'];
    Menu.getApplicationMenu=function(...args) {
      const menu=getApplicationMenu.apply(this,args);
      // Some Electron Windows defaults omit Help. Supply the English submenu
      // before Antigravity looks it up to insert its own Docs command.
      if (Array.isArray(menu?.items) && menu.items.length===stockLabels.length &&
          typeof menu.append==='function' && menu.items.every((item,index)=>
            item?.label===stockLabels[index] && Array.isArray(item.submenu?.items) &&
            (!item.role || String(item.role).toLowerCase()===item.label.toLowerCase()+'menu'))) {
        try {menu.append(new MenuItem({role:'help',label:'Help',submenu:[]}));}
        catch(error) {log('Help menu: '+formatError(error));}
      }
      return menu;
    };
  }
  function localizeApplication(enabled) {
    const keepFile=!menuHasWsl(applicationMenu) && (fileTimer!==undefined || probingMenu===applicationMenu);
    localizeNativeMenu(applicationMenu,enabled,keepFile);
  }
  function refreshApplication() {
    if (!applicationMenu || !chinese()) return;
    try {
      localizeApplication(true);
      setApplicationMenu.call(Menu,applicationMenu);
    } catch(error) {log('Application menu: '+formatError(error));}
  }
  if (typeof setApplicationMenu==='function') {
    // The host's WSL list can outlive the 1.2 s fallback. Observe its existing
    // promise so the original menu can still be found by the async host code.
    try {
      const wsl=require(path.join(config.app,'dist','wsl.js'));
      const listDistros=wsl.listWslDistros;
      if (typeof listDistros==='function') {
        wsl.listWslDistros=function(...args) {
          const result=listDistros.apply(this,args);
          if (applicationMenu && fileTimer!==undefined && probingMenu!==applicationMenu && !menuHasWsl(applicationMenu)) {
            const menu=probingMenu=applicationMenu;
            const complete=()=>setTimeout(()=>{
              if (probingMenu!==menu) return;
              probingMenu=undefined;
              if (applicationMenu===menu && fileTimer===undefined && !menuHasWsl(menu)) refreshApplication();
            },0).unref();
            Promise.resolve(result).then(complete,complete);
          }
          return result;
        };
      }
    } catch {}
    Menu.setApplicationMenu=function(menu,...args) {
      // Wait for Antigravity to add its own commands. Electron's default menu
      // is used as an English input template by Antigravity's setup routine.
      if (menu!==applicationMenu) {
        clearTimeout(fileTimer);
        fileTimer=undefined;
        probingMenu=undefined;
        applicationMenu=menu?.items?.some(item=>nativeMenuSource(item)==='File' &&
          item.submenu?.items?.some(entry=>nativeMenuSource(entry)==='New Window')) ? menu : undefined;
        if (applicationMenu && !menuHasWsl(applicationMenu)) {
          fileTimer=setTimeout(()=>{
            fileTimer=undefined;
            if (probingMenu!==applicationMenu) refreshApplication();
          },1200);
          fileTimer.unref();
        }
      }
      if (menu && menu===applicationMenu) {
        if (menuHasWsl(menu)) {
          clearTimeout(fileTimer);
          fileTimer=undefined;
          probingMenu=undefined;
        }
        try {localizeApplication(chinese());} catch(error) {log('Application menu: '+formatError(error));}
      }
      return setApplicationMenu.call(this,menu,...args);
    };
  }
  if (typeof setTrayMenu==='function') {
    Tray.prototype.setContextMenu=function(menu,...args) {
      if (menu?.items?.some?.(item=>item?.id==='running-agents')) {
        activeTray=this;trayMenu=menu;
        try{localizeNativeMenu(menu,chinese());}catch(error){log('Tray menu: '+formatError(error));}
      } else if (activeTray===this) {
        activeTray=undefined;trayMenu=undefined;
      }
      return setTrayMenu.call(this,menu,...args);
    };
  }
  return enabled=>{
    if (applicationMenu) {
      localizeApplication(enabled);
      setApplicationMenu.call(Menu,applicationMenu);
    }
    if (activeTray && trayMenu && !activeTray.isDestroyed?.()) {
      localizeNativeMenu(trayMenu,enabled);
      setTrayMenu.call(activeTray,trayMenu);
    }
  };
}
const updateWindowsMenus=attachWindowsMenus();
let nativeMenuChinese=chinese();
const modelKeyPattern=/^[a-z0-9][a-z0-9._-]{0,79}$/i;
const reservedModelKeys=new Set(['__proto__','prototype','constructor']);
const windowPattern=/^(?:max|\d+(?:\.\d+)?[KM]|native:[^\x00-\x1f]{1,96})$/i;
function mirrorPreferences(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return;
  const contextWindows=Object.create(null);
  const context=value.contextWindows;
  let count=0;
  if (context && typeof context==='object' && !Array.isArray(context)) {
    for (const [key,window] of Object.entries(context)) {
      if (!modelKeyPattern.test(key) || uuidPattern.test(key) || reservedModelKeys.has(key.toLowerCase()) ||
          typeof window!=='string' || (window!=='default' && !windowPattern.test(window))) continue;
      contextWindows[key]=window;
      if (++count===64) break;
    }
  }
  const language=value.language==='en'?'en':'zh-CN';
  const saved='{\n  "language": '+JSON.stringify(language)+',\n  "contextWindows": '+JSON.stringify(contextWindows)+'\n}\n';
  let previous;
  try {previous=fs.readFileSync(preferencesFile,'utf8');} catch {}
  if (saved!==previous) atomicWrite(preferencesFile,saved);
  const enabled=language==='zh-CN';
  if (enabled!==nativeMenuChinese) {
    updateWindowsMenus(enabled);
    nativeMenuChinese=enabled;
  }
}
// Leave the original IPC handler, validation and sender checks in control.
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = function(channel, listener) {
  if (channel === 'window:show-context-menu') {
    return handle(channel, (event, items) => listener(event, chinese() ? translate(items) : items));
  }
  if(channel==='storage:update-items') {
    return handle(channel,async(event,changes)=>{
      const result=await listener(event,changes);
      const raw=changes?.['codex.antigravity.enhancementPreferences'];
      if (typeof raw==='string') try {mirrorPreferences(JSON.parse(raw));}
      catch(error) {log('Preference mirror: '+formatError(error));}
      return result;
    });
  }
  return handle(channel, listener);
};
// AG_HEALTH_EXPRESSION_BEGIN
const healthExpression = `(() => {
  if(!globalThis.nativeStorage?.getItems || !globalThis.electronNative)return null;
  const enhancement = globalThis.__antigravityEnhancements;
  const model = document.querySelector('[data-testid="model-selector-trigger"], [aria-label^="Select model, current:"], [aria-label^="选择模型，当前："]');
  const code = document.querySelector('pre,code,.font-mono');
  const selector=document.querySelector('[data-testid="codex-context-window-selector"]');
  const selectorRect=selector?.getBoundingClientRect();
  return {enhancementVersion:enhancement?.version,enhancement:enhancement?.inspect?.(),focused:document.hasFocus(),
    modelPresent:!!model,composerPresent:!!document.querySelector('[data-testid="agent-input-box"]'),
    stylePresent:!!document.querySelector('style[data-ag-enhancement="style"]'),
    contextSelector:selector?{visible:!!selectorRect?.width&&!!selectorRect?.height,disabled:selector.disabled,
      tagName:selector.tagName,menuStyled:selector.menuHealthy?.()===true,
      value:selector.value,options:Array.from(selector.options??[]).map(o=>o.value).filter(Boolean),besideModel:selector.parentElement===model?.parentElement}:null,
    nativeContextIndicator:!!document.querySelector('[data-testid="context-usage-indicator"]'),
    bodyFont:getComputedStyle(document.body).fontFamily,
    codeFont:code ? getComputedStyle(code).fontFamily : null,
    pingFangAvailable:document.fonts.check('12px "PingFang SC"'),
    sfMonoAvailable:document.fonts.check('12px "SF Mono"'),
    chineseSettings:[...document.querySelectorAll('button')].some(b => b.getAttribute('aria-label')==='设置' || b.textContent.trim()==='设置')};
})()`;
// AG_HEALTH_EXPRESSION_END
const guards=new WeakMap();
const reports=new WeakMap();
// AG_HEALTH_ISSUES_BEGIN
function healthIssues(result) {
  const issues=[];
  if(!result?.enhancementVersion)issues.push('增强版本缺失');
  if(!result?.stylePresent)issues.push('增强样式缺失');
  const expectedFont=result?.enhancement?.fonts?.textFontFamily?.split(',')[0]?.trim().replace(/["']/g,'');
  if(expectedFont && (typeof result?.bodyFont!=='string' || !result.bodyFont.includes(expectedFont)))issues.push('界面字体未挂载');
  return issues;
}
function healthWarnings(result) {
  const warnings=[];
  const enhancement=result?.enhancement;
  if(result?.modelPresent) {
    if(enhancement?.meters?.some(m=>m.modelApi==='unavailable' ||
        (m.contextFamily && !m.contextSelector?.visible))) warnings.push('上下文长度入口暂不可用');
  }
  if(enhancement?.requestPolicy?.lastBackend?.matches===false) warnings.push('后端回报上限与请求值不同');
  const cleanup=enhancement?.responseCleanup;
  if(cleanup?.controls?.missingControls>0 || cleanup?.controls?.error ||
      cleanup?.error || cleanup?.deliveryErrors?.length) warnings.push('Gemini 回复还原控件暂不可用');
  return warnings;
}
// AG_HEALTH_ISSUES_END
// Hub changed from HTTPS to HTTP in 2.40. Ask the running app for the
// currently bound origin on each load, including language server restarts.
function activeHubOrigin() {
  const file=path.join(app.getAppPath(),'dist','authBootstrap.js');
  if (!fs.existsSync(file)) return undefined;
  const auth=require(file);
  if (typeof auth.getActiveLsBaseUrl!=='function') return undefined;
  return auth.getActiveLsBaseUrl() || null;
}
function applicationOrigin(contents, getOrigin=activeHubOrigin) {
  try {
    if(contents.isDestroyed() || contents.hostWebContents || contents.getType?.()==='webview')return;
    const url=new URL(contents.getURL());
    if(url.username || url.password || !['127.0.0.1','localhost','[::1]'].includes(url.hostname))return;
    if(url.protocol!=='https:' && !(url.protocol==='http:' && url.hostname==='127.0.0.1' && Number(url.port)>0))return;
    const active=getOrigin();
    // Only legacy HTTPS clients may lack the app's active-origin API.
    if(active===undefined ? url.protocol==='https:' : active===url.origin)return url.origin;
  } catch {return;}
}
function isApplicationPage(contents) {
  return !!applicationOrigin(contents);
}
function notifyCompatibility(issues) {
  const file=path.join(root,'compatibility-notice.json');
  try {if(JSON.parse(fs.readFileSync(file,'utf8')).version===app.getVersion())return;}catch{}
  fs.writeFileSync(file,JSON.stringify({version:app.getVersion(),issues,time:new Date().toISOString()}));
  log('Compatibility check needs attention: '+issues.join('、'));
  if(Notification?.isSupported()) {
    const notice=new Notification({title:'Antigravity 增强功能需要适配',
      body:issues.join('、')+'自动恢复后仍未通过检查。应用可继续使用，诊断记录已保留。'});
    notice.show();
  }
}
let lastStatus, lastStatusAt=0;
function publishStatus() {
  const candidates=applicationContents().map(contents=>reports.get(contents)).filter(Boolean);
  const primary=candidates.find(result=>result.focused)??candidates[0];
  if (!primary) return;
  const {focused,...result}=primary;
  const menu=Menu?.getApplicationMenu?.()??applicationMenu;
  const windows=BaseWindow?.getAllWindows?.()??BrowserWindow.getAllWindows();
  const snapshot={pid:process.pid,appVersion:app.getVersion(),...result,
    applicationMenu:menu?.items?.map(item=>item.label)??[],wslMenuPresent:menuHasWsl(menu),
    windowMenuVisible:windows.filter(win=>win.isVisible?.()).map(win=>win.isMenuBarVisible?.()??null)};
  const now=Date.now();
  const summary=JSON.stringify(snapshot);
  if (summary===lastStatus && now-lastStatusAt<60000) return;
  atomicWrite(path.join(root,'status.json'),JSON.stringify({time:new Date(now).toISOString(),...snapshot},null,2));
  lastStatus=summary;
  lastStatusAt=now;
}
async function report(contents) {
  if (contents.isDestroyed() || !isApplicationPage(contents)) return;
  let guard=guards.get(contents);
  if(!guard){guard={started:Date.now(),attempts:0,lastRepair:0,busy:false};guards.set(contents,guard);}
  if(guard.busy)return;
  guard.busy=true;
  try {
    const result = await contents.executeJavaScript(healthExpression);
    if(!result)return;
    const issues=healthIssues(result);
    if(!issues.length) { try {fs.unlinkSync(path.join(root,'compatibility-notice.json'));} catch {} }
    const ready=Date.now()-guard.started>=20000;
    if(!issues.length)guard.attempts=0;
    reports.set(contents,{...result,warnings:healthWarnings(result),
      health:{state:issues.length?(ready?(guard.attempts>=3?'needs-adaptation':'recovering'):'starting'):'healthy',issues,
        attempts:guard.attempts,autoRecovery:true}});
    try {publishStatus();} catch(error) {log('status: '+formatError(error));}
    if(issues.length && ready && Date.now()-guard.lastRepair>=10000) {
      if(guard.attempts<3) {
        guard.attempts++;guard.lastRepair=Date.now();
        await contents.executeJavaScript(installationSource(contents));
        log('Automatic UI recovery '+guard.attempts+': '+issues.join('、'));
      } else notifyCompatibility(issues);
    }
  } catch(error) {log('health: '+formatError(error));}
  finally {guard.busy=false;}
}
const attached=new WeakSet();
function attachContents(contents) {
  if(!contents || attached.has(contents))return;
  attached.add(contents);
  contents.on('did-finish-load', async () => {
    // Only the application's own loopback page receives UI code, never webview guests.
    if(!isApplicationPage(contents))return;
    reports.delete(contents);
    guards.set(contents,{started:Date.now(),attempts:0,lastRepair:0,busy:false});
    try {
      await contents.executeJavaScript(installationSource(contents));
      if(!isApplicationPage(contents))return;
      log('UI loaded for '+app.getVersion());
      setTimeout(() => void report(contents), 3000).unref();
    } catch(error) {log('install: '+formatError(error));}
  });
}
app.on('browser-window-created', (_event, win) => attachContents(win.webContents));
// BaseWindow + WebContentsView has no browser-window-created event.
app.on('web-contents-created', (_event, contents) => attachContents(contents));
function applicationContents() {
  const contents=typeof webContents?.getAllWebContents==='function' ? webContents.getAllWebContents() :
    BrowserWindow.getAllWindows().map(win=>win.webContents);
  return [...new Set(contents)].filter(isApplicationPage);
}
setInterval(() => {
  for(const contents of applicationContents()) {attachContents(contents);void report(contents);}
}, 10000).unref();

// The signed official installer still performs the update. Reapply before relaunch.
module.exports = function(autoUpdater) {
// Re-arm on every app start; the existing mutex keeps a single watchdog alive.
if(fs.existsSync(config.pythonw)) {
  const watcher=spawn(config.pythonw,[path.join(root,'maintain.py'),'--watch'],{detached:true,stdio:'ignore',windowsHide:true});
  watcher.once('error',error=>log('watchdog startup: '+formatError(error)));
  watcher.unref();
}
const quitAndInstall = autoUpdater.quitAndInstall.bind(autoUpdater);
let updatePending = false;
autoUpdater.quitAndInstall = function() {
  const installer = autoUpdater.installerPath;
  const originalArguments = [...arguments];
  if (!installer || !fs.existsSync(installer) || !fs.existsSync(config.pythonw)) return quitAndInstall(...originalArguments);
  if (updatePending) return;
  updatePending = true;
  const child = spawn(config.pythonw, [path.join(root,'maintain.py'),'--after-update',
    '--parent-pid',String(process.pid),'--installer',installer],
    {detached:true,stdio:'ignore',windowsHide:true});
  child.once('spawn', () => {
    quitAndInstall(true, false);
    log('Automatic restore armed for official update');
  });
  child.once('error',error => {
    log('update helper: '+formatError(error));
    updatePending = false;
    quitAndInstall(...originalArguments);
  });
  child.unref();
};
log('Loader started '+app.getVersion());
};
module.exports.healthIssues=healthIssues;
module.exports.healthWarnings=healthWarnings;
module.exports.translateLabel=translateLabel;
module.exports.applicationOrigin=applicationOrigin;
