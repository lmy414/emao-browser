// Native Firefox containers are the source of identity membership and names.
// This adapter attaches stable Camoufox fingerprints and Emao Browser identity IDs.
const done = arguments[arguments.length - 1];
const saved = arguments[0], rootIdentity = arguments[1], options = arguments[2];
(async () => {
  const {TargetRegistry} = ChromeUtils.importESModule('chrome://juggler/content/TargetRegistry.js');
  const {ContextualIdentityService:C} = ChromeUtils.importESModule('moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs');
  const registry = TargetRegistry.instance();
  if (!registry?._userContextIdToBrowserContext) throw Error('Unsupported Camoufox container API');
  function save(path, value) {
    const file = Components.classes['@mozilla.org/file/local;1'].createInstance(Ci.nsIFile);file.initWithPath(path);
    const stream = Components.classes['@mozilla.org/network/safe-file-output-stream;1'].createInstance(Ci.nsIFileOutputStream);
    stream.init(file,0x02|0x08|0x20,0o600,0);
    const text = unescape(encodeURIComponent(JSON.stringify(value)));
    stream.write(text,text.length);stream.QueryInterface(Ci.nsISafeOutputStream).finish();
  }
  const restoreSession = (context,cookies) => context.setCookies(cookies.map(({expires,...cookie})=>cookie));
  const records = new Map(saved.map(r=>[r.userContextId,r]));
  const pool = options.presets.slice();
  let internal = false;
  function attach(native) {
    let record = records.get(native.userContextId);
    if (!record) {
      const preset = pool.shift();
      if (!preset) throw Error('没有可用的独立指纹预设，无法为新身份连接 Emao Browser');
      record = {...preset,id:'id-'+Services.uuid.generateUUID().toString().replace(/[{}-]/g,'').slice(0,20),userContextId:native.userContextId};
      records.set(native.userContextId,record);
    }
    Object.assign(record,{name:C.getUserContextLabel(native.userContextId),color:native.color,icon:native.icon,
      cookieStoreId:'firefox-container-'+native.userContextId,deleted:false});
    let context = registry.browserContextForUserContextId(native.userContextId);
    if (!context) {
      internal = true;
      try {
        context = registry.createBrowserContext(false);
        const temporary = context.userContextId;
        C._identities.find(x=>x.userContextId===temporary).public=true;
        C.remove(temporary);registry._userContextIdToBrowserContext.delete(temporary);
        context.userContextId=native.userContextId;
        registry._userContextIdToBrowserContext.set(native.userContextId,context);
      } finally { internal=false; }
      // setInitScripts publishes sharedData synchronously, before its first await.
      // Thus native UI can immediately open a tab without a fingerprint race.
      context.setInitScripts([{script:record.initScript}]).catch(e=>Services.console.logStringMessage(e.message));
      const cookies=options.cookies?.[native.userContextId]||record.sessionCookies;
      if(cookies?.length)restoreSession(context,cookies);
    }
    return record;
  }
  for(const r of records.values())r.deleted=true;
  for(const native of C.getPublicIdentities())attach(native);
  if(options.cookies?.['0']?.length)restoreSession(registry.defaultContext(),options.cookies['0']);
  const persist=()=>save(options.recordsPath,[...records.values()]);
  const manager={records,error:null,snapshot:()=>({records:[...records.values()],error:manager.error})};
  registry.__emaoNativeIdentities=manager;
  for(const topic of ['contextual-identity-created','contextual-identity-updated','contextual-identity-deleted']) {
    Services.obs.addObserver((subject,event)=>{
      if(internal)return;
      const native=subject.wrappedJSObject;
      if(native.name?.startsWith('JUGGLER '))return;
      try {
        if(event==='contextual-identity-deleted'){
          const record=records.get(native.userContextId);if(record)record.deleted=true;
        }else attach(native);
        persist();manager.error=null;
      } catch(error) {manager.error=error.message;Services.console.logStringMessage('Emao Browser identity: '+error.message);}
    },topic);
  }
  persist();await C.save();
  Services.obs.addObserver(()=>{
    try {
      const cookies={'0':registry.defaultContext().getCookies().filter(c=>c.expires===-1)};
      for(const record of records.values())if(!record.deleted){
        const context=registry.browserContextForUserContextId(record.userContextId);
        if(context)cookies[record.userContextId]=context.getCookies().filter(c=>c.expires===-1);
      }
      save(options.path,cookies);persist();
    }catch(error){Services.console.logStringMessage('Emao Browser checkpoint: '+error.message);}
  },'quit-application-granted');
  done({ok:true,records:[...records.values()]});
})().catch(e=>done({ok:false,error:e.message}));
