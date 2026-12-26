/* Antigravity user UI: local language, fonts and context usage. No external services. */
(async function (global) {
  'use strict';
  const translations = /*__AG_TRANSLATIONS__*/ {};
  const fonts = /*__AG_FONT_CONFIG__*/ {textFontFamily:'PingFang SC, 苹方-简, Microsoft YaHei UI',codeFontFamily:'SF Mono',terminalFontFamily:'SF Mono'};
  const externalPreferences = /*__AG_USER_PREFERENCES__*/ {};
  const contextDefaults = /*__AG_CONTEXT_DEFAULTS__*/ {};

  function contextStats(slice,usageSummary) {
    const generators = slice?.generatorMetadatasInSlice ?? [];
    for (let i = generators.length - 1; i >= 0; i--) {
      const metadata = generators[i].metadata;
      if (metadata?.case !== 'chatModel') continue;
      const chat = metadata.value;
      const retries = chat.retryInfos ?? [];
      let usage;
      for (let j = retries.length - 1; j >= 0; j--) {
        if (retries[j]?.usage) { usage = retries[j].usage; break; }
      }
      usage ??= chat.usage;
      const input = Number(usage?.inputTokens ?? 0);
      const cached = Number(usage?.cacheReadTokens ?? 0);
      const output = Number(usage?.outputTokens ?? 0);
      const limit = Number(chat.chatStartMetadata?.contextWindowMetadata?.maxContextTokens ?? 0);
      const used = input + cached + output;
      if (![input, cached, output, limit].every(Number.isFinite) ||
          input < 0 || cached < 0 || output < 0 || limit <= 0 || input + cached <= 0) continue;
      return {used, limit, input, cached, output, percent:used / limit * 100,
        step:generators[i].stepIndices?.at(-1) ?? null};
    }
    const used=Number(usageSummary?.estimatedTokensUsed),limit=Number(usageSummary?.maxContextTokens);
    if(validTokens(used) && validTokens(limit) && Number.isInteger(usageSummary?.lastStepIndex))
      return {used,limit,percent:used/limit*100,step:usageSummary.lastStepIndex};
    return null;
  }

  const nativeStatus = ':is([data-testid="agent-loading"],[data-testid="ephemeral-tool-status"])';
  const normKey = text => text.trim().replace(/\s+/g, ' ').replace(/…/g, '...').toLowerCase();
  const shortWord = /^[a-z]{1,3}$/;
  const pathOrFilename = /[/\\]|\.(?:js|ts|tsx|py|json|md|css|html|yml|asar|exe|log|sh|ps1)$/i;

  function indexTranslations(dictionary) {
    const index = new Map();
    for (const [source, value] of Object.entries(dictionary)) {
      const key = normKey(source);
      if (typeof value === 'string' && !shortWord.test(key) && !index.has(key)) index.set(key, value);
    }
    return index;
  }

  const normalizedMap = indexTranslations(translations);
  const translationCache = new Map();
  const reasoningLevels = new Map([
    ['minimal', '最低'], ['extra low', '超低'], ['low', '低'], ['medium', '中'], ['high', '高'],
    ['extra', '极高'], ['extra high', '极高'], ['xhigh', '极高'], ['max', '最高']
  ]);
  const modelPatterns = [
    [/^((?:Gemini|Claude|GPT|Orchestrator)\b[^()]*?)\s*\((Minimal|Extra Low|Low|Medium|High|Extra|Extra High|XHigh|Max)\)$/i,
      ([, model, level]) => `${model}（${reasoningLevels.get(level.toLowerCase())}）`],
    [/^(Orchestrator)\s*\(([^()]+)\)$/i, ([, model, variant]) => `${model}（${variant}）`]
  ];
  const durationUnits = {d:'天', h:'小时', m:'分钟', s:'秒'};
  function formatResetDuration(value) {
    const match = /^(<?)(\d+\s*[dhms](?:\s+\d+\s*[dhms])*)$/i.exec(value);
    if (!match) return;
    const [, lessThan, duration] = match;
    return (lessThan ? '不到 ' : '') + duration.replace(/(\d+)\s*([dhms])/gi,
      (_, n, unit) => `${n} ${durationUnits[unit.toLowerCase()]}`);
  }
  const timedLimit = [/^(\d+)\s*([hdms])\s+limit$/i,
    ([, n, unit]) => `${n} ${durationUnits[unit.toLowerCase()]}限额`];
  const dynamicPatterns = [
    ...modelPatterns,
    [/^Context window (\d+)% full$/i, ([, n]) => `上下文窗口已用 ${n}%`],
    [/^Context window about (\d+)% full, compacted since the last response$/i,
      ([, n]) => `上下文窗口约已用 ${n}%（上次回复后已自动压缩）`],
    [/^(\d+)% of the context window used$/i, ([, n]) => `上下文窗口已用 ${n}%`],
    timedLimit,
    [/^Resets in (.+)$/i, ([, value]) => {
      const duration = formatResetDuration(value);
      if (duration) return `${duration}后重置`;
    }],
    [/^(.+?),\s*resets in (.+)$/i, ([, name, value], lookup) => {
      const duration = formatResetDuration(value);
      if (duration) return `${lookup(name) ?? matchTranslation(name, [timedLimit]) ?? name}，${duration}后重置`;
    }],
    [/^(\d+) Side Questions?$/i, ([, n]) => `${n} 个旁支提问`],
    [/^(\d+) Help$/i, ([, n]) => `${n} 条帮助`],
    [/^(\d+) Help · (\d+) Side Questions?$/i, ([, help, questions]) => `${help} 条帮助 · ${questions} 个旁支提问`],
    [/^View (\d+) side questions?$/i, ([, n]) => `查看 ${n} 个旁支提问`],
    [/^View (\d+) help(?: items)?(?: and (\d+) side questions?)?$/i,
      ([, help, questions]) => `查看 ${help} 条帮助${questions ? `和 ${questions} 个旁支提问` : ''}`],
    [/^Remove context from (.+)$/i, ([, source]) => `移除来自 ${source} 的上下文`],
    [/^Generation Steps \((\d+)\)$/i, ([, n]) => `生成步骤（${n}）`],
    [/^Show more \((\d+)\)$/i, ([, n]) => `显示更多（${n}）`],
    [/^Show submitted \((\d+)\)$/i, ([, n]) => `显示已提交项（${n}）`],
    [/^Use (\d+) banked resets?\?$/i, ([, n]) => `要使用 ${n} 次备用额度重置吗？`],
    [/^Import cookies from Chrome \((.+)\)$/i, ([, profile]) => `从 Chrome 导入 Cookie（${profile}）`],
    [/^Settings - (.+)$/i, ([, name], lookup) => `设置 - ${lookup(name) ?? name}`],
    [/^Thinking effort$/i, () => '思考强度'],
    [/^Select Sidebar Item (\d+)$/i, ([, n]) => `选择侧栏第 ${n} 项`],
    [/^Resume (\d+) comment drafts?$/i, ([, n]) => `恢复 ${n} 条评论草稿`],
    [/^Don't show this for (\d+) days?$/i, ([, n]) => `${n} 天内不再显示`],
    [/^(?:Last )?(\d+) days?$/i, ([raw, n]) => /^last /i.test(raw) ? `最近 ${n} 天` : `${n} 天`],
    [/^Hi (.+), what can we get done today\?$/, ([, name]) => `你好，${name}，今天想完成什么？`],
    [/^Select model, current: (.+)$/, ([, model], lookup) =>
      `选择模型，当前：${lookup(model) ?? matchTranslation(model, modelPatterns) ?? model}`],
    [/^Search conversations \(by name or Cascade ID\)$/, () => '搜索对话（名称或对话 ID）'],
    [/^(\d+) Child Subagents?$/, ([, n]) => `${n} 个子 Agent`],
    [/^Show (\d+) more(?:\.\.\.)?$/, ([, n]) => `再显示 ${n} 项`],
    [/^Show (\d+) breakdowns?$/, ([, n]) => `显示 ${n} 项明细`],
    [/^Show (\d+) earlier steps$/, ([, n]) => `显示前面 ${n} 个步骤`],
    [/^Waiting for command completion \(up to (\d+) seconds\)$/, ([, n]) => `正在等待命令完成（最多 ${n} 秒）`],
    [/^Downloads, (\d+)% complete$/, ([, n]) => `下载已完成 ${n}%`],
    [/^Load older messages, showing (\d+) of (\d+)$/, ([, shown, total]) => `加载更早的消息，已显示 ${shown}/${total} 条`],
    [/^No more older messages, showing (\d+) of (\d+)$/, ([, shown, total]) => `没有更早的消息，已显示 ${shown}/${total} 条`],
    [/^Set up (.+)$/, ([, target]) => `设置 ${target}`],
    [/^Review permissions for (.+)$/, ([, target]) => `审查 ${target} 的权限`],
    [/^Agent needs permission to act on (.+)$/, ([, target]) => `Agent 需要获得对 ${target} 执行操作的权限`],
    [/^Agent permissions preset selector, current: (.+)$/, ([, preset], lookup) => `Agent 权限预设，当前：${lookup(preset) ?? preset}`],
    [/^Model unavailable, retrying(?: in (\d+)s)?(?: \(attempt (\d+)\/(\d+)\))?$/, ([, seconds, attempt, total]) => `模型暂不可用，${seconds===undefined?'正在重试':`${seconds} 秒后重试`}${attempt===undefined?'':`（第 ${attempt}/${total} 次）`}`],
    [/^Compacting · (?:(\d+)m )?(\d+)s$/, ([, minutes, seconds]) => `正在压缩上下文 · ${minutes===undefined?'':`${minutes} 分 `}${seconds} 秒`],
    [/^(\d+(?: \/ \d+)?) rows?$/, ([, count]) => `${count} 行`],
    [/^(\d+) active conversations?$/, ([, n]) => `${n} 个活动对话`],
    [/^(\d+) projects?$/, ([, n]) => `${n} 个项目`],
    [/^Worked for (.+)$/, ([, t]) => `用时 ${t}`],
    [/^Thought for (.+)$/, ([, t]) => `思考了 ${t}`],
    [/^You have used some of your (weekly|5-hour) limit, it will fully refresh in (.+)\.$/,
      ([, period, duration]) => `你已使用部分${period==='weekly'?'每周':'五小时窗口'}额度，将于 ${duration.replace(/(\d+) days?/g,'$1 天').replace(/(\d+) hours?/g,'$1 小时').replace(/(\d+) minutes?/g,'$1 分钟').replace(/, /g,' ')} 后完全恢复。`],
    [/^Hide (.+) sidebar$/i, ([, s], lookup) => `隐藏${lookup(s) ?? s}侧栏`],
    [/^Show (.+) sidebar$/i, ([, s], lookup) => `显示${lookup(s) ?? s}侧栏`],
    [/^Move to Group: (.+)$/, ([, name]) => `移动到分组：${name}`],
    [/^Open in (.+)$/, ([, name]) => `在 ${name} 中打开`],
    [/^New (?:Conversation|conversation) in (.+)$/, ([, name]) => `在 ${name} 中新建对话`],
    [/^Last updated (.+)$/, ([, date]) => `上次更新：${date}`],
    [/^Updated (.+)$/, ([, date]) => `更新于 ${date}`],
    [/^Loading (.+?)(?:\.\.\.|…)$/, ([, item], lookup) => `正在加载${lookup(item) ?? item}…`]
  ];
  const activityPatterns = [
    [/^Editing (.+)$/, ([, name]) => `正在编辑 ${name}`],
    [/^Reading (.+)$/, ([, name]) => `正在读取 ${name}`],
    [/^Listing (.+)$/, ([, dir]) => `正在列出 ${dir}`],
    [/^Searching (.+)$/, ([, query]) => `正在搜索 ${query}`]
  ];

  function matchTranslation(text, patterns, lookup) {
    for (const [pattern, render] of patterns) {
      const match = pattern.exec(text);
      if (match) return render(match, lookup);
    }
  }

  function translateText(text, dictionary = translations, activity = false) {
    if (typeof text !== 'string' || !/[A-Za-z]/.test(text)) return text;
    if (text === 'Type ') return '输入 ';
    const trimmed = text.trim();
    if (!/\s/.test(trimmed) && pathOrFilename.test(trimmed)) return text;
    const useCache = dictionary === translations;
    const cacheKey = (activity ? '1' : '0') + trimmed;
    let translated;
    if (useCache && translationCache.has(cacheKey)) {
      translated = translationCache.get(cacheKey);
      translationCache.delete(cacheKey);
      translationCache.set(cacheKey, translated);
    } else {
      const index = useCache ? normalizedMap : indexTranslations(dictionary);
      const lookup = key => Object.hasOwn(dictionary, key) && typeof dictionary[key] === 'string'
        ? dictionary[key] : index.get(normKey(key));
      translated = lookup(trimmed) ?? matchTranslation(trimmed, dynamicPatterns, lookup);
      if (translated === undefined && activity) translated = matchTranslation(trimmed, activityPatterns);
      if (useCache) {
        if (translationCache.size >= 10_000) {
          let remaining = 1_000;
          for (const key of translationCache.keys()) {
            translationCache.delete(key);
            if (--remaining === 0) break;
          }
        }
        translationCache.set(cacheKey, translated);
      }
    }
    return translated === undefined ? text : text.replace(trimmed, () => translated);
  }

  const modelKeyPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
  const conversationKeyPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const windowLabelPattern = /^\d+(?:\.\d+)?[KM]$/i;
  const reservedModelKeys = new Set(['__proto__','constructor','prototype']);
  const validModelKey = key => modelKeyPattern.test(key) && !conversationKeyPattern.test(key) && !reservedModelKeys.has(key.toLowerCase());
  const validWindowLabel = label => typeof label === 'string' &&
    (label === 'default' || label === 'max' || windowLabelPattern.test(label) || /^native:[^\x00-\x1f]{1,96}$/.test(label));
  const validTokens = n => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff;

  function migrateContextPreferences(sources, defaults = contextDefaults) {
    const scoped = new Map(), shared = new Map(), current = new Map();
    for (const source of sources) for (const [key, label] of Object.entries(source ?? {})) {
      if (!validWindowLabel(label)) continue;
      if (validModelKey(key)) {
        current.set(key.toLowerCase(), label);
        continue;
      }
      if (key === '$argonDefault' || key === '' || conversationKeyPattern.test(key)) {
        if (!defaults.legacyFamily) continue;
        const bucket = key === '$argonDefault' ? shared : scoped;
        // Idle picks used an empty key. A session UUID is only a fallback.
        if (key || !scoped.has(defaults.legacyFamily)) bucket.set(defaults.legacyFamily, label);
        continue;
      }
      const [family, id, extra] = key.split(':');
      if (extra === undefined && validModelKey(family) && (id === '' || conversationKeyPattern.test(id ?? ''))) {
        (id === '' ? shared : scoped).set(family.toLowerCase(), label);
      }
    }
    return Object.fromEntries([...new Map([...current,...shared,...scoped])].slice(0,64).map(([key])=>
      [key, current.get(key) ?? shared.get(key) ?? scoped.get(key)]));
  }

  function formatCompactTokens(n) {
    if (n < 1000) return String(Math.round(n));
    return n < 999950 ? Number((n / 1000).toFixed(1)) + 'K' : Number((n / 1e6).toFixed(2)) + 'M';
  }
  function modelSlug(value) {
    return typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/^-|-$/g,'') : '';
  }
  function familyIdentity(model, defaults) {
    if (!model || model.isCustom || model.disabled || model.customModelUrl || model.customModelInfoOverride) return null;
    const labelKey=modelSlug(model.label);
    const productKey = modelSlug(model.modelId) || labelKey;
    if (!validModelKey(productKey)) return null;
    const name = productKey.replace(/^gemini-pro-coordinator$/,'orchestrator')
      .replace(/^gemini-(?:[a-z0-9.]+-)*orchestrator(?=-|$)/,'orchestrator');
    const effortSuffix=/(?:-(?:minimal|extra-low|low|medium|high|extra-high|extra|xhigh|max|preview|none|effort))+$/;
    const key = name.replace(effortSuffix,'');
    const rule = (defaults.rules ?? []).find(({prefix,exact,word,contains})=>
      prefix ? key === prefix || key.startsWith(prefix+'-') : exact ? key === exact :
        word ? key.split('-').includes(word) : contains ? key.includes(contains) : false);
    const product=labelKey.replace(effortSuffix,'');
    const stableKey=product && key.startsWith(product+'-') ? product : key;
    return {key, family:(rule?.family ?? stableKey).slice(0,80), preferenceKey:productKey, fallback:rule};
  }
  function contextFamily(model, defaults = contextDefaults) {
    return familyIdentity(model, defaults)?.family;
  }
  function theoreticalContextMax(info) {
    if (!info) return undefined;
    const max=Number(info.maxTokens), output=Number(info.maxOutputTokens);
    if (!validTokens(max) || !Number.isInteger(output) || output < 0 || output >= max) return undefined;
    const range=max-output;
    if (max >= 1e6 && output < 65536) {
      return max <= 1048576 ? Math.min(range, 900000) : max - 65536;
    }
    return range;
  }
  function readModelCapabilities(result) {
    const models = result?.response?.models ?? result?.models;
    return Object.entries(models ?? {}).filter(([,info])=>theoreticalContextMax(info)!==undefined)
      .map(([id,info])=>[modelSlug(id),info]);
  }
  function tokenLabel(tokens, fallback, defaults) {
    const named = [fallback,...(defaults.presets ?? []),...(defaults.rules ?? []),defaults.fallback];
    return named.find(option=>option?.tokens===tokens)?.label ??
      (tokens < 1000 ? tokens / 1000 + 'K' : tokens<1e6 && tokens%1024===0 ? tokens / 1024 + 'K' : formatCompactTokens(tokens));
  }
  function labelTokens(text) {
    if (typeof text !== 'string') return undefined;
    const match=/^(\d+(?:\.\d+)?)([KM])$/i.exec(text.trim());
    if (match) return Math.round(Number(match[1]) * (match[2].toUpperCase()==='K' ? 1000 : 1e6));
  }
  function contextChoices(model, info, observedMax, defaults = contextDefaults) {
    const identity = familyIdentity(model, defaults);
    if (!identity) return null;
    const {family,preferenceKey,fallback}=identity;
    const named = new Map();
    const standard={value:'default',label:'Default'};
    for (const raw of model.contextWindowOptions ?? []) {
      const name = typeof raw === 'string' ? raw : raw?.name ?? raw?.label;
      if (typeof name !== 'string' || !name.trim() || !validWindowLabel('native:'+name)) continue;
      if (/^default$/i.test(name.trim())) {
        standard.nativeValue=name;
        continue;
      }
      const tokens = Number(raw?.tokens ?? raw?.maxTokenLimit ?? raw?.maxTokens ?? raw?.tokenLimit ??
        labelTokens(name));
      named.set(name,{value:'native:'+name,label:name,nativeValue:name,expensive:!!raw?.expensive,
        tokens:validTokens(tokens)?tokens:undefined});
    }
    if (named.size || standard.nativeValue) {
      // Preserve server names and pricing. Never auto-pick an option marked expensive.
      const options=[standard,...named.values()];
      const largest=options.filter(o=>!o.expensive && validTokens(o.tokens)).sort((a,b)=>b.tokens-a.tokens)[0];
      if (largest) options.push({...largest,value:'max'});
      return {family,preferenceKey,source:'native',options};
    }
    const computed=theoreticalContextMax(info);
    // Catalog includes image, tab completion and worker models not offered in chat.
    if (!computed && !validTokens(observedMax)) return {family,preferenceKey,source:'unknown',options:[standard]};
    const max=validTokens(observedMax)?Math.min(computed??observedMax,observedMax):computed;
    const options=[standard];
    const presets=[...(defaults.presets??[]),{label:'768K',tokens:786432}];
    for (const preset of presets.sort((a,b)=>a.tokens-b.tokens)) {
      if (validTokens(preset.tokens) && preset.tokens<max && windowLabelPattern.test(preset.label) &&
          !options.some(o=>o.tokens===preset.tokens || o.value===preset.label)) {
        options.push({value:preset.label,label:preset.label,tokens:preset.tokens});
      }
    }
    options.push({value:'max',label:tokenLabel(max,fallback,defaults),tokens:max});
    return {family,preferenceKey,source:validTokens(observedMax)?'backend':'capability',options};
  }
  function selectedOption(choices, saved, rejected = false) {
    if (!choices) return;
    const options=choices.options;
    const standard=options.find(o=>o.value==='default');
    if (rejected) return standard;
    return options.find(o=>o.value===saved) ??
      options.find(o=>!o.expensive && windowLabelPattern.test(saved) && o.label.toUpperCase()===saved.toUpperCase()) ??
      options.find(o=>o.value==='max') ?? standard;
  }
  function createMenuSelect(doc,options,onSelect) {
    const view=doc.defaultView,trigger=doc.createElement('button'),caption=doc.createElement('span');
    trigger.type='button';trigger.className='ag-menu-trigger';trigger.dataset.agEnhancement='menu-trigger';
    trigger.innerHTML='<svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    trigger.prepend(caption);trigger.options=options;
    const panel=doc.createElement('div'),heading=doc.createElement('div');
    panel.className='ag-select-menu';panel.dataset.agEnhancement='select-menu';panel.hidden=true;
    if(typeof panel.showPopover==='function')panel.popover='manual';
    panel.id='ag-select-'+Math.random().toString(36).slice(2,10);panel.setAttribute('role','menu');
    heading.className='ag-menu-heading';heading.id=panel.id+'-heading';panel.setAttribute('aria-labelledby',heading.id);panel.append(heading);
    trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',panel.id);
    const items=options.map(option=>{
      const item=doc.createElement('button'),text=doc.createElement('span');item.type='button';item.className='ag-menu-item';
      item.setAttribute('role','menuitemradio');item.tabIndex=-1;item.dataset.value=option.value;text.textContent=option.label;
      item.innerHTML='<svg class="ag-menu-check" width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 10 3 3 7-7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      item.prepend(text);item.addEventListener('click',()=>choose(option.value));panel.append(item);return item;
    });
    doc.body.append(panel);
    trigger.setValue=value=>{
      trigger.value=options.some(o=>o.value===value)?value:'';
      const current=options.find(o=>o.value===trigger.value);
      const text=current?.caption??current?.label??'…';if(caption.textContent!==text)caption.textContent=text;
      items.forEach(item=>{const checked=String(item.dataset.value===trigger.value);if(item.getAttribute('aria-checked')!==checked)item.setAttribute('aria-checked',checked);});
    };
    trigger.setLabel=label=>{if(heading.textContent!==label)heading.textContent=label;trigger.setAttribute('aria-label',label);};
    function close(focus=false){if(panel.matches(':popover-open'))panel.hidePopover();panel.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus===true&&trigger.isConnected&&!trigger.disabled)trigger.focus({preventScroll:true});}
    function choose(value){
      if(trigger.disabled||trigger.hidden||!options.some(o=>o.value===value))return;
      close(true);trigger.setValue(value);onSelect(value);
    }
    function open(last=false){
      if(trigger.disabled||trigger.hidden||!trigger.isConnected)return;
      doc.querySelector('[data-ag-enhancement="menu-trigger"][aria-expanded="true"]')?.closeMenu();
      // Keep settings menus inside the dialog's focus boundary; the top layer avoids transformed-dialog clipping.
      const host=trigger.closest('[role="dialog"],dialog')??doc.body;if(panel.parentElement!==host)host.append(panel);
      panel.hidden=false;trigger.setAttribute('aria-expanded','true');
      if(panel.popover==='manual')panel.showPopover();
      const rect=trigger.getBoundingClientRect(),height=panel.offsetHeight,width=panel.offsetWidth;
      const below=rect.bottom+6,above=rect.top-height-6;
      panel.style.left=Math.max(8,Math.min(rect.left,view.innerWidth-width-8))+'px';
      panel.style.top=Math.max(8,Math.min(below+height>view.innerHeight-8&&above>=8?above:below,view.innerHeight-height-8))+'px';
      (items.find(item=>item.dataset.value===trigger.value)??(last?items.at(-1):items[0]))?.focus({preventScroll:true});
    }
    function keydown(event){
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        if(panel.hidden){open(event.key==='ArrowUp'||event.key==='End');if(event.key==='Home')items[0]?.focus();if(event.key==='End')items.at(-1)?.focus();return;}
        const index=items.indexOf(doc.activeElement),next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
        items[next]?.focus({preventScroll:true});
      }else if(['Enter',' '].includes(event.key)&&!panel.hidden&&items.includes(event.target)){event.preventDefault();event.stopPropagation();choose(event.target.dataset.value);}
      else if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();close(true);}
      else if(event.key==='Tab'&&!panel.hidden)close(true);
    }
    const outside=event=>{if(!trigger.contains(event.target)&&!panel.contains(event.target))close();};
    trigger.addEventListener('click',()=>panel.hidden?open():close());trigger.addEventListener('keydown',keydown);panel.addEventListener('keydown',keydown);
    panel.addEventListener('click',event=>event.stopPropagation());
    const scroll=event=>{if(!panel.contains(event.target))close();};
    doc.addEventListener('pointerdown',outside,true);doc.addEventListener('focusin',outside,true);view.addEventListener('resize',close);view.addEventListener('scroll',scroll,true);
    trigger.closeMenu=close;trigger.openMenu=open;
    trigger.menuHealthy=()=>panel.isConnected&&view.getComputedStyle(panel).borderRadius==='12px'&&view.getComputedStyle(panel).boxShadow!=='none';
    trigger.disposeMenu=()=>{close();doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('focusin',outside,true);view.removeEventListener('resize',close);view.removeEventListener('scroll',scroll,true);panel.remove();};
    trigger.setValue('');return trigger;
  }
  function createContextSelector(doc,onSelect,options,defaultLabel) {
    const zh=defaultLabel==='默认';
    const menuOptions=options.map(option=>{
      if(option.value==='default')return {...option,label:zh?'跟随官方默认':'App default',caption:defaultLabel};
      if(option.value==='max')return {...option,label:(zh?'自动最大 · ':'Auto max · ')+option.label,
        caption:(zh?'最大 ':'Max ')+option.label};
      if(option.expensive)return {...option,label:option.label+(zh?' · 高消耗':' · Higher usage')};
      return option;
    });
    const select=createMenuSelect(doc,menuOptions,onSelect);
    select.classList.add('ag-context-selector');select.dataset.testid='codex-context-window-selector';return select;
  }
  // Wait for native acknowledgement, without treating a stale Redux value as a new user preference.
  function windowSync(previous,{key,target,selected,idle,now}) {
    if (target===undefined) return {state:null};
    if (selected===target) return {state:{key,phase:'synced'}};
    if (previous?.key===key && previous.phase==='synced' && selected!==undefined) return {state:previous,save:selected};
    const state=previous?.key===key&&previous.phase!=='synced'?previous:{key,phase:'waiting'};
    if (state.phase==='waiting' && idle) return {state:{key,phase:'pending',started:now},select:target};
    if (state.phase==='pending' && now-state.started>10000) return {state:{key,phase:'failed'}};
    return {state};
  }
  function requestModel(config) {
    const planner=config?.plannerConfig ?? config?.planner_config;
    if (!planner || planner.customModelInfoOverride || planner.custom_model_info_override) return null;
    const requested=planner.requestedModel ?? planner.requested_model;
    const alias=requested?.choice?.case==='alias' ? requested.choice.value : requested?.alias;
    return {planModel:planner.planModel ?? planner.plan_model ??
        (requested?.choice?.case==='model'?requested.choice.value:requested?.model),alias,
      orchestration:!!(planner.planExecuteConfig ?? planner.plan_execute_config)};
  }
  function contextPolicy(config, option) {
    if (!option || !requestModel(config)) return config;
    const field=Object.hasOwn(config,'checkpoint_config')?'checkpoint_config':'checkpointConfig';
    const current=config[field] ?? {};
    const checkpoint={...current};
    if (option.nativeValue) {
      const nativeKey=field==='checkpoint_config'?'context_window':'contextWindow';
      if (current[nativeKey]===option.nativeValue && !current.maxTokenLimit && !current.max_token_limit) return config;
      delete checkpoint.maxTokenLimit;delete checkpoint.max_token_limit;
      delete checkpoint.useModelReportedTokenCount;delete checkpoint.use_model_reported_token_count;
      delete checkpoint.contextWindow;delete checkpoint.context_window;
      checkpoint[nativeKey]=option.nativeValue;
    } else if (option.value==='default') {
      return config;
    } else {
      if (!validTokens(option.tokens)) return config;
      if (current.contextWindow || current.context_window) return config;
      const limit=Object.hasOwn(current,'max_token_limit')||field==='checkpoint_config'?'max_token_limit':'maxTokenLimit';
      const reported=Object.hasOwn(current,'use_model_reported_token_count')||field==='checkpoint_config'?'use_model_reported_token_count':'useModelReportedTokenCount';
      if (current[limit]===option.tokens && current[reported]===true) return config;
      checkpoint[limit]=option.tokens;
      checkpoint[reported]=true;
    }
    // Changed messages must be initializers so the host protobuf-v2 builder reinitializes missing scalar/oneof slots.
    delete checkpoint.$typeName;
    const initializer={...config,[field]:checkpoint};
    delete initializer.$typeName;
    return initializer;
  }
  function requestRecord(method,id,messageId,plan,selection) {
    return {method,conversationId:id,clientMessageId:messageId,planModel:plan.planModel,alias:plan.alias,
      modelId:selection.model.modelId??selection.model.label,modelKey:selection.modelKey,plannerModelKey:selection.plannerModelKey,intent:selection.intent,
      option:selection.option,beforeExecutorCount:selection.beforeExecutorCount,beforeStep:selection.beforeStep,
      maxTokenLimit:selection.option.tokens??null,time:Date.now()};
  }
  function installRequestPolicy(service, resolve, record=()=>{}, fail=()=>{}) {
    const originals=new Map(),wrappers=new Map();
    const specs={sendUserCascadeMessage:[0,'cascadeConfig'],sendAllQueuedMessages:[1],revertToCascadeStep:[2]};
    // Newer clients put queued delivery on SendUserCascadeMessageRequest.
    const required=['sendUserCascadeMessage','revertToCascadeStep'];
    if(typeof service?.sendAllQueuedMessages==='function')required.push('sendAllQueuedMessages');
    for(const [name,[index,property]] of Object.entries(specs)) {
      const original=service?.[name];
      if(typeof original!=='function')continue;
      const wrapper=function(...args) {
        const request=property?args[index]:null;
        const id=property?request?.cascadeId:args[0];
        const config=property?request?.[property]:args[index];
        const plan=requestModel(config);
        const selection=plan && resolve(id,plan);
        const next=contextPolicy(config,selection?.option);
        let sent;
        if (selection?.option) sent=record(requestRecord(name,id,request?.clientMessageId,plan,selection));
        if(next!==config) {
          if(property){args[index]={...request,[property]:next};delete args[index].$typeName;}
          else args[index]=next;
        }
        const result=Reflect.apply(original,this,args);
        if(sent && typeof result?.catch==='function') void result.catch(error=>{fail(sent,error);});
        return result;
      };
      try{service[name]=wrapper;if(service[name]===wrapper){originals.set(name,original);wrappers.set(name,wrapper);}}catch{}
    }
    return {healthy:()=>required.every(name=>wrappers.has(name)&&service?.[name]===wrappers.get(name))&&
      (typeof service?.sendAllQueuedMessages!=='function'||wrappers.has('sendAllQueuedMessages')),
      dispose(){for(const [name,original] of originals)if(service[name]===wrappers.get(name))service[name]=original;}};
  }

  const languageServerService = '/exa.language_server_pb.LanguageServerService/';
  const sendProcedure = languageServerService+'SendUserCascadeMessage';
  function sendPayload(payload, method, hooks) {
    const config=payload?.cascadeConfig ?? payload?.cascade_config;
    const id=payload?.cascadeId ?? payload?.cascade_id;
    const messageId=payload?.clientMessageId ?? payload?.client_message_id;
    const plan=requestModel(config);
    if (!id || !plan) return {};
    // The message ID survives both native protobuf serialization and queued delivery.
    const wrapped=hooks.lookup(id,messageId);
    const choice=wrapped ?? hooks.resolve(id,plan);
    if (!choice?.option) return {};
    const sent=wrapped ?? hooks.record(requestRecord(method,id,messageId,plan,choice));
    const next=contextPolicy(config,choice.option);
    if (next===config) return {sent};
    const field=Object.hasOwn(payload,'cascade_config')?'cascade_config':'cascadeConfig';
    return {sent,payload:{...payload,[field]:next}};
  }
  function readJsonFrame(bytes) {
    if (!bytes || bytes.length<5 || bytes[0]!==0) return null;
    const length=new DataView(bytes.buffer,bytes.byteOffset,5).getUint32(1);
    if (length!==bytes.length-5) return null;
    return JSON.parse(new TextDecoder().decode(bytes.subarray(5)));
  }
  function jsonFrame(value) {
    const data=new TextEncoder().encode(JSON.stringify(value));
    const bytes=new Uint8Array(5+data.length);
    new DataView(bytes.buffer).setUint32(1,data.length);
    bytes.set(data,5);
    return bytes;
  }
  async function jsonRequestBody(input, init, framed) {
    let body=init?.body;
    if (body===undefined && typeof input?.clone==='function' && !input.bodyUsed) body=await input.clone().arrayBuffer();
    if (typeof body==='string' && !framed) return JSON.parse(body);
    let bytes;
    if (ArrayBuffer.isView(body)) bytes=new Uint8Array(body.buffer,body.byteOffset,body.byteLength);
    else if (body instanceof ArrayBuffer) bytes=new Uint8Array(body);
    else if (typeof Blob!=='undefined' && body instanceof Blob) bytes=new Uint8Array(await body.arrayBuffer());
    if (!bytes) return null;
    return framed?readJsonFrame(bytes):JSON.parse(new TextDecoder().decode(bytes));
  }
  async function inspectRpcError(response, framed, fail) {
    if (!framed) {
      if (!response.ok) fail(await response.clone().json());
      return;
    }
    const status=response.headers.get('grpc-status');
    const message=response.headers.get('grpc-message');
    if (status && status!=='0') {
      fail({code:Number(status),message:decodeURIComponent(message??'')});
      return;
    }
    // Unary gRPC-web success/error is sometimes carried only in its trailer.
    const bytes=new Uint8Array(await response.clone().arrayBuffer());
    for(let i=0;i+5<=bytes.length;){
      const end=i+5+new DataView(bytes.buffer,bytes.byteOffset+i,5).getUint32(1);
      if(end>bytes.length) return;
      if(bytes[i]===128) {
        const trailer=new TextDecoder().decode(bytes.subarray(i+5,end));
        const code=/^grpc-status:\s*(\d+)/im.exec(trailer)?.[1];
        const detail=/^grpc-message:\s*(.*)/im.exec(trailer)?.[1];
        if(code&&code!=='0') fail({code:Number(code),message:decodeURIComponent(detail??'')});
        return;
      }
      i=end;
    }
  }
  function installRequestTransport(host, hooks) {
    const fetch=host.fetch, wsPrototype=host.WebSocket?.prototype, send=wsPrototype?.send;
    const streams=new Map();
    async function fetchWrapper(input,init) {
      let url;
      try {url=new URL(input?.url??input,host.location.origin);} catch {}
      const call=()=>Reflect.apply(fetch,this,arguments);
      if (url?.origin!==host.location.origin || url.pathname!==sendProcedure ||
          (init?.method??input?.method??'GET').toUpperCase()!=='POST') return call();
      let body,sent;
      const headers=new Headers(init?.headers??input?.headers);
      const type=headers.get('content-type')?.split(';')[0].trim();
      const framed=['application/grpc-web+json','application/connect+json'].includes(type);
      const encoding=headers.get('content-encoding');
      if ((!framed && type!=='application/json') || (encoding && encoding!=='identity')) return call();
      try {
        const result=sendPayload(await jsonRequestBody(input,init,framed),'fetch',hooks);
        sent=result.sent;
        if (result.payload) body=framed?jsonFrame(result.payload):JSON.stringify(result.payload);
      } catch {}
      if (body!==undefined) headers.delete('content-length');
      const response=await (body===undefined ? call() : Reflect.apply(fetch,this,[input,{...init,headers,body}]));
      if(sent?.maxTokenLimit) void inspectRpcError(response,framed,error=>hooks.fail(sent,error)).catch(()=>{});
      return response;
    }
    function socketWrapper(data) {
      let output=data;
      if (typeof data==='string' && data.includes('SendUserCascadeMessage') &&
          this.url===host.location.origin.replace(/^http/,'ws')+'/connect-websocket') try {
        const frame=JSON.parse(data);
        if (frame.type==='start' && frame.stream===false && frame.procedure===sendProcedure) {
          const result=sendPayload(frame.payload,'websocket',hooks);
          if (result.payload) output=JSON.stringify({...frame,payload:result.payload});
          if (result.sent?.maxTokenLimit && typeof frame.streamId==='string') {
            let socket=streams.get(this);
            if (!socket) {
              const pending=new Map();
              const receive=event=>{
                if (typeof event.data!=='string'||!event.data.includes('"end"')) return;
                try {
                  const frame=JSON.parse(event.data);
                  if(frame.type!=='end')return;
                  const sent=pending.get(frame.streamId);
                  pending.delete(frame.streamId);
                  if(sent && frame.error) hooks.fail(sent,frame.error);
                } catch {}
              };
              const close=()=>{this.removeEventListener('message',receive);streams.delete(this);};
              this.addEventListener('message',receive);this.addEventListener('close',close,{once:true});
              socket={pending,dispose:()=>{close();this.removeEventListener('close',close);}};
              streams.set(this,socket);
            }
            if(socket.pending.size>=64) socket.pending.delete(socket.pending.keys().next().value);
            socket.pending.set(frame.streamId,result.sent);
          }
        }
      } catch {}
      return Reflect.apply(send,this,[output]);
    }
    if (typeof fetch==='function') host.fetch=fetchWrapper;
    if (typeof send==='function') wsPrototype.send=socketWrapper;
    return {healthy:()=>host.fetch===fetchWrapper || wsPrototype?.send===socketWrapper,
      dispose(){
        if(host.fetch===fetchWrapper)host.fetch=fetch;
        if(wsPrototype?.send===socketWrapper)wsPrototype.send=send;
        for(const socket of streams.values()) socket.dispose();
      }};
  }

  function contextLimitRejected(error) {
    const code=error?.code;
    if (code!==undefined && !/^(?:3|9|11|invalid_argument|failed_precondition|out_of_range)$/i.test(String(code))) return false;
    const message=String(error?.rawMessage??error?.message??'');
    return /(?:max.?token.?limit|checkpoint.?config|context (?:window|(?:token )?limit))/i.test(message) &&
      /(?:invalid|unsupported|exceed|too (?:large|high)|must be|at most|out of range)/i.test(message);
  }
  function matchBackendRequest(pending,slice,stats,executor,modelKey,plan) {
    const steps=(slice.stepsInSlice??[]).map((step,i)=>({step,index:step.metadata?.sourceTrajectoryStepInfo?.stepIndex??
      (Number(slice.stepsSlice?.startIndex??0)+i)}));
    const latest=steps.find(({index})=>index===stats?.step)?.step;
    const generator=slice.generatorMetadatasInSlice?.findLast(item=>item.stepIndices?.at(-1)===stats?.step);
    const statsExecutor=generator?.executionId || latest?.metadata?.executionId;
    if (statsExecutor && executor.executionId && statsExecutor!==executor.executionId && !executor.executionError) return;
    let inferred;
    for (const request of pending) {
      if (request.outcome || !((request.plannerModelKey??request.modelKey)===modelKey ||
          (plan?.planModel!==undefined && plan.planModel===request.planModel))) continue;
      if (Number.isInteger(request.beforeExecutorCount) && !(slice.totalExecutorMetadataLength>request.beforeExecutorCount)) continue;
      if (!executor.executionError && (!stats || (Number.isInteger(request.beforeStep) && !(stats.step>request.beforeStep)))) continue;
      const observed=request.clientMessageId && steps.find(({step})=>step.step?.case==='userInput' && step.step.value?.clientMessageId===request.clientMessageId);
      if (observed) {
        const run=observed.step.metadata?.executionId;
        if (run && executor.executionId && run!==executor.executionId) continue;
        if (!executor.executionError && !(stats.step>observed.index)) continue;
        return request;
      }
      if (Number.isInteger(request.beforeExecutorCount)) {
        if (inferred) return;
        inferred=request;
      }
    }
    return inferred;
  }
  // Google can emit A + a known self-check tail + A in one ordinary text stream.
  // Project the UI relay only; backend history, requests and signatures remain raw.
  const responseCleanupCore = (function () {

  const BRIDGE_START = /^\s*(?:Wait[ \t]*[—–\-!,:]|Clean up (?:the )?trailing bracket\b|No stray\b|Let['’]s (?:send|output|check|make sure)\b)/i;
  const BRIDGE_END = /\b(?:Let['’]s (?:send|output|check|make sure) [^.!?\r\n]{1,150}|No stray (?:characters?|text|brackets?|symbols?))[.!?]/gi;
  const SELF_CHECK = /\b(?:stray|trailing bracket|self-check|clean(?:ly)?|before sending|no text after|do not write anything after|send this [A-Za-z ,0-9]{0,90}(?:response|proposal|walkthrough))\b/i;
  const COMPARISON_LABEL = /^[ \t]*(?:(?:#{1,6}|[-*]|\d+[.)、])[ \t]+)?\*{0,2}(?:原文|原稿|改写稿|修订稿|原版|新版|修改前|修改后|改写前|改写后|版本\s*[AB甲乙一二12]|before|after|comparison|original(?: draft)?|revised(?: draft)?|version [AB12])\*{0,2}[ \t]*(?:[:：]|$)/im;
  const COMPARISON_INTRO = /(?:下面|以下|接下来|这里)[^\r\n。！？]{0,12}(?:对比|比较)(?:两种|两个|两份|原文|原稿|修改前|改写前)|(?:原文|原稿|修改前|改写前)\s*(?:和|与|vs\.?)\s*(?:修订稿|改写稿|修改后|改写后)|\bcompare (?:the )?(?:two|both) (?:drafts|versions|responses|answers)\b/i;
  const GEMINI_CLEANUP_MODELS = new Set([1417, 1418, 1419, 1427, 1437, 1438, 1525, 1526, 1527, 1528, 1667, 1681]);
  const INSTALL_KEY = Symbol.for('codex.antigravity.argonPresentationCleanup.v2');

  // Treat code and math as literal text. An unclosed backtick cannot carry
  // across a Markdown paragraph boundary.
  function protectedContextAt(text, index) {
    const lines = text.slice(0, index).split('\n');
    let fence = null, inline = 0, math = null, quoted = false;
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n], last = n === lines.length - 1;
      if (fence) {
        if (last) return 'fenced-code';
        const close = line.match(/^ {0,3}(`{3,}|~{3,})[ \t\r]*$/);
        if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
        continue;
      }
      if (!last && /^[ \t\r]*$/.test(line)) { inline = 0; continue; }
      const open = !inline && line.match(/^ {0,3}(`{3,}|~{3,})/);
      if (open) { fence = open[1]; if (last) return 'fenced-code'; continue; }
      if (last) quoted = /^ {0,3}>/.test(line);
      if (last && /^(?: {4}|\t)/.test(line)) return 'indented-code';
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\') {
          const pair = line.slice(i, i + 2);
          if (!inline && (pair === '\\[' || pair === '\\(') && !math) math = pair;
          else if (!inline && ((math === '\\[' && pair === '\\]') || (math === '\\(' && pair === '\\)'))) math = null;
          i++; continue;
        }
        if (line[i] === '`') {
          let end = i + 1; while (line[end] === '`') end++;
          const size = end - i;
          if (!inline) inline = size; else if (inline === size) inline = 0;
          i = end - 1; continue;
        }
        if (!inline && line[i] === '$') {
          const delimiter = line[i + 1] === '$' ? '$$' : '$';
          if (!math) math = delimiter; else if (math === delimiter) math = null;
          i += delimiter.length - 1;
        }
      }
    }
    if (inline) return 'inline-code';
    if (math) return 'math';
    const html = text.slice(0, index).match(/<\/?(?:pre|code)\b[^>]*>/gi) || [];
    const stack = [];
    for (const tag of html) {
      const name = tag.match(/(?:pre|code)/i)[0].toLowerCase();
      if (tag[1] === '/') { if (stack.at(-1) === name) stack.pop(); }
      else stack.push(name);
    }
    return stack.length ? 'html-code' : quoted ? 'blockquote' : null;
  }

  function closesMarkdownSyntax(prefix, marker) {
    const paragraph = prefix.split(/\r?\n[ \t]*\r?\n/).at(-1);
    let brackets = 0, destination = 0;
    for (let i = 0; i < paragraph.length; i++) {
      const char = paragraph[i];
      if (char === '\\') { i++; continue; }
      if (destination) {
        if (char === '(') destination++;
        if (char === ')') destination--;
      } else if (char === '[') {
        brackets++;
      } else if (char === ']' && brackets) {
        brackets--;
        if (!brackets && paragraph[i + 1] === '(') {
          destination = 1;
          i++;
        }
      }
    }
    if (brackets || destination) return true;
    if (marker !== '*]') return false;

    // A trailing star can complete emphasis (e.g. *text!*]) or strong text.
    const trailingStars = paragraph.match(/\*+$/)?.[0].length ?? 0;
    const runLength = trailingStars + 1;
    const earlier = paragraph.slice(0, paragraph.length - trailingStars);
    let open = false;
    for (const match of earlier.matchAll(/\\.|\*+/g)) {
      if (match[0][0] !== '*' || match[0].length !== runLength) continue;
      if (open && /\S/.test(earlier[match.index - 1] ?? '')) open = false;
      else if (/\S/.test(earlier[match.index + runLength] ?? '')) open = true;
    }
    return open;
  }

  function isolatedSuffix(text) {
    const match = /([=$*]\])\s*$/u.exec(text);
    if (!match || !match.index || !/[。！？!?~～）)*\s]/u.test(text[match.index - 1])) return null;
    const prefix = text.slice(0, match.index);
    if (!prefix.trim() || protectedContextAt(text, match.index) || closesMarkdownSyntax(prefix, match[1])) return null;
    const singleSpace = prefix.endsWith(' ') && !/\s/u.test(prefix.at(-2) ?? ' ');
    return {kind:'suffix', text:text.slice(0, match.index - Number(singleSpace)) + text.slice(match.index + 2),
      originalText:text, markerIndex:match.index};
  }

  function bridgeEnds(text, index) {
    const start = index + 2;
    const lookahead = text.slice(start, start + 500);
    if (!BRIDGE_START.test(lookahead)) return [];
    const ends = [];
    for (const match of lookahead.matchAll(BRIDGE_END)) {
      const length = match.index + match[0].length;
      if (length < 20) continue;
      // Self-checks may quote the preceding sentence, including Chinese or a
      // literal delimiter. Outside those quotes this must be English metadata.
      const prose = lookahead.slice(0, length).replace(/"[^"\r\n]*"|“[^”\r\n]*”|`[^`\r\n]*`/g, ' ');
      if (/^[\x09\x0a\x0d\x20-\x7e—–’‘“”]+$/.test(prose) && SELF_CHECK.test(prose)) ends.push(start + length);
    }
    return ends;
  }

  function similarEdge(a, b) {
    if (a === b) return true;
    const row = Uint16Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let diagonal = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const above = row[j];
        row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
        diagonal = above;
      }
    }
    return row[b.length] <= Math.floor(0.15 * a.length);
  }

  function similarDraftEdges(before, after) {
    const ratio = after.length / before.length;
    if (ratio < 0.8 || ratio > 1.2) return false;
    const size = Math.min(128, Math.floor(Math.min(before.length, after.length) / 2));
    return similarEdge(before.slice(0, size), after.slice(0, size)) && similarEdge(before.slice(-size), after.slice(-size));
  }

  function analyzeArgonResponse(text, {complete = false} = {}) {
    if (typeof text !== 'string') return {kind:'none', text, reason:'not-string'};
    const retain = reason => (complete === true ? isolatedSuffix(text) : null) ?? {kind:'none', text, reason};
    let marker, protectedMarker;
    for (const match of text.matchAll(/[$*]\]/g)) {
      const index = match.index;
      if (marker && index < marker.ends.at(-1)) continue;
      const ends = bridgeEnds(text, index);
      if (!ends.length) continue;
      const draftStart = marker?.ends.at(-1) ?? 0;
      const context = text[index - 1] === '\\' ? 'escaped-text' : protectedContextAt(text.slice(draftStart), index - draftStart);
      if (context && context !== 'blockquote') { protectedMarker ??= context; continue; }
      if (marker) return retain('multiple-markers');
      marker = {index, ends, context};
    }
    if (!marker || marker.index === 0) return retain(protectedMarker ? 'marker-in-' + protectedMarker : 'no-body-marker');
    const before = text.slice(0, marker.index);
    const result = (kind, value, detail = {}) => ({kind, text: value, originalText: text, markerIndex: marker.index, ...detail});
    if (COMPARISON_LABEL.test(text) || COMPARISON_INTRO.test(text)) return retain('comparison-context');
    let reason = marker.context ? 'marker-in-' + marker.context : 'incomplete';
    for (const end of marker.ends) {
      const after = text.slice(end);
      const commonLength = Math.min(before.length, after.length);
      // A finished quote can be the last paragraph of both drafts. Require the
      // explicit bracket repair, a matching opening, and a repeated quote there.
      if (marker.context && !(complete === true && commonLength >= 150 &&
          /^\*\][ \t]*Clean up (?:the )?trailing bracket\b/i.test(text.slice(marker.index, end)) &&
          /[.!?。！？]$/.test(before) && !/^\s*>/.test(before) && !/^\s*>/.test(after) &&
          /^ {0,3}>[^\n]*$/.test(after.slice(after.lastIndexOf('\n') + 1)) &&
          before.slice(0, 30) === after.slice(0, 30) && after.length / before.length >= 0.8 && after.length / before.length <= 1.2 &&
          similarEdge(before.slice(-128), after.slice(-128)))) continue;
      if (!after.trim()) return result('tail', before);
      if (before === after || (complete !== true && before.startsWith(after))) return result('exact', before);
      if (complete !== true) continue;
      if (commonLength < 150) { reason = 'short-drafts'; continue; }
      let prefix = 0;
      while (prefix < commonLength && before[prefix] === after[prefix]) prefix++;
      if (prefix < 30 && !similarDraftEdges(before, after)) { reason = 'insufficient-shared-text'; continue; }
      if (protectedContextAt(before, prefix) || protectedContextAt(after, prefix)) { reason = 'protected-change'; continue; }
      let suffix = 0;
      while (suffix < commonLength - prefix && before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++;
      return result('revised', after, {commonPrefix: prefix, commonSuffix: suffix,
        sharedRatio: (prefix + suffix) / Math.max(before.length, after.length),
        change: {before: before.slice(prefix, before.length - suffix), after: after.slice(prefix, after.length - suffix)}});
    }
    return retain(reason);
  }

  function cleanArgonResponse(text, options) { return analyzeArgonResponse(text, options).text; }

  function responseIdentity(step, state, localIndex) {
    const info=step?.metadata?.sourceTrajectoryStepInfo;
    const cascadeId=info?.cascadeId||state?.conversationId||'';
    const trajectoryId=info?.trajectoryId||'';
    const stepIndex=Number.isInteger(info?.stepIndex)?info.stepIndex:
      state&&Number.isInteger(localIndex)?Number(state.trajectorySlice?.stepsSlice?.startIndex??0)+localIndex:null;
    if(!Number.isInteger(stepIndex))return null;
    const messageId=step?.step?.value?.messageId||'';
    return {key:JSON.stringify([cascadeId,trajectoryId,stepIndex,messageId]),cascadeId,trajectoryId,stepIndex,messageId};
  }

  function cleanupModels(modelConfigs) {
    if (!modelConfigs?.size) return GEMINI_CLEANUP_MODELS;
    const models = new Set(GEMINI_CLEANUP_MODELS);
    for (const [id, config] of modelConfigs) {
      if (!Number.isInteger(id)) continue;
      // Context selection now supports Claude too. Response cleanup stays Gemini-only.
      if (contextFamily(config) && /^(gemini|orchestrator)(-|$)/.test(modelSlug(config.modelId||config.label))) models.add(id);
      else models.delete(id);
    }
    return models;
  }

  function projectState(state, options = {}) {
    const slice = state?.trajectorySlice;
    const steps = slice?.stepsInSlice;
    if (!Array.isArray(steps)) return state;
    const models = cleanupModels(options.modelConfigs);
    let projectedSteps;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (step?.step?.case !== 'plannerResponse' || !models.has(step.metadata?.generatorModel)) continue;
      const value = step.step.value;
      if (!value || typeof value.response !== 'string') continue;
      // Distinct native/user-edited text is outside the automatic cleanup scope.
      if(value.modifiedResponse&&value.modifiedResponse!==value.response)continue;
      const result = analyzeArgonResponse(value.response,{complete:step.status===3});
      if(result.kind==='none')continue;
      if(result.kind!=='suffix') {
        const identity=responseIdentity(step,state,i);
        if(!identity||!value.messageId||!step.metadata?.sourceTrajectoryStepInfo?.cascadeId||
            !Number.isInteger(step.metadata.sourceTrajectoryStepInfo.stepIndex)) {
          options.onUnsupported?.('Missing stable response identity');
          continue;
        }
        const showingOriginal=options.showOriginal?.(identity.key)===true;
        options.onMatch?.({...identity,kind:result.kind,sourceCharacters:value.response.length,
          displayCharacters:result.text.length,showingOriginal});
        if(showingOriginal)continue;
      }
      const response = result.text;
      if (response === value.response) continue;
      projectedSteps ??= steps.slice();
      const projectedValue = {...value, response};
      if (value.modifiedResponse === value.response) projectedValue.modifiedResponse = response;
      projectedSteps[i] = {...step, step: {...step.step, value: projectedValue}};
    }
    return projectedSteps ? {...state, trajectorySlice: {...slice, stepsInSlice: projectedSteps}} : state;
  }

  function install(manager, options = {}) {
    if (!manager || typeof manager.getAgentStates !== 'function') throw new TypeError('Expected native agent-state manager');
    if (manager[INSTALL_KEY] && !manager[INSTALL_KEY].inspect().disposed) return manager[INSTALL_KEY];
    const records = new Map();
    let eligibleModels = GEMINI_CLEANUP_MODELS;
    let disposed = false, timer = null, updates = 0, projectedUpdates = 0;

    function inspect() {
      return {
        disposed,
        wrappedProviders: records.size,
        externalWrappers: [...records.values()].filter(r => r.provider.setState !== r.wrapper).length,
        deliveryErrors: [...records.values()].filter(r => r.lastError).map(r => r.lastError),
        matchedResponses: [...records.values()].reduce((n,r)=>n+r.matches.size,0),
        revisedResponses: [...records.values()].reduce((n,r)=>n+[...r.matches.values()].filter(m=>m.kind==='revised').length,0),
        originalViews: [...records.values()].reduce((n,r)=>n+[...r.matches.values()].filter(m=>m.showingOriginal).length,0),
        reversible: true,
        unsupportedResponses: [...records.values()].reduce((n,r)=>n+r.unsupported,0),
        updates,
        projectedUpdates,
        timerRunning: timer !== null
      };
    }

    function release(record, restoreSnapshot) {
      record.active = false;
      if (record.provider.setState === record.wrapper) record.provider.setState = record.original;
      if (restoreSnapshot) {
        const source = record.entry.underlyingProvider;
        const raw = typeof source?.getState === 'function' ? source.getState() : record.lastRaw;
        // Invoke the original local relay only; never overwrite a later wrapper.
        try { record.original.call(record.provider, raw); }
        catch (error) { record.lastError = String(error); }
      }
    }

    function refresh() {
      if (disposed) return inspect();
      const models = cleanupModels(options.modelConfigs);
      const eligibilityChanged = models.size !== eligibleModels.size || [...models].some(id => !eligibleModels.has(id));
      eligibleModels = models;
      const current = new Set();
      for (const [, entry] of manager.getAgentStates()) {
        const provider = entry?.provider;
        // A future provider layout must not turn the UI-only hook into a raw-state hook.
        if (!provider || provider === entry.underlyingProvider || typeof entry.underlyingProvider?.getState !== 'function' ||
            typeof provider.setState !== 'function' || typeof provider.getState !== 'function') continue;
        current.add(provider);
        const known = records.get(provider);
        if (known) {
          known.entry = entry;
          if (eligibilityChanged && provider.setState === known.wrapper) known.wrapper.call(provider, entry.underlyingProvider.getState());
          continue;
        }
        const original = provider.setState;
        const record = {provider, entry, original, active: true, lastRaw: provider.getState(), wrapper: null, lastError: null,
          matches:new Map(),originalChoices:new Set(),unsupported:0};
        record.wrapper = function (raw, ...rest) {
          if (!record.active) return original.call(this, raw, ...rest);
          record.lastRaw = raw;
          let projected=raw,projectionError=null;
          // A cleanup failure must still deliver the original native update.
          try {
            const matches=new Map();
            let unsupported=0;
            projected = projectState(raw,{modelConfigs:options.modelConfigs,showOriginal:key=>record.originalChoices.has(key),
              onMatch:match=>matches.set(match.key,match),onUnsupported:()=>unsupported++});
            record.matches=matches;
            record.unsupported=unsupported;
          }
          catch (error) { projectionError = String(error); }
          updates++;
          if (projected !== raw) projectedUpdates++;
          try {
            const result=original.call(this, projected, ...rest);
            record.lastError=projectionError;
            return result;
          } catch (error) { record.lastError=String(error);throw error; }
        };
        provider.setState = record.wrapper;
        records.set(provider, record);
        // Existing native listeners receive one local projection immediately.
        record.wrapper.call(provider, record.lastRaw);
      }
      for (const [provider, record] of records) {
        if (!current.has(provider)) { release(record, false); records.delete(provider); }
      }
      return inspect();
    }

    const controller = {
      refresh,
      inspect,
      listMatches:()=>[...records.values()].flatMap(record=>[...record.matches.values()].map(match=>({...match}))),
      setOriginal(key,enabled) {
        if(disposed)return false;
        for(const record of records.values()) {
          if(!record.matches.has(key)||record.provider.setState!==record.wrapper)continue;
          if(enabled)record.originalChoices.add(key);else record.originalChoices.delete(key);
          try {record.wrapper.call(record.provider,record.entry.underlyingProvider.getState());return true;}
          catch(error){record.lastError=String(error);return false;}
        }
        return false;
      },
      dispose() {
        if (disposed) return inspect();
        disposed = true;
        if (timer !== null) { clearInterval(timer); timer = null; }
        for (const record of records.values()) release(record, true);
        records.clear();
        if (manager[INSTALL_KEY] === controller) delete manager[INSTALL_KEY];
        return inspect();
      }
    };
    Object.defineProperty(manager, INSTALL_KEY, {value: controller, configurable: true});
    refresh();
    const intervalMs = options.intervalMs === undefined ? 1000 : options.intervalMs;
    if (intervalMs > 0) {
      timer = setInterval(refresh, intervalMs);
      timer.unref?.();
    }
    return controller;
  }

  function nativeResponseStep(element) {
    let host;
    for(let node=element,depth=0;node&&depth<4;node=node.parentElement,depth++) {
      const key=Object.keys(node).find(key=>key.startsWith('__reactFiber$'));
      if(key){host=node[key];break;}
    }
    let root=host;while(root?.return)root=root.return;
    if(root?.stateNode?.current!==root&&host?.alternate)host=host.alternate;
    for(let fiber=host,depth=0;fiber&&depth<24;fiber=fiber.return,depth++) {
      const step=fiber.memoizedProps?.step;
      if(step?.step?.case==='plannerResponse'&&step.metadata?.sourceTrajectoryStepInfo)return step;
    }
    return null;
  }

  function mountControls(doc, policies, isChinese = () => true) {
    const bindings=new Map();
    let disposed=false,last={visibleMatches:0,buttons:0,missingControls:0,error:null};
    function remove(container,binding){binding.holder.remove();bindings.delete(container);}
    function refresh() {
      if(disposed)return last;
      try {
        const matches=new Map();
        for(const policy of policies())for(const match of policy.listMatches?.()??[])matches.set(match.key,{...match,policy});
        const seen=new Set(),unidentified=new Set();let visibleMatches=0,missingControls=0;
        // Thinking and tool renderers also contain Markdown for this same step.
        // Only the native response-text container is a response control target.
        for(const container of doc.querySelectorAll('[data-testid="planner-response-text"]')) {
          const step=nativeResponseStep(container),identity=responseIdentity(step);
          if(!identity){unidentified.add(container);continue;}
          const match=identity&&matches.get(identity.key);
          if(!match)continue;
          visibleMatches++;
          seen.add(container);
          const root=Array.from(container.children).find(child=>child.hasAttribute('data-markdown-root'));
          if(!root) {
            missingControls++;
            bindings.get(container)?.holder.remove();
            // A missing or newly wrapped body must not hide its original text.
            if(!match.showingOriginal)match.policy.setOriginal(match.key,true);
            continue;
          }
          let binding=bindings.get(container);
          if(binding&&binding.key!==match.key){remove(container,binding);binding=null;}
          if(!binding) {
            const holder=doc.createElement('div'),button=doc.createElement('button');
            holder.className='ag-response-controls';holder.dataset.agEnhancement='response-controls';
            button.type='button';button.className='ag-response-original';button.dataset.agEnhancement='response-original';
            holder.append(button);container.append(holder);
            binding={holder,button,key:match.key,policy:match.policy,showingOriginal:match.showingOriginal};
            button.addEventListener('click',event=>{
              event.preventDefault();event.stopPropagation();
              binding.policy.setOriginal(binding.key,!binding.showingOriginal);
              refresh();
            });
            bindings.set(container,binding);
          } else if(binding.holder.parentElement!==container)container.append(binding.holder);
          binding.policy=match.policy;binding.showingOriginal=match.showingOriginal;
          const label=isChinese()?(match.showingOriginal?'返回去重显示':'查看原始回复'):
            (match.showingOriginal?'Show cleaned reply':'View original reply');
          if(binding.button.textContent!==label)binding.button.textContent=label;
          const pressed=String(match.showingOriginal);
          if(binding.button.getAttribute('aria-pressed')!==pressed)binding.button.setAttribute('aria-pressed',pressed);
        }
        for(const [container,binding] of bindings) {
          if(!container.isConnected){remove(container,binding);continue;}
          if(seen.has(container))continue;
          const match=matches.get(binding.key),identity=responseIdentity(nativeResponseStep(container));
          if((!identity||container.getAttribute('data-testid')!=='planner-response-text')&&match&&(!identity||identity.key===binding.key)) {
            unidentified.delete(container);
            visibleMatches++;missingControls++;binding.holder.remove();
            if(!match.showingOriginal)match.policy.setOriginal(match.key,true);
          } else remove(container,binding);
        }
        if(unidentified.size&&matches.size) {
          missingControls+=unidentified.size;
          // Fresh unknown response identities cannot safely receive a restore button.
          for(const match of matches.values())if(!match.showingOriginal)match.policy.setOriginal(match.key,true);
        }
        last={visibleMatches,buttons:[...bindings.values()].filter(binding=>binding.holder.isConnected).length,missingControls,error:null};
      } catch(error){last={...last,error:String(error)};}
      return last;
    }
    return {refresh,inspect:()=>({...last,disposed}),dispose(){disposed=true;for(const [container,binding] of bindings)remove(container,binding);}};
  }

  return Object.freeze({analyzeArgonResponse, cleanArgonResponse, responseIdentity, projectState, install, mountControls});
  })();
  if (typeof module !== 'undefined' && module.exports) module.exports = {contextStats,translateText,modelSelectionAdapter,
    providersFor,enableContextSelector,showThinkingEffort,createMenuSelect,createContextSelector,contextFamily,contextChoices,selectedOption,
    theoreticalContextMax,readModelCapabilities,isCatalogOrigin,migrateContextPreferences,formatCompactTokens,
    windowSync,contextPolicy,installRequestPolicy,installRequestTransport,contextLimitRejected,matchBackendRequest,
    responseCleanupCore};
  if (typeof document === 'undefined') return;
  const nativePreferenceKey='codex.antigravity.enhancementPreferences';
  let nativePreferences={},nativeRaw,appLocale;
  try{
    const items=await global.nativeStorage?.getItems?.();
    appLocale=items?.['agy.locale'];
    nativeRaw=items?.[nativePreferenceKey];
    nativePreferences=JSON.parse(nativeRaw??'{}')??{};
  }catch{}
  global.__antigravityEnhancements?.dispose();
  const contextPreferenceKey='codex.antigravity.contextWindows';
  function readLocalWindows(){
    try{return JSON.parse(localStorage.getItem(contextPreferenceKey)??'{}');}catch{return {};}
  }
  let contextWindows=migrateContextPreferences([readLocalWindows(),externalPreferences.contextWindows,nativePreferences.contextWindows]);
  localStorage.setItem(contextPreferenceKey,JSON.stringify(contextWindows));
  const originalText = new WeakMap();
  const originalAttributes = new WeakMap();
  const controllers = new Map();
  const requestPolicies = new Map(), modelConfigs = new Map(), presentationPolicies = new Map();
  const numericAliases = new Map(), modelAliases = new Map(), modelCapabilities = new Map(), stepCapabilities = new Map(), catalogModels = new Map();
  const recentRequests = new Map(), observedLimits = new Map();
  let catalogSignature,lastCatalogProbe=0;
  let presentationExpected=false,presentationError=null;
  function presentationStatus(){
    const states=Array.from(presentationPolicies.values(),p=>p.inspect());
    return {expected:presentationExpected,installed:states.length>0,
      healthy:!presentationError&&states.length>0&&states.every(s=>!s.disposed&&s.externalWrappers===0&&s.wrappedProviders>0&&s.deliveryErrors.length===0&&s.reversible===true&&s.unsupportedResponses===0)&&!responseControls.inspect().error&&responseControls.inspect().missingControls===0&&responseControls.inspect().disposed!==true,
      deliveryErrors:states.flatMap(s=>s.deliveryErrors),
      matchedResponses:states.reduce((n,s)=>n+s.matchedResponses,0),revisedResponses:states.reduce((n,s)=>n+s.revisedResponses,0),
      originalViews:states.reduce((n,s)=>n+s.originalViews,0),reversible:true,controls:responseControls.inspect(),
      unsupportedResponses:states.reduce((n,s)=>n+s.unsupportedResponses,0),
      wrappedProviders:states.reduce((n,s)=>n+s.wrappedProviders,0),
      updates:states.reduce((n,s)=>n+s.updates,0),projectedUpdates:states.reduce((n,s)=>n+s.projectedUpdates,0),error:presentationError};
  }
  function ensurePresentationPolicy(manager){
    if(!manager)return;
    try{
      let policy=presentationPolicies.get(manager);
      if(!policy){policy=responseCleanupCore.install(manager,{intervalMs:0,modelConfigs});presentationPolicies.set(manager,policy);}
      policy.refresh();presentationError=null;
    }catch(error){presentationError=String(error);}
  }
  let lastRequestPolicy=null,lastBackendPolicy=null;
  const languageKey = 'codex.antigravity.interfaceLanguage';
  let language = externalPreferences.language ?? nativePreferences.language ?? localStorage.getItem(languageKey) ?? 'zh-CN';
  // The App can finish loading its own catalog after the document is ready.
  let nativeLanguage=false;
  function syncLanguage(){
    const locale=global.chrome?.i18n?.getUILanguage?.() || appLocale;
    if(!locale || (!nativeLanguage && !appLocale && /^en\b/i.test(locale) && !document.getElementById('appearance-language')))return;
    const next=/^zh[-_](CN|Hans)\b/i.test(locale)?'zh-CN':'en';
    if(nativeLanguage && language===next)return;
    if(!nativeLanguage){
      languageMenu?.disposeMenu();languageMenu=null;document.getElementById('ag-language-row')?.remove();
      language='en';localizeTree(document.body);
      nativeLanguage=true;
    }
    language=next;
    void persistPreferences();
  }
  const responseControls=responseCleanupCore.mountControls(document,()=>presentationPolicies.values(),()=>language==='zh-CN');
  let savedPreferences=JSON.stringify(externalPreferences.contextWindows)===JSON.stringify(contextWindows)?nativeRaw:null;
  async function persistPreferences(){
    const value=JSON.stringify({language,contextWindows});
    if (value===savedPreferences) return;
    const previous=savedPreferences;savedPreferences=value;
    try {await global.nativeStorage?.updateItems?.({[nativePreferenceKey]:value});}
    catch(error) {
      if (savedPreferences===value) savedPreferences=previous;
      console.warn('[Antigravity UI preferences]',String(error));
    }
  }
  let alive = true, scheduled = null,languageMenu=null;
  const pending = new Set();
  const requestTransport=installRequestTransport(global,{resolve:preferencesForRequests,
    record:rememberRequest,lookup:lookupRequest,fail:handleRequestError});
  const pdfViewer = ':is([data-testid="artifact-pdf-view"],.pdf-sdk-root,[data-testid="pdf-viewport"],.pdf-viewport,[data-testid="pdf-text-layer"])';
  const insidePdfViewer = node => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest(pdfViewer);
  // The standalone theme can override root font variables on body.
  const nativeBodyStyle = getComputedStyle(document.body);
  const nativePdfFonts = ['--font-sans','--font-mono','--default-font-family','--default-mono-font-family']
    .map(name => `${name}:${nativeBodyStyle.getPropertyValue(name).trim() || 'initial'}`).join(';');
  const nativeBodyFont = nativeBodyStyle.fontFamily;

  const style = document.createElement('style');
  style.dataset.agEnhancement = 'style';
  style.textContent = `
    :root{--font-sans:${fonts.textFontFamily},sans-serif;--font-mono:${fonts.codeFontFamily},monospace}
    body,:is(button,input,textarea,select):not(:where(${pdfViewer},${pdfViewer} *)){font-family:${fonts.textFontFamily},sans-serif!important}
    :is(pre,code,.font-mono,.monaco-editor):not(:where(${pdfViewer},${pdfViewer} *)){font-family:${fonts.codeFontFamily},monospace!important}
    :is(.xterm,.xterm-rows):not(:where(${pdfViewer},${pdfViewer} *)){font-family:${fonts.terminalFontFamily},monospace!important}
    :where(${pdfViewer}):not(:where(${pdfViewer} *)){font-family:${nativeBodyFont};${nativePdfFonts}}
    .ag-response-controls{display:flex;justify-content:flex-start;margin-top:8px}
    .ag-response-original{appearance:none;padding:2px 0;border:0;border-radius:3px;background:transparent;
      color:var(--secondary-foreground,#71717a);font:inherit;font-size:12px;line-height:20px;cursor:pointer}
    .ag-response-original:hover{text-decoration:underline;color:var(--foreground,#222)}
    .ag-response-original:focus-visible{outline:2px solid var(--ring,#888);outline-offset:3px}
    .ag-menu-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:5px;flex:none;
      height:28px;padding:0 7px;border:0;border-radius:7px;background:transparent;color:var(--secondary-foreground,#71717a);
      font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap}
    .ag-menu-trigger svg{flex:none;opacity:.8}
    .ag-menu-trigger:hover,.ag-menu-trigger[aria-expanded="true"]{background:var(--secondary,rgba(127,127,127,.10))}
    .ag-context-selector{margin:0 2px}
    .ag-context-selector[hidden]{display:none!important}
    .ag-menu-trigger:focus-visible{outline:2px solid var(--ring,#8888);outline-offset:1px}
    .ag-menu-trigger:disabled{opacity:.5;cursor:default}
    .ag-select-menu{position:fixed;inset:auto;margin:0;z-index:2147483001;min-width:164px;max-height:calc(100vh - 16px);overflow-y:auto;
      box-sizing:border-box;padding:5px;border:1px solid var(--border,#dedede);border-radius:12px;
      background:var(--popover,var(--background,#fff));color:var(--popover-foreground,var(--foreground,#222));
      box-shadow:0 4px 14px #00000012,0 1px 3px #0000000a;font:13px/20px ${fonts.textFontFamily},sans-serif}
    .ag-select-menu[hidden]{display:none!important}
    .ag-menu-heading{padding:3px 8px 5px;color:var(--muted-foreground,#858585);font-size:12px;font-weight:500}
    .ag-menu-item{display:flex;align-items:center;justify-content:space-between;gap:24px;width:100%;min-height:32px;
      padding:5px 8px;border:0;border-radius:6px;background:transparent;color:inherit;text-align:left;
      font:inherit;cursor:pointer;outline:none;white-space:nowrap}
    .ag-menu-item:hover,.ag-menu-item:focus-visible{background:var(--accent,var(--secondary,#ededed))}
    .ag-menu-check{flex:none;visibility:hidden}
    .ag-menu-item[aria-checked="true"] .ag-menu-check{visibility:visible}
    .ag-language-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:12px 0;
      border-bottom:1px solid var(--border,#8884);font-size:13px}
    .ag-language-selector{min-width:132px;height:32px;border:1px solid var(--border,#dedede);border-radius:8px;padding:0 10px;color:var(--foreground,#222)}
  `;
  document.head.append(style);
  const excludedContent = [
    pdfViewer,'[data-ag-enhancement]','script','style','pre','code','.font-mono','iframe','webview','.monaco-editor','.xterm',
    '.markdown','[data-markdown-root]','.md-table-bleed','.cursor-edit',
    '[data-testid="planner-response-text"]','[data-testid="progress-update-response-text"]',
    '[data-testid="user-message-content"]','[data-testid="user-message-document-chip"]',
    '[data-testid="input-attachment"]','[data-testid="file-title-name"]','[data-testid="sidecar-iframe-slot"]',
    '[data-testid="artifact-row"]','[data-testid="csv-scroll-viewport"]',
    '[data-testid="breadcrumb-segment"]','[data-project-label]','[data-project-name]',
    '[data-testid="conversation-row-sidebar"]','[data-testid^="project-row"]','[data-testid^="file-tree-node"]',
    '[role="treeitem"]','[data-testid="side-question-question"]','[data-testid="side-question-followup-user"]',
    '[data-testid="side-question-answer"]','[data-testid="side-question-followup-thinking"]',
    '[data-testid="step-plan-item"]','[data-testid="feed-details-plan-content"]',
    '[data-testid="comment-card-text"]','[data-testid="attached-context-pill"]',
    '[data-testid="side-question-tab-header-name"]',
    '[data-testid="conversation-navigator-card"] > .line-clamp-2:not(:has(> span))',
    '[data-testid="conversation-navigator-card"] > .line-clamp-3',
    '[data-testid="conversation-navigator-group-card-header"] > [data-titled]',
    '[data-testid="conversation-navigator-group-card"] li button > .text-secondary-foreground'
  ].join(',');
  const editorContent = '[contenteditable]:not([contenteditable="false"])';

  function outsideUi(element, knownSafe = false) {
    return !element || (!knownSafe && !!element.closest(excludedContent));
  }

  function translateContextFragment(source, node, element) {
    const previous = node.previousSibling;
    const preceding = previous?.nodeType === Node.TEXT_NODE ? previous.nodeValue : '';
    switch (source) {
      case '% used':
        if (/^\d+$/.test(preceding) || element.closest('[data-testid="context-usage-panel"]')) return '% 已用';
        break;
      case '% left':
        if (/^\d+$/.test(preceding) || element.closest('[data-testid="model-quota-panel"]')) return '% 剩余';
        break;
      case ' of':
        if (/^\d+(?:\.\d+)?[KM]?$/.test(preceding) || element.closest('[data-testid="context-usage-panel"]')) return ' /';
        break;
    }
  }

  function localizeNode(node, knownSafe = false) {
    const element = node.parentElement;
    if (outsideUi(element, knownSafe) || element.closest(`input,textarea,svg,${editorContent}`)) return;
    const current = node.nodeValue;
    const previous = originalText.get(node);
    const source = previous && current === previous.translated ? previous.source : current;
    const translated = language === 'zh-CN'
      ? translateContextFragment(source,node,element) ?? translateText(source,translations,!!element.closest(nativeStatus))
      : source;
    originalText.set(node, {source, translated});
    if (current !== translated) node.nodeValue = translated;
  }

  function localizeAttributes(element, knownSafe = false) {
    if (outsideUi(element, knownSafe)) return;
    const editable = element.closest(editorContent);
    if (editable && editable !== element) return;
    let records = originalAttributes.get(element);
    if (!records) { records = {}; originalAttributes.set(element, records); }
    for (const attribute of ['title', 'aria-label', 'placeholder', 'data-placeholder']) {
      const current = element.getAttribute(attribute);
      if (!current) continue;
      const previous = records[attribute];
      const source = previous && current === previous.translated ? previous.source : current;
      const translated = language === 'zh-CN' ? translateText(source,translations,!!element.closest(nativeStatus)) : source;
      records[attribute] = {source, translated};
      if (current !== translated) element.setAttribute(attribute, translated);
    }
  }

  function localizeTree(root) {
    if(nativeLanguage)return;
    if (root.nodeType === Node.TEXT_NODE) { localizeNode(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excludedContent)) return;
    localizeAttributes(root, true);
    if (root.closest(editorContent)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.matches(excludedContent)) return NodeFilter.FILTER_REJECT;
          if (node.matches(editorContent)) {
            localizeAttributes(node, true);
            return NodeFilter.FILTER_REJECT;
          }
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) {
      if (walker.currentNode.nodeType === Node.TEXT_NODE) localizeNode(walker.currentNode, true);
      else localizeAttributes(walker.currentNode, true);
    }
  }

  function modelSelectionAdapter(store, selector, nativeSelect) {
    if (typeof selector?.setSelectedModel !== 'function' || !selector.selectedModel) return null;
    const hasStore=typeof store?.getState==='function' && !!store.getState()?.modelSelection;
    return {
      kind:hasStore?'native-redux':'native',
      contextWindowSetterReady:typeof (selector.contextWindow?.select??nativeSelect)==='function'||selector.setSelectedModel.length>=2,
      getModelConfigForConversation:()=>selector.selectedModel,
      getContextWindowForConversation(id) {
        const nativeWindow=selector.contextWindow?.selected;
        if(typeof nativeWindow==='string')return nativeWindow;
        const selection=hasStore ? store.getState().modelSelection : null;
        if(!selection)return undefined;
        const conversation=id ? selection.byConversation?.[id] : undefined;
        if (conversation) return conversation.contextWindow;
        return selection.default?.model===selector.selectedModel.value ? selection.default.contextWindow : undefined;
      },
      setModelConfigByLabelForConversation(label, id, unused, contextWindow) {
        if (label!==selector.selectedModel.label || typeof contextWindow!=='string' || !contextWindow) return false;
        // Use the native callback so queued-message and running-turn bookkeeping stay intact.
        if(typeof selector.contextWindow?.select==='function')selector.contextWindow.select(selector.selectedModel,contextWindow);
        else if(typeof nativeSelect==='function')nativeSelect(selector.selectedModel,contextWindow);
        else if(selector.setSelectedModel.length>=2)selector.setSelectedModel(selector.selectedModel,contextWindow);
        else return false;
        return true;
      }
    };
  }

  function enableContextSelector(features) {
    if(typeof features?.get !== 'function' || typeof features.getCache?.set !== 'function')return false;
    const current=features.get('contextWindowSelector');
    if(current?.enabled!==true)features.getCache.set('contextWindowSelector',{...current,enabled:true});
    return features.get('contextWindowSelector')?.enabled===true;
  }

  function showThinkingEffort(features) {
    if (typeof features?.get !== 'function') return undefined;
    const models = features.get('models');
    if (models?.hideThinkingEffort !== true || typeof features.getCache?.set !== 'function') {
      return models?.hideThinkingEffort;
    }
    features.getCache.set('models', {...models, hideThinkingEffort: false});
    return features.get('models')?.hideThinkingEffort;
  }

  function providersFor(model) {
    const key = Object.keys(model).find(k => k.startsWith('__reactFiber$'));
    let host=model[key],root=host;while(root?.return)root=root.return;
    if(root?.stateNode?.current!==root&&host?.alternate)host=host.alternate;
    let conversation, service, features, models, store, selector,nativeSelect,manager;
    for (let fiber = host, depth = 0; fiber && depth < 400; fiber = fiber.return, depth++) {
      const props=fiber.memoizedProps;
      // The menu wrapper drops the length argument; its parent retains the native two-argument callback even when the flag is off.
      if(props?.selectedModel && typeof props.setSelectedModel==='function' && props.setSelectedModel.length>=2)nativeSelect??=props.setSelectedModel;
      const value = fiber.memoizedProps?.value;
      if (!value || typeof value !== 'object') continue;
      if (value.cascadeContext?.state?.agentStateProvider) conversation ??= value;
      if (typeof value.createAgentStateProviderForConvo === 'function') service ??= value;
      if (typeof value.getAgentStates === 'function') manager ??= value;
      if (typeof value.getContextWindowForConversation === 'function') models ??= value;
      if (typeof value.getCache?.set==='function' && typeof value.get === 'function') features ??= value;
      if (typeof value.store?.getState === 'function' && value.store.getState()?.modelSelection) store ??= value.store;
      if (typeof value.setSelectedModel === 'function' && value.selectedModel) selector ??= value;
      if (conversation && service && features && models && manager) break;
    }
    // 2.26 moved model selection from the legacy provider into the Redux store.
    models ??= modelSelectionAdapter(store,selector,nativeSelect);
    return {conversation, service, features, models,selector,store,manager};
  }

  function capabilityKey(model) {
    return modelSlug(model?.modelId??model?.label);
  }
  function lookupModel({planModel,alias}) {
    if(alias!=null)return typeof alias==='number'?numericAliases.get(alias):modelAliases.get(alias);
    const listed=modelConfigs.get(planModel) ?? modelAliases.get(planModel);
    if(listed)return listed;
    const entry=catalogModels.get(planModel) ?? catalogModels.get(modelSlug(planModel));
    return modelAliases.get(capabilityKey(entry));
  }
  function modelSelection(model) {
    const modelKey=capabilityKey(model);
    const info=stepCapabilities.get(modelKey) ?? modelCapabilities.get(modelKey) ?? model?.modelInfo;
    const calibration=observedLimits.get(modelKey);
    let choices=contextChoices(model,info,calibration?.limit);
    if (!choices) return {};
    const exact=contextWindows[choices.preferenceKey];
    const legacy=contextWindows[choices.family];
    // Keep deliberately smaller family choices. Historical top choices follow new capacity.
    const oldMax=choices.options.find(o=>o.value==='max')?.label;
    const saved=exact ?? (legacy===oldMax?'max':legacy);
    const option=calibration?.rejected ? choices.options.find(option=>option.value==='default') ??
      {value:'default',label:'Default'} : selectedOption(choices,saved);
    if (calibration?.rejected) choices={...choices,options:[option]};
    return {modelKey,choices,option,intent:modelKey+'\n'+(saved??'')};
  }
  function preferencesForRequests(id, plan) {
    let controller=Array.from(controllers.values()).find(state=>state.id===id);
    if (!controller && plan.orchestration && controllers.size===1) {
      const only=controllers.values().next().value;
      if(!only.id) controller=only;
    }
    const planner=lookupModel(plan);
    // A customized Orchestrator sends its underlying planner enum on the wire.
    const isOrchestrator=/^orchestrator\b/.test(controller?.contextFamily??'');
    const model=isOrchestrator && (plan.orchestration || (controller.id===id && planner && /^gemini-/.test(capabilityKey(planner)) && !/^orchestrator\b/.test(contextFamily(planner))))
      ? controller.modelConfig : planner;
    const selection=modelSelection(model);
    if (!selection.option || selection.choices.source==='unknown') return;
    const slice=controller?.provider?.getState()?.trajectorySlice;
    return {model,...selection,plannerModelKey:capabilityKey(planner)||undefined,
      beforeExecutorCount:slice?.totalExecutorMetadataLength,beforeStep:controller?.stats?.step};
  }
  function addStepCapabilities(slice) {
    for (const step of slice?.stepsInSlice??[]) {
      const info=step.metadata?.modelInfo;
      if (theoreticalContextMax(info)===undefined) continue;
      const nativeModel=lookupModel({planModel:info.modelId}) ?? lookupModel({planModel:step.metadata?.generatorModel});
      const key=capabilityKey(nativeModel) || modelSlug(info.modelName ?? (typeof info.modelId==='string'?info.modelId:''));
      if (key) stepCapabilities.set(key,info);
    }
  }
  // The loader already verified the live Hub origin. Never send a catalog
  // request to a different origin, even if the page has a custom base URL.
  function isCatalogOrigin(origin) {
    return /^https:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(origin) ||
      /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) && Number(origin.split(':').pop())<=65535;
  }
  function refreshCapabilities(signature) {
    if (signature===catalogSignature || Date.now()-lastCatalogProbe<10000) return;
    const csrf=global.__APP_CONFIG__?.csrfToken;
    if (typeof csrf!=='string' || !csrf || !isCatalogOrigin(location.origin)) return;
    catalogSignature=signature;
    lastCatalogProbe=Date.now();
    void fetch(location.origin+languageServerService+'GetAvailableModels',{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json','Connect-Protocol-Version':'1','X-Codeium-Csrf-Token':csrf},
      body:JSON.stringify({forceRefresh:false}),signal:AbortSignal.timeout(8000)})
      .then(response=>response.ok?response.json():null).then(data=>{
        if (!alive || signature!==catalogSignature) return;
        if (!data) {catalogSignature=undefined;return;}
        modelCapabilities.clear();catalogModels.clear();
        for (const [id,info] of readModelCapabilities(data)) {
          modelCapabilities.set(id,info);
          const model=modelAliases.get(id)??{modelId:id,label:info.displayName};
          catalogModels.set(id,model);
          if (info.model!==undefined) catalogModels.set(info.model,model);
        }
        refreshContextSelectors();
      }).catch(()=>{if (catalogSignature===signature) catalogSignature=undefined;});
  }
  function rememberRequest(record) {
    lastRequestPolicy=record;
    if (typeof record.conversationId!=='string' || !record.conversationId) return record;
    const pending=recentRequests.get(record.conversationId)??[];
    if(record.clientMessageId) {
      const existing=pending.findIndex(request=>request.clientMessageId===record.clientMessageId);
      if(existing>=0) pending.splice(existing,1);
    }
    pending.push(record);
    if (pending.length>8) pending.shift();
    recentRequests.delete(record.conversationId);
    recentRequests.set(record.conversationId,pending);
    if (recentRequests.size>64) recentRequests.delete(recentRequests.keys().next().value);
    return record;
  }
  function lookupRequest(id,messageId) {
    if (typeof messageId!=='string' || !messageId) return undefined;
    return recentRequests.get(id)?.find(request=>request.clientMessageId===messageId && Date.now()-request.time<300000);
  }
  function recordOutcome(request, data) {
    request.outcome={method:request.method,conversationId:request.conversationId,modelId:request.modelId,...data};
    if (request===lastRequestPolicy || !lastBackendPolicy) lastBackendPolicy=request.outcome;
  }
  function handleRequestError(request, error) {
    if(!alive || request.outcome || !request.maxTokenLimit || !contextLimitRejected(error)) return;
    const detail=String(error.rawMessage ?? error.message ?? '');
    const advertised=Number(/(?:maximum|at most|cannot exceed|must be (?:less than|<=))\s+(?:is\s+)?([0-9,]+)/i.exec(detail)?.[1]?.replace(/,/g,''));
    const smaller=(contextDefaults.presets??[]).filter(option=>option.tokens<request.maxTokenLimit).at(-1)?.tokens;
    const limit=validTokens(advertised)&&advertised<request.maxTokenLimit?advertised:smaller;
    observedLimits.set(request.modelKey,limit?{limit}:{rejected:true});
    recordOutcome(request,{matches:false,reason:'limit-rejected',nextLimit:limit??null});
    refreshContextSelectors();
  }
  function checkBackend(id,slice,stats) {
    const pending=recentRequests.get(id);
    const executor=slice?.executorMetadatasInSlice?.at(-1);
    if (!pending?.length || !executor) return;
    const plan=requestModel(executor.cascadeConfig);
    const model=plan && lookupModel(plan);
    const request=matchBackendRequest(pending,slice,stats,executor,capabilityKey(model),plan);
    if (!request) return;
    if (executor.executionError && contextLimitRejected({message:executor.executionError})) {
      handleRequestError(request,{message:executor.executionError});
      return;
    }
    if (!stats || !request.maxTokenLimit || !validTokens(stats.limit)) return;
    const clamped=stats.limit<request.maxTokenLimit;
    if (clamped) observedLimits.set(request.modelKey,{limit:stats.limit});
    recordOutcome(request,{executionId:executor.executionId,maxTokenLimit:stats.limit,matches:!clamped});
  }
  function ensureRequestPolicy(service,selector) {
    const configs=[...(selector?.userStatus?.cascadeModelConfigData?.clientModelConfigs??[]),
      ...(Array.isArray(selector?.modelOptions)?selector.modelOptions:[]),selector?.selectedModel];
    for(const config of configs) {
      const choice=config?.modelOrAlias?.choice;
      const value=config?.value??(choice?.case==='model'?choice.value:undefined);
      if (!config || typeof config.label!=='string' || !contextFamily(config)) continue;
      if (Number.isInteger(value) && value>0) modelConfigs.set(value,config);
      const id=capabilityKey(config);
      if (id) modelAliases.set(id,config);
      const alias=config.modelAlias ?? (choice?.case==='alias'?choice.value:undefined);
      if (typeof alias==='string') modelAliases.set(alias,config);
      else if (Number.isInteger(alias) && alias>0) numericAliases.set(alias,config);
    }
    if(!service)return;
    let policy=requestPolicies.get(service);
    if(!policy?.healthy()) {
      policy?.dispose();
      policy=installRequestPolicy(service,preferencesForRequests,rememberRequest,handleRequestError);
      requestPolicies.set(service,policy);
    }
  }

  function rememberWindow(family,window){
    const latest=migrateContextPreferences([contextWindows,readLocalWindows()]);
    if (latest[family]===window) return;
    if (!Object.hasOwn(latest,family) && Object.keys(latest).length>=64) delete latest[Object.keys(latest)[0]];
    latest[family]=window;
    contextWindows=latest;
    localStorage.setItem(contextPreferenceKey,JSON.stringify(latest));
    void persistPreferences();
  }
  function syncLocalWindows(event) {
    if (event.key!==contextPreferenceKey) return;
    contextWindows=migrateContextPreferences([readLocalWindows()]);
    refreshContextSelectors();
  }

  function mountContextSelector(model) {
    const parent = model.parentElement;
    const originalStyle = parent.getAttribute('style');
    parent.style.display = 'flex';
    parent.style.alignItems = 'center';
    const state = {model,selector:null,stats:null,id:null,service:null,provider:null,subscription:null};
    function selectWindow(window){
      const key=state.preferenceKey;
      if (!key || !state.selector.options.some(option=>option.value===window)) return;
      rememberWindow(key,window);
      refreshContextSelectors();
    }
    let menuKey;
    state.setChoices=choices=>{
      const key=JSON.stringify([language,choices?.preferenceKey,choices?.options]);
      if(menuKey===key)return;
      menuKey=key;
      const zh=language==='zh-CN';
      const selector=createContextSelector(document,selectWindow,choices?.options??[],zh?'默认':'Default');
      selector.setLabel(zh?'上下文长度':'Context window');
      selector.title=zh?'上下文长度':'Context window';
      state.selector?.disposeMenu();
      state.selector?.remove();
      parent.insertBefore(selector,model);
      state.selector=selector;
    };
    state.disconnect = () => {
      state.subscription?.dispose?.();
      if (state.ownsProvider) state.provider?.dispose?.();
      state.subscription=null;state.provider=null;state.ownsProvider=false;
    };
    state.dispose = () => {
      state.disconnect();state.selectionUnsubscribe?.();state.selector?.disposeMenu();state.selector?.remove();
      if(originalStyle===null)parent.removeAttribute('style');else parent.setAttribute('style',originalStyle);
    };
    return state;
  }

  function refreshContextSelectors() {
    syncLanguage();
    presentationExpected=false;
    if(!style.isConnected)document.head.appendChild(style);
    const models = Array.from(document.querySelectorAll('[data-testid="model-selector-trigger"], [aria-label^="Select model, current:"], [aria-label^="选择模型，当前："]'));
    for (const [model, state] of controllers) {
      if (!model.isConnected || !state.selector?.isConnected ||
          state.selector.parentElement!==model.parentElement || !models.includes(model)) {
        state.dispose();controllers.delete(model);
      }
    }
    for (const model of models) {
      const state=controllers.get(model) ?? mountContextSelector(model);
      controllers.set(model,state);
      const {conversation,service,features,models,selector,store,manager}=providersFor(model);
      state.thinkingEffortHidden=showThinkingEffort(features);
      ensureRequestPolicy(service,selector);
      ensurePresentationPolicy(manager);
      if(state.selectionStore!==store){
        state.selectionUnsubscribe?.();state.selectionStore=store;
        state.selectionSnapshot=store?.getState?.().modelSelection;
        state.selectionUnsubscribe=store?.subscribe?.(()=>{
          const next=store.getState().modelSelection;
          if(next===state.selectionSnapshot)return;
          state.selectionSnapshot=next;
          if(state.selectionRefreshPending)return;
          state.selectionRefreshPending=true;
          queueMicrotask(()=>{state.selectionRefreshPending=false;if(alive && model.isConnected)refreshContextSelectors();});
        });
      }
      const nativeProvider=conversation?.cascadeContext.state.agentStateProvider;
      const nativeState=nativeProvider?.getState();
      const id=nativeState?.conversationId ?? '';
      const changedConversation=state.id!==id;
      if(changedConversation){state.stats=null;state.windowSync=null;}
      const config=models?.getModelConfigForConversation?.(id)??selector?.selectedModel;
      state.modelConfig=config;
      const selection=modelSelection(config);
      const {choices,option}=selection;
      const family=choices?.family;
      state.setChoices(choices);
      state.contextFamily=family;
      state.preferenceKey=choices?.preferenceKey;
      state.targetTokens=option?.tokens??null;
      const zh=language==='zh-CN';
      const target=option?.tokens?.toLocaleString('en-US');
      const title=choices?.source==='unknown' ? (zh?'没有可靠上限，跟随官方默认':'No known limit. Using app default') :
        target ? (zh?'目标窗口约 ':'Target window ≈ ')+target+' tokens' : (zh?'跟随官方设置':'App setting');
      const live=state.stats?.limit;
      const tooltip=title+(live?'\n'+(zh?'本对话最近一次回报 ':'Last reported in chat: ')+live.toLocaleString('en-US')+' tokens':'');
      if(state.selector.title!==tooltip)state.selector.title=tooltip;
      if(id&&family&&/^(gemini|orchestrator)(-|$)/.test(choices.preferenceKey))presentationExpected=true;
      state.selector.hidden=!choices||!option;
      const nativeReady=option?.nativeValue!==undefined && models?.contextWindowSetterReady!==false &&
        typeof models?.setModelConfigByLabelForConversation==='function';
      state.selector.disabled=choices?.source==='unknown'||(!nativeReady && !requestTransport.healthy() && !requestPolicies.get(service)?.healthy());
      if(changedConversation||state.selector.hidden||state.selector.disabled)state.selector.closeMenu();
      state.modelApi=models?.kind??(models?'legacy':'unavailable');
      if(nativeReady){
        enableContextSelector(features);
        const target=option.nativeValue;
        const sync=windowSync(state.windowSync,{key:JSON.stringify([id,selection.modelKey,target]),
          target,selected:models.getContextWindowForConversation?.(id),
          idle:!id||nativeState?.fullyIdle===true,now:Date.now()});
        state.windowSync=sync.state;
        if(sync.select!==undefined)try {
          if(models.setModelConfigByLabelForConversation(config.label,id,false,sync.select)===false)state.windowSync.phase='failed';
        }catch{state.windowSync.phase='failed';}
        const picked=sync.save!==undefined&&choices.options.find(candidate=>candidate.nativeValue===sync.save);
        if(picked){
          rememberWindow(choices.preferenceKey,picked.value);
          queueMicrotask(()=>{if(alive)refreshContextSelectors();});
        }
      }else{
        state.windowSync=null;
      }
      state.choiceSource=choices?.source;
      state.selectedWindow=option?.value??null;
      state.selector.setValue(state.selectedWindow??'');
      state.contextSelectorReady=!state.selector.hidden && !state.selector.disabled && !!state.selector.value && state.selector.isConnected && state.selector.menuHealthy();
      state.contextSelectorEnabled=state.contextSelectorReady;
      if(!changedConversation && state.service===service && state.nativeProvider===nativeProvider)continue;
      state.disconnect();state.id=id;state.service=service;state.nativeProvider=nativeProvider;state.stats=null;
      if(!id)continue;
      try{
        state.provider=service?.createAgentStateProviderForConvo?.(id,{
          initialStepsSlice:{startIndex:-8},initialGeneratorMetadatasSlice:{startIndex:-3},
          initialExecutorMetadatasSlice:{startIndex:-1},trajectoryVerbosity:3,
          onError:error=>console.warn('[Antigravity context statistics]',String(error))
        })??nativeProvider;
        state.ownsProvider=state.provider!==nativeProvider;
        const provider=state.provider;
        const update=agent=>{
          if(!alive||state.id!==id||state.provider!==provider)return;
          const slice=agent?.trajectorySlice;
          state.stats=contextStats(slice,agent?.contextWindowUsage);
          addStepCapabilities(slice);
          if(slice)checkBackend(id,slice,state.stats);
        };
        state.subscription=provider?.onDidChange(update);
        update(provider?.getState());
      }catch(error){console.warn('[Antigravity context statistics]',String(error));}
    }
    refreshCapabilities([...modelAliases.keys()].sort().join('\n'));
    responseControls.refresh();
  }

  function languageControl() {
    if(nativeLanguage)return;
    if(languageMenu&&!languageMenu.isConnected){languageMenu.disposeMenu();languageMenu=null;}
    const heading=Array.from(document.querySelectorAll('[role="dialog"] :is(h1,h2,h3)')).find(n=>['Appearance','外观'].includes(n.textContent.trim()));
    if(!heading||document.getElementById('ag-language-row'))return;
    const row=document.createElement('div');row.className='ag-language-row';row.id='ag-language-row';row.dataset.agEnhancement='language';
    const label=document.createElement('label');label.htmlFor='ag-interface-language';
    label.textContent=language==='zh-CN'?'界面语言':'Interface language';
    const select=createMenuSelect(document,[{value:'zh-CN',label:'简体中文'},{value:'en',label:'English'}],setLanguage);
    languageMenu=select;select.id='ag-interface-language';select.classList.add('ag-language-selector');
    select.setLabel(label.textContent);select.setValue(language);row.append(label,select);
    const section=heading.parentElement?.parentElement;
    const dialog=heading.closest('[role="dialog"]');
    const anchor=section && section!==dialog && dialog.contains(section) ? section : heading;
    anchor.insertAdjacentElement('afterend',row);
  }
  function setLanguage(value) {
    if(nativeLanguage)return;
    language=value==='en'?'en':'zh-CN';localStorage.setItem(languageKey,language);
    void persistPreferences();
    document.documentElement.lang=language;
    localizeTree(document.body);
    const row=document.getElementById('ag-language-row');languageMenu?.disposeMenu();languageMenu=null;row?.remove();languageControl();
    refreshContextSelectors();
  }
  function processPending() {
    scheduled=null;if(!alive)return;
    syncLanguage();
    const nodes=Array.from(pending);pending.clear();
    for(const node of nodes)if(node.isConnected)localizeTree(node);
    refreshContextSelectors();languageControl();
  }
  const observer=new MutationObserver(records=>{
    for(const record of records){
      if(insidePdfViewer(record.target))continue;
      if(record.target.nodeType===Node.ELEMENT_NODE&&record.target.closest('[data-ag-enhancement]'))continue;
      if(record.type==='childList'){
        for(const node of record.addedNodes)if(!insidePdfViewer(node))pending.add(node);
      }
      else pending.add(record.target);
    }
    if(pending.size&&!scheduled)scheduled=setTimeout(processPending,60);
  });
  syncLanguage();
  if(!nativeLanguage)document.documentElement.lang=language;
  await persistPreferences();
  localizeTree(document.body);refreshContextSelectors();languageControl();
  global.addEventListener('storage',syncLocalWindows);
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder','data-placeholder','data-context-window']});
  const timer=setInterval(refreshContextSelectors,1800);
  global.__antigravityEnhancements={version:'persistent-10.1.0',contextStats,setLanguage,
    inspect:()=>({language,nativeLanguage,fonts,responseCleanup:presentationStatus(),requestPolicy:{
      installed:requestTransport.healthy()||Array.from(requestPolicies.values()).some(p=>p.healthy()),
      catalogModels:modelCapabilities.size,stepModels:stepCapabilities.size,families:[...new Set([...modelConfigs.values()].map(m=>contextFamily(m)).filter(Boolean))],
      lastApplied:lastRequestPolicy,lastBackend:lastBackendPolicy},
    meters:Array.from(controllers.values()).map(s=>({conversationId:s.id,modelApi:s.modelApi,
      thinkingEffortHidden:s.thinkingEffortHidden,
      contextFamily:s.contextFamily,preferenceKey:s.preferenceKey,targetTokens:s.targetTokens,
      contextSelectorEnabled:s.contextSelectorEnabled,contextSelectorRequired:!!s.contextFamily && s.choiceSource!=='unknown',
      contextSelectorReady:s.contextSelectorReady,choiceSource:s.choiceSource,
      contextSelector:{visible:!!s.selector.getClientRects().length,disabled:s.selector.disabled,tagName:s.selector.tagName,menuStyled:s.selector.menuHealthy(),options:s.selector.options.map(o=>o.value),besideModel:s.selector.parentElement===s.model.parentElement},
      selectedWindow:s.selectedWindow,windowSync:s.windowSync,stats:s.stats})),dictionaryEntries:Object.keys(translations).length}),
    dispose(){
      alive=false;observer.disconnect();clearInterval(timer);clearTimeout(scheduled);global.removeEventListener('storage',syncLocalWindows);
      requestTransport.dispose();for(const p of requestPolicies.values())p.dispose();requestPolicies.clear();
      for(const p of presentationPolicies.values())p.dispose();presentationPolicies.clear();responseControls.dispose();
      language='en';localizeTree(document.body);
      for(const s of controllers.values())s.dispose();controllers.clear();
      languageMenu?.disposeMenu();languageMenu=null;document.getElementById('ag-language-row')?.remove();style.remove();
    }
  };
})(globalThis);
