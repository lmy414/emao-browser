// The extension executes actions received from the local Broker.
(() => {
  const capabilities=['status','list_pages','open_browser','new_page','open','snapshot','find','screenshot','navigate','focus','close_page','click','fill','type','insert_text','clear','clipboard_read','clipboard_write','select','check','upload','hover','press','scroll','wait','evaluate','reload','task_end','task_keep','task_pause','task_touch','task_cleanup'];
  const connections=new Map(),downloads=[];
  const menuIds={settings:'emao-settings',pause:'emao-pause',reconnect:'emao-reconnect'};
  const { tr, watchLanguage, createSettingsStore, settingsChanged, taskActions } = EmaoExtensionTools;
  const settingsStore = createSettingsStore(browser, EMAO_GECKO_TARGET);
  const metadata = { adapter: EMAO_GECKO_TARGET, browserName: EMAO_GECKO_TARGET === 'camoufox' ? 'Camoufox' : 'Firefox',
    version: browser.runtime.getManifest().version };
  let runtime, tools, identities=[], rootId, rootName='Firefox', lastError='', actionError='', actionErrorTimer, paused=false, initializing, refreshing=Promise.resolve();
  const adapter = () => runtime ? 'camoufox' : 'firefox';
  const connected = () => [...connections.values()].filter(c => c.socket?.readyState === WebSocket.OPEN);
  const browserId = scope => `${adapter()}:${rootId}:${scope.id}`;
  const nativeMessage = body => browser.runtime.sendNativeMessage('com.emaostudio.browser', body);
  const send=(ws,value)=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(value));};
  async function runtimeCall(path,body,signal){
    const r=await fetch(`http://127.0.0.1:${runtime.port}${path}`,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+runtime.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal});
    const value=await r.json();if(!r.ok||value.ok===false)throw Error(value.error||tr('原生输入服务不可用。'));return value;
  }
  async function firefoxIdentities() {
    const scopes = [{ id: 'default', name: 'Firefox', cookieStoreId: 'firefox-default' }];
    let containers;
    try { containers = await browser.contextualIdentities.query({}); }
    catch { return scopes; } // Firefox can disable contextual identities in settings.
    for (const { cookieStoreId, name } of containers) {
      const id = cookieStoreId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
      scopes.push({ id, name, cookieStoreId });
    }
    return scopes;
  }
  const displayName = scope => !runtime && scope.id === 'default' ? scope.name : `${rootName} / ${scope.name}`;
  async function state(scope){return {...await tools.state(scope),...metadata,identitiesCount:connected().length,identityName:scope.name,displayName:displayName(scope),paused,capabilities,downloads:downloads.filter(d=>d.identity===scope.id).slice(-20)};}
  function actionTitle(){
    const detail=actionError||lastError;
    if(detail)return `Mori：${Array.from(detail).slice(0,160).join('')}`;
    if(paused)return tr('Mori — 网页操作已暂停');
    return tr('Mori — 打开 Agent 侧栏');
  }
  async function badge(){
    const online=connected().length > 0;
    const text=paused?tr('停'):actionError?'!':online?'':'!';
    const color=paused?'#6e7781':actionError||!online?'#cf222e':'#6e7781';
    try{
      await browser.browserAction.setBadgeText({text});
      await browser.browserAction.setBadgeBackgroundColor({color});
      await browser.browserAction.setTitle({title:actionTitle()});
    }catch{}
  }
  function reportError(message){
    actionError=String(message||tr('操作失败'));
    clearTimeout(actionErrorTimer);
    actionErrorTimer=setTimeout(()=>{actionError='';void badge();},8000);
    console.warn('Mori：'+actionError);
    void badge();
  }
  function pauseTitle(value=paused){return value?tr('恢复此浏览器的网页操作'):tr('暂停此浏览器的网页操作');}
  function syncMenus(value=paused){
    if(!browser.menus)return;
    try{const updated=browser.menus.update(menuIds.pause,{title:pauseTitle(value)});if(updated?.catch)updated.catch(()=>{});}catch{}
  }
  function createMenus(){
    if(!browser.menus)return;
    const items=[
      {id:menuIds.settings,title:tr('设置'),contexts:['browser_action']},
      {id:'emao-sep',type:'separator',contexts:['browser_action']},
      {id:menuIds.pause,title:pauseTitle(),contexts:['browser_action']},
      {id:menuIds.reconnect,title:tr('重新连接'),contexts:['browser_action']},
    ];
    let clearing;
    try{clearing=browser.menus.removeAll();}catch{return;}
    Promise.resolve(clearing).catch(()=>{}).then(()=>{
      for(const item of items){try{browser.menus.create(item,()=>void browser.runtime.lastError);}catch{}}
      try{const refreshed=browser.menus.refresh?.();if(refreshed?.catch)refreshed.catch(()=>{});}catch{}
      syncMenus();
    });
  }
  function openAgentSidebar(){
    try{
      const action=browser.sidebarAction;
      if(!action)throw Error(tr('当前浏览器不支持原生侧栏，请更新 Firefox 或 Camoufox。'));
      const opener=action.open?.bind(action)??action.toggle?.bind(action);
      if(!opener)throw Error(tr('当前浏览器不支持原生侧栏，请更新 Firefox 或 Camoufox。'));
      const opening=opener();
      actionError='';
      void badge();
      if(opening?.catch)opening.catch(error=>reportError(tr('无法打开 Agent 侧栏：{0}', error.message)));
    }catch(error){reportError(tr('无法打开 Agent 侧栏：{0}', error.message));}
  }
  async function openOptions(){
    try{await browser.runtime.openOptionsPage();actionError='';void badge();}
    catch(error){reportError(tr('无法打开设置：{0}', error.message));}
  }
  async function togglePaused(){
    try{await setPaused(!paused);syncMenus();}
    catch(error){reportError(tr('切换暂停失败：{0}', error.message));}
  }
  function reconnect(){
    for(const c of connections.values())c.socket?.close();
    connections.clear();
    return publish();
  }
  async function reconnectFromMenu(){
    actionError='';
    void badge();
    try{await reconnect();}
    catch(error){reportError(tr('重新连接失败：{0}', error.message));}
  }
  async function setPaused(value,except){
    paused=!!value;
    syncMenus();
    if(paused){
      for(const connection of connections.values())for(const control of connection.pending.values())if(control!==except)control.abort();
      void tools?.overlay.disableAll().catch(()=>{});
    }
    await browser.storage.local.set({paused});
    await publish();
    return {paused};
  }
  async function initialize(){
    if(initializing)return initializing;
    initializing=(async()=>{
      const stored=await browser.storage.local.get({instanceId:null,paused:false,restoredRuntime:null});rootId=stored.instanceId||crypto.randomUUID();paused=stored.paused;syncMenus();
      await browser.storage.local.set({instanceId:rootId});
      const local = EMAO_GECKO_TARGET === 'camoufox' ? await nativeMessage({ action: 'runtime' }) : null;
      runtime = local?.ok ? local : undefined;
      if(runtime){const s=await runtimeCall('/bootstrap');
        // Restored pages need the container fingerprints before their first document loads.
        if (s.ready === false) throw Error(tr('Camoufox 身份运行时仍在初始化。'));
        identities=s.identities;rootName=s.rootIdentity;
        if(stored.restoredRuntime!==local.port&&s.restoreTabs?.length){for(const t of s.restoreTabs){const scope=identities.find(i=>i.id===t.identity);if(scope&&/^https?:\/\//.test(t.url||''))await browser.tabs.create({url:t.url,cookieStoreId:scope.cookieStoreId});}await browser.storage.local.set({restoredRuntime:local.port});}
      }else{identities=await firefoxIdentities();}
      tools = createEmaoBrowserTools({
        nativeInput: Boolean(runtime), nativeMessage, settingsStore,
        nativeAction: (body, signal) => runtimeCall('/native-action', body, signal),
      });
    })().catch(e=>{initializing=null;throw e;});return initializing;
  }
  async function connect(scope){
    const current=connections.get(scope.id);
    if(current?.connecting||current?.socket?.readyState<=1){current.scope=scope;return;}
    const c={pending:new Map(),connecting:true,scope};connections.set(scope.id,c);
    try{
      const e=await nativeMessage({action:'endpoint'});if(!e.ok)throw Error(e.error);
      if (connections.get(scope.id) !== c) return;
      const ws=new WebSocket(`ws://127.0.0.1:${e.port}/ws/browser?token=${e.token}`);c.socket=ws;
      const timer=setTimeout(()=>{if(ws.readyState===0)ws.close();},8000);
      ws.onopen=async()=>{clearTimeout(timer);c.connecting=false;lastError='';send(ws,{type:'hello',browserId:browserId(c.scope),name:displayName(c.scope),capabilities,state:await state(c.scope),
        preheat:true,...await EmaoExtensionTools.warmupPreferences(browser.storage.local)});badge();};
      ws.onmessage=async event=>{
        let m;try{m=JSON.parse(event.data);}catch{return;}
        if(m.type==='cancel'){c.pending.get(m.id)?.abort();return;}
        if(m.type!=='request')return;
        const controller=new AbortController();c.pending.set(m.id,controller);
        try{
          const a={...m.args};let result;
          if(a.action==='setPaused')result=await setPaused(a.paused,controller);
          else if(a.action==='status')result=await state(c.scope);
          else{
            if(paused&&(!taskActions.has(a.action)||['task_end','task_cleanup'].includes(a.action)))throw Error('网页操作已被用户暂停，请等待用户恢复。');
            if(a.action==='tabs')a.action='list_pages';if(a.action==='eval'){a.action='evaluate';a.world='main';}
            if(!['inspect_target','handle_dialog'].includes(a.action)&&!capabilities.includes(a.action))throw Error(`UNSUPPORTED_ACTION：${runtime ? 'Camoufox' : 'Firefox'} 不支持 ${a.action}，请先 status 查看 capabilities。`);
            result=await tools.execute(a,controller.signal,c.scope);
          }
          send(ws,{type:'result',id:m.id,ok:true,result});
        }catch(e){send(ws,{type:'result',id:m.id,ok:false,error:e.message});}
        finally{c.pending.delete(m.id);checkpoint().catch(()=>{});}
      };
      ws.onclose=()=>{clearTimeout(timer);c.connecting=false;for(const p of c.pending.values())p.abort();if(connections.get(scope.id)===c)connections.delete(scope.id);badge();};
      ws.onerror=()=>{lastError=tr('浏览器服务连接中断');};
    }catch(error){lastError=error.message;c.connecting=false;if(connections.get(scope.id)===c)connections.delete(scope.id);badge();}
  }
  async function publish(){
    await initialize();
    for(const scope of identities){connect(scope);const c=connections.get(scope.id);if(c?.socket?.readyState===WebSocket.OPEN)send(c.socket,{type:'state',state:await state(scope)});}
    await badge();
  }
  async function checkpoint(){
    if(!runtime)return;
    const tabs=(await browser.tabs.query({})).filter(t=>!t.url?.startsWith(browser.runtime.getURL(''))).map(t=>({identity:identities.find(i=>i.cookieStoreId===t.cookieStoreId)?.id,url:t.url}));
    await runtimeCall('/checkpoint',{tabs});
  }
  function refresh() {
    refreshing = refreshing.catch(() => {}).then(async () => {
      await initialize();
      identities = runtime ? (await runtimeCall('/bootstrap')).identities : await firefoxIdentities();
      for (const [id, connection] of connections) {
        if (!identities.some(identity => identity.id === id)) {
          connection.socket?.close();
          connections.delete(id);
        }
      }
      await publish();
    });
    void refreshing.catch(() => {});
  }
  browser.storage.onChanged.addListener(async (changes,area)=>{
    if(area!=='local'||!(changes.emaoDefaultAgent||changes.emaoDisabledAgents||changes.emaoAgentRevision))return;
    const prefs=await EmaoExtensionTools.warmupPreferences(browser.storage.local);
    for(const c of connected())send(c.socket,{type:'preheat',...prefs});
  });
  browser.runtime.onMessage.addListener((m,sender)=>{
    if(m?.type==='emao_frame_id'&&sender.id===browser.runtime.id&&sender.tab)return Promise.resolve({frameId:sender.frameId});
    // The sidebar asks which browser identity it runs in. Only extension pages may ask.
    if(m?.type==='emao_sidebar_identity'){
      if(sender.id!==browser.runtime.id||!sender.url?.startsWith(browser.runtime.getURL('')))return;
      return initialize().then(async()=>{
        const tab=Number.isInteger(m.tabId)?await browser.tabs.get(m.tabId).catch(()=>null):null;
        const scope=tab&&identities.find(identity=>identity.cookieStoreId===tab.cookieStoreId);
        if(!scope)return {error:tr('TAB_NOT_FOUND：无法确认侧栏所在的标签页属于哪个身份。')};
        return {browserId:browserId(scope)};
      });
    }
    if(m?.type?.startsWith('emao_overlay_'))return tools?.overlay.handleMessage(m,sender,setPaused);
    if(m?.type==='status')return (async()=>{
      const initializationError = await initialize().then(() => '', error => error.message);
      const live = connected(), scope = live.find(c => c.scope.id === 'default')?.scope ?? live[0]?.scope ?? identities[0];
      return { ...metadata, connected:live.length > 0, identitiesCount:live.length, browserId:scope && browserId(scope),
        paused, lastError:initializationError || lastError, settings:await settingsStore.read(), features:tools?.features, capabilities };
    })();
    if(m?.type==='setPaused')return initialize().then(()=>setPaused(m.paused));
    if(m?.type==='reconnect')return reconnect();
    return settingsStore.handleMessage(m, sender);
  });
  let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>publish().catch(()=>{}),80);};
  for(const event of[browser.tabs.onActivated,browser.tabs.onUpdated,browser.tabs.onCreated,browser.tabs.onRemoved,browser.tabs.onAttached,browser.tabs.onDetached,browser.windows.onFocusChanged,browser.webNavigation.onCommitted])event.addListener(schedule);
  browser.storage.onChanged.addListener((changes,area)=>{if(settingsChanged(changes,area))schedule();});
  for(const event of[browser.contextualIdentities.onCreated,browser.contextualIdentities.onUpdated,browser.contextualIdentities.onRemoved])event.addListener(refresh);
  browser.downloads.onChanged.addListener(async d=>{if(d.state?.current==='complete'){const[item]=await browser.downloads.search({id:d.id});const scope=identities.find(i=>i.cookieStoreId===item?.cookieStoreId);if(scope){downloads.push({identity:scope.id,path:item.filename});if(downloads.length>100)downloads.shift();schedule();}}});
  let cookieTimer;browser.cookies.onChanged.addListener(()=>{clearTimeout(cookieTimer);cookieTimer=setTimeout(()=>checkpoint().catch(()=>{}),500);});
  void watchLanguage(browser, () => { createMenus(); void badge(); });
  if(browser.browserAction?.onClicked)browser.browserAction.onClicked.addListener(openAgentSidebar);
  if(browser.menus)browser.menus.onClicked.addListener(info=>{
    if(info.menuItemId===menuIds.settings)void openOptions();
    else if(info.menuItemId===menuIds.pause)void togglePaused();
    else if(info.menuItemId===menuIds.reconnect)void reconnectFromMenu();
  });
  setInterval(()=>{
    for (const c of connections.values()) send(c.socket,{type:'ping'});
    if (runtime) void publish().catch(()=>{});
    else refresh();
  },3000);
  setInterval(()=>checkpoint().catch(()=>{}),10000);
  publish().catch(()=>badge());
})();
