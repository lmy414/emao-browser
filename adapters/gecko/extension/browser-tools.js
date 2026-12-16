globalThis.createEmaoBrowserTools = ({ nativeInput, nativeMessage, nativeAction, settingsStore }) => {
  const epoch=crypto.randomUUID().slice(0,8),revisions=new Map();
  const {createTabGroups,groupedActions,createOverlayController,createTaskTabs,taskActions}=EmaoExtensionTools;
  const groups=createTabGroups(browser),overlay=createOverlayController(browser,EMAO_GECKO_TARGET);
  const taskTabs=createTaskTabs(browser,{close:tabId=>groups.close(tabId)});
  EmaoExtensionTools.installWorkspaceTabs(browser,groups,taskTabs);
  const features={tabGroups:groups.supported,overlay:true,nativeInput,taskTabs:true};
  const own=browser.runtime.getURL('');const pageId=id=>epoch+'-t'+id;let focusWindow=null;
  const identityOf=scope=>scope?.cookieStoreId??'';
  async function state(scope){
    await taskTabs.ready();
    const windows=await browser.windows.getAll();focusWindow=windows.find(w=>w.focused)?.id??focusWindow??windows[0]?.id;
    const tabs=(await browser.tabs.query({})).filter(t=>!t.url?.startsWith(own)&&(!scope||t.cookieStoreId===scope.cookieStoreId));
    const active=tabs.find(t=>t.active&&t.windowId===focusWindow);
    return {type:'browser_state',online:true,identity:scope?.id,settings:await settingsStore.read(),features,pages:tabs.map(t=>{const task=taskTabs.describe(t);return {id:pageId(t.id),tabId:t.id,windowId:t.windowId,title:t.title||'空白页',url:t.url||'',revision:revisions.get(t.id)||0,...(task&&{task})};}),activePageId:active?pageId(active.id):null};
  }
  async function target(a,scope){
    const s=await state(scope);if(!a.pageId)throw Error('EXPLICIT_TARGET_REQUIRED：请先 list_pages 并指定 pageId。');const p=s.pages.find(p=>p.id===a.pageId);
    if(!p)throw Error('IDENTITY_MISMATCH：目标页面已关闭或不属于当前身份，请重新 list_pages。');
    if(a.revision!==undefined&&a.revision!==p.revision)throw Error('STALE_TARGET：页面已跳转，请重新 snapshot。');return p;
  }
  const abort=signal=>{if(signal?.aborted)throw Error('操作已取消。');};
  async function evaluateUntilAborted(signal, execute) {
    abort(signal);
    if (!signal) return execute();
    let cancel;
    const cancelled = new Promise((_, reject) => {
      cancel = () => reject(Error('操作已取消。'));
      signal.addEventListener('abort', cancel, { once: true });
    });
    try { return await Promise.race([cancelled, execute()]); }
    finally { signal.removeEventListener('abort', cancel); }
  }
  async function ready(tabId,signal,waitForDocument=false){
    const deadline=Date.now()+25000;
    while(Date.now()<deadline){
      abort(signal);
      const tab=await browser.tabs.get(tabId);
      if(tab.status==='complete'){
        if(!waitForDocument)return tab;
        const frame=await browser.webNavigation.getFrame({tabId,frameId:0}).catch(()=>null);
        if(frame?.url&&frame.url!=='about:blank')return {...tab,url:frame.url};
      }
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error('页面仍在加载，请稍后重新读取。');
  }
  async function navigate(tabId,url,signal){
    // tabs.update can return while the old document still says "complete".
    // Wait for this navigation's event before accepting another page operation.
    await new Promise((resolve,reject)=>{
      const events=[browser.webNavigation.onCommitted,browser.webNavigation.onReferenceFragmentUpdated];
      const finish=error=>{clearTimeout(timer);for(const event of events)event.removeListener(done);signal?.removeEventListener('abort',cancel);error?reject(error):resolve();};
      const done=d=>{if(d.tabId===tabId&&d.frameId===0)finish();};
      const cancel=()=>finish(Error('操作已取消。'));
      const timer=setTimeout(()=>finish(Error('页面跳转超时，请重新读取目标页面。')),25000);
      for(const event of events)event.addListener(done);signal?.addEventListener('abort',cancel,{once:true});
      if(signal?.aborted){cancel();return;}
      (url===undefined?browser.tabs.reload(tabId):browser.tabs.update(tabId,{url})).catch(finish);
    });
    await ready(tabId,signal);
  }
  async function frameId(p,a){
    const parent=Number.isInteger(a.frameId)?a.frameId:0;if(!a.frameRef&&!a.frame)return parent;
    const proof=await runPage(p,{action:'frame_prepare',frameId:parent,ref:a.frameRef,selector:a.frame});
    try{
      const matches=await browser.tabs.executeScript(p.tabId,{allFrames:true,matchAboutBlank:true,code:`(async()=>{if(document.documentElement?.getAttribute(${JSON.stringify(proof.attribute)})!==${JSON.stringify(proof.token)})return null;return (await browser.runtime.sendMessage({type:'emao_frame_id'})).frameId;})()`});
      const ids=matches.filter(Number.isInteger);if(ids.length!==1)throw Error('FRAME_NOT_FOUND：框架已变化，请重新 snapshot 获取 frameRef。');return ids[0];
    }finally{await runPage(p,{action:'frame_release',frameId:parent,operationId:proof.token}).catch(()=>{});}
  }
  async function runPage(p,a,signal){
    const frame=await frameId(p,a);abort(signal);
    try{
      await browser.tabs.executeScript(p.tabId,{file:'vendor/accessibility.js',frameId:frame,matchAboutBlank:true});
      await browser.tabs.executeScript(p.tabId,{file:'page-tools.js',frameId:frame,matchAboutBlank:true});abort(signal);
      const results=await browser.tabs.executeScript(p.tabId,{code:`globalThis.__EMAO_PAGE_TOOLS__.run(${JSON.stringify({...a,domInput:!nativeInput})})`,frameId:frame,matchAboutBlank:true});return results[0];
    }catch(error){throw Error('页面操作失败：'+error.message);}
  }
  async function observe(p,a,signal,scope){
    const frame=await frameId(p,a),result=await runPage(p,{action:'snapshot',frameId:frame,limit:80,maxText:a.maxText??(a.compact===false?6000:1600),compact:a.compact??true},signal);
    const frames=await browser.webNavigation.getAllFrames({tabId:p.tabId});
    return {...result,identity:scope?.id,pageId:p.id,frameId:frame,revision:revisions.get(p.tabId)||0,frames:frames.filter(f=>f.frameId!==0).map(f=>({frameId:f.frameId,url:f.url}))};
  }
  async function feedback(p,a,result,signal,scope){
    // The action has already happened. Observation failure must never invite a blind repeat.
    try{await new Promise(r=>setTimeout(r,60));return {...result,observation:await observe(p,a,signal,scope)};}
    catch(error){return {...result,observation:null,observationError:error.message,next:'动作已派发，但后续页面读取失败。请重新 list_pages/snapshot 确认结果，不要直接重复此动作。'};}
  }
  async function native(p,a,signal,scope){
    await target(a,scope);
    const frame=await frameId(p,a),prepared=await runPage(p,{...a,action:'native_prepare',nativeAction:a.action,approachNative:true,frameId:frame,frameRef:undefined,frame:undefined},signal);
    if(!prepared.needsNative)return null;
    const operationId=prepared.proof.operationId;
    const release=()=>runPage(p,{action:'native_release',frameId:frame,operationId}).catch(()=>{});
    // Removing the nonce also invalidates an operation still waiting on the
    // controller lock. An already dispatched native input cannot be rolled back.
    signal?.addEventListener('abort',release,{once:true});
    try{
      abort(signal);
      const result=await nativeAction({action:a.action,identity:scope?.id,tabId:p.tabId,frameId:frame,proof:prepared.proof,script:a.script,key:a.key,text:a.text,timeout:a.timeout,filesData:a.filesData},signal);
      abort(signal);
      if(a.action==='evaluate')return {pageId:p.id,frameId:frame,revision:revisions.get(p.tabId)||0,world:'main',result:result.result};
      let receipt;
      try{receipt=await runPage(p,{action:'native_finish',frameId:frame,operationId,text:a.text},signal);}
      catch(error){receipt={ok:true,action:a.action,inputSource:'firefox-webdriver',outcome:'dispatched',receiptError:error.message,businessOutcome:'unverified'};}
      return feedback(p,{...a,frameId:frame,frame:undefined,frameRef:undefined},{...receipt,inputSource:result.inputSource,pageId:p.id,frameId:frame,revision:revisions.get(p.tabId)||0},signal,scope);
    }finally{signal?.removeEventListener('abort',release);await release();}
  }
  async function evaluateMain(p, a, signal) {
    const frame = await frameId(p, a);
    abort(signal);
    if (!browser.scripting?.executeScript) throw Error('MAIN_EVALUATION_UNAVAILABLE：主世界脚本需要 Firefox 128 或更新版本。');
    try {
      const [injection] = await evaluateUntilAborted(signal, () => browser.scripting.executeScript({
        target: { tabId: p.tabId, frameIds: [frame] }, world: 'MAIN', args: [a.script],
        func: async script => {
          const value = globalThis.eval(`(${script}\n)`);
          return typeof value === 'function' ? await value() : await value;
        },
      }));
      if (!injection) throw Error('目标框架未返回脚本结果。');
      if ('error' in injection) throw injection.error;
      abort(signal);
      return { pageId: p.id, frameId: frame, revision: revisions.get(p.tabId) || 0, world: 'main', result: injection.result };
    } catch (error) {
      abort(signal);
      const message = error?.message ?? String(error);
      if (/content security policy|unsafe-eval|blocked by CSP/i.test(message)) {
        throw Error('MAIN_EVALUATION_CSP_BLOCKED：页面的严格 script-src CSP 限制了主世界的动态求值。请改用页面操作，或在无需页面全局变量时显式使用 world:"isolated"。');
      }
      throw Error(`MAIN_EVALUATION_FAILED：${message} 请核对页面状态，避免重复运行可能有副作用的脚本。`);
    }
  }
  async function taskAction(a,scope){
    const identity=identityOf(scope),pages=(await state(scope)).pages;
    const resolve=ids=>(Array.isArray(ids)?ids:[]).map(id=>pages.find(page=>page.id===id)?.tabId);
    if(a.action==='task_touch')return taskTabs.touch(a,{identity});
    if(a.action==='task_pause')return taskTabs.pause(a,{identity,paused:a.paused===true});
    if(a.action==='task_cleanup')return taskTabs.cleanup(a,{identity,idleOnly:a.idleOnly===true});
    if(a.action==='task_keep'){
      const [tabId]=resolve([a.pageId]);
      if(!Number.isInteger(tabId))throw Error('STALE_TARGET：页面不存在或浏览器已重启，请重新 list_pages。');
      return taskTabs.keep(a,{identity,tabId,pageId:a.pageId});
    }
    const requested=resolve(a.keepPageIds),keepTabIds=requested.filter(Number.isInteger);
    if(requested.length!==keepTabIds.length)throw Error('STALE_TARGET：保留列表已失效，请重新 list_pages 后再结束任务。');
    return {...await taskTabs.end(a,{identity,keepTabIds}),unresolved:requested.length-keepTabIds.length};
  }
  async function reusePage(plan,a,settings,autoGroup,signal,scope){
    const tabId=plan.tabId,identity=identityOf(scope);
    abort(signal);
    taskTabs.guard(a,{identity,tabId});
    if(autoGroup)await taskTabs.grouping(tabId,()=>groups.join(tabId,a,settings));
    // Reuse never moves the user's focus unless the call explicitly asks for it.
    if(a.front===true)await browser.tabs.update(tabId,{active:true});
    let navigated=false,navigationError;
    if(a.url){try{await navigate(tabId,a.url,signal);navigated=true;}catch(e){if(signal?.aborted)throw e;navigationError=e.message;}}
    const tab=await browser.tabs.get(tabId).catch(()=>null);
    if(!tab)throw Error('STALE_TARGET：任务工作页已关闭，请重新 list_pages。');
    return {pageId:pageId(tabId),identity:scope?.id,url:tab.url||a.url||'',revision:revisions.get(tabId)||0,reused:true,navigated,loaded:tab.status==='complete',
      ...(navigationError&&{navigationError,next:'导航未完成，请重新 snapshot 确认页面状态，不要直接重复操作。'})};
  }
  async function execute(a,signal,scope){
    abort(signal);
    if(taskActions.has(a.action))return taskAction(a,scope);
    if(a.action==='list_pages')return state(scope);
    if(a.action==='open_browser'){const w=await browser.windows.getLastFocused();await browser.windows.update(w.id,{focused:true});return state(scope);}
    const identity=identityOf(scope),managed=Boolean(a.sessionId);
    const settings=await settingsStore.read(),autoGroup=a.autoGroup??settings.autoGroup;
    if(managed)await taskTabs.touch(a,{identity});
    if(a.action==='open'||a.action==='new_page'){
      const plan=await taskTabs.plan(a,{identity});
      if(plan.mode==='blocked')throw Error(plan.reason);
      if(plan.mode==='reuse')return reusePage(plan,a,settings,autoGroup,signal,scope);
      a.action=plan.mode==='navigate'?'navigate':plan.mode==='legacy'&&a.action==='open'&&a.newTab===false?'navigate':'new_page';
    }
    if(a.action==='new_page'){
      const url=a.url||'about:blank';
      try{
        const tab=await browser.tabs.create({url,active:a.front??settings.defaultNewTabFront,...(scope&&(nativeInput||scope.id!=='default')?{cookieStoreId:scope.cookieStoreId}:{})});
        if(managed)await taskTabs.claim(tab.id,a,{identity});
        if(autoGroup)await taskTabs.grouping(tab.id,()=>groups.join(tab.id,a,settings));
        // New tabs can briefly report "complete" for the initial blank document.
        const loaded=await ready(tab.id,signal,/^https?:/i.test(url));
        return managed?{pageId:pageId(tab.id),identity:scope?.id,url:loaded.url||url,revision:revisions.get(tab.id)||0,reused:false,loaded:true}:{pageId:pageId(tab.id),url:loaded.url||url};
      }
      catch(e){throw Error(e.message.includes('Camoufox')?'当前 Camoufox 配置禁止扩展创建标签页。已有页面仍可使用；请从原来的浏览器快捷方式重开一次，以启用已安装的扩展配置。':e.message);}
    }
    const p=await target(a,scope);abort(signal);const actual=await browser.tabs.get(p.tabId);if(scope&&actual.cookieStoreId!==scope.cookieStoreId)throw Error('IDENTITY_MISMATCH');
    taskTabs.guard(a,{identity,tabId:p.tabId});
    if(a.action==='close_page'){await groups.close(p.tabId);return {pageId:p.id,ok:true,closed:true,revision:revisions.get(p.tabId)||0};}
    if(autoGroup&&groupedActions.has(a.action))await taskTabs.grouping(p.tabId,()=>groups.join(p.tabId,a,settings));
    abort(signal);
    const result=await overlay.run(p.tabId,a,settings,args=>taskTabs.duringAction(p.tabId,a,()=>executePage(p,args,signal,scope)),signal);
    if(['snapshot','find'].includes(a.action))await taskTabs.observed(p.tabId);
    return result;
  }
  async function executePage(p,a,signal,scope){
    abort(signal);
    if(a.action==='focus'){await browser.tabs.update(p.tabId,{active:true});await browser.windows.update(p.windowId,{focused:true});}
    else if(a.action==='navigate')await navigate(p.tabId,a.url,signal);
    else if(a.action==='reload')await navigate(p.tabId,undefined,signal);
    else if(a.action==='screenshot'){
      const options={format:'png'};if(a.fullPage){const d=await runPage(p,{action:'dimensions'});options.rect={x:0,y:0,...d};options.scale=1;}
      const data=await browser.tabs.captureTab(p.tabId,options);return {pageId:p.id,image:data.split(',')[1],mimeType:'image/png'};
    }else if(['clipboard_read','clipboard_write'].includes(a.action)){
      const body = { action: a.action, text: a.text };
      const result = nativeInput ? await nativeAction({ ...body, identity: scope?.id, tabId: p.tabId }, signal) : await nativeMessage(body);
      if (result.ok === false) throw Error(result.error || '系统剪贴板操作失败。');
      abort(signal);
      return { ...result, pageId: p.id, clipboardScope: 'system' };
    }else if(a.action==='inspect_target'){
      const frame=await frameId(p,a);
      return {...await runPage(p,{...a,frameId:frame,frameRef:undefined,frame:undefined},signal),frameId:frame};
    }else if(!nativeInput&&a.action==='evaluate'&&a.world==='main'){
      return evaluateMain(p,a,signal);
    }else if(nativeInput&&(['press','type','insert_text','clear','fill','upload'].includes(a.action)||a.action==='evaluate'&&a.world==='main')){
      const result=await native(p,a,signal,scope);if(result)return result;
      return feedback(p,a,{...await runPage(p,a,signal),pageId:p.id,frameId:await frameId(p,a),revision:revisions.get(p.tabId)||0},signal,scope);
    }else if(a.action==='evaluate'){
      if(a.world&&a.world!=='isolated')throw Error('INVALID_WORLD：world 仅支持 isolated 或 main。');
      const frame=await frameId(p,a);abort(signal);
      // Firefox content-script fetch does not resolve relative URLs against the
      // document. Keep script-local fetch aligned with the selected page.
      try{const [result]=await evaluateUntilAborted(signal,()=>browser.tabs.executeScript(p.tabId,{frameId:frame,matchAboutBlank:true,code:`(async()=>{const fetch=(input,init)=>globalThis.fetch(typeof input==='string'?new URL(input,location.href).href:input,init);const value=(${a.script});return typeof value==='function'?await value():await value;})()`}));return {pageId:p.id,frameId:frame,world:'isolated',realmHint:'此环境看不到页面 JS 全局变量和 React 私有属性；需要这些状态时显式使用 world:"main"。不要自动重放可能有副作用的脚本。',result};}
      catch(error){abort(signal);throw Error('ISOLATED_EVALUATION_FAILED：'+error.message+' 当前 world:isolated 看不到页面全局变量和 React 属性；需要这些信息时使用 world:"main"。请先核对是否已有副作用，不要自动重放脚本。');}
    }else if(a.action==='handle_dialog')throw Error('Firefox 扩展不能操作浏览器原生确认弹窗。请在浏览器中处理弹窗后继续。');
    else if(a.action==='wait'){
      const end=Date.now()+Math.min(a.timeout??1000,30000);
      const hasTarget=a.selector||a.ref||a.role;
      while(Date.now()<end){abort(signal);if(hasTarget&&await runPage(p,{...a,action:'exists'},signal))return {pageId:p.id,ok:true,outcome:'element_visible',observation:await observe(p,a,signal,scope)};await new Promise(r=>setTimeout(r,150));}
      if(hasTarget)throw Error('WAIT_TIMEOUT：等待元素可见超时，请 snapshot 检查页面状态。');
    }else{
      const result=await runPage(p,a,signal);
      if(['snapshot','find'].includes(a.action)){const frames=await browser.webNavigation.getAllFrames({tabId:p.tabId});return {...result,identity:scope?.id,pageId:p.id,frameId:await frameId(p,a),revision:revisions.get(p.tabId)||0,frames:frames.filter(f=>f.frameId!==0).map(f=>({frameId:f.frameId,url:f.url}))};}
      const receipt={...result,action:a.action,outcome:result.outcome||'dispatched',businessOutcome:'unverified',pageId:p.id,frameId:await frameId(p,a),revision:revisions.get(p.tabId)||0};
      return feedback(p,a,receipt,signal,scope);
    }
    const result={pageId:p.id,ok:true,revision:revisions.get(p.tabId)||0};
    return ['navigate','reload','wait'].includes(a.action)?feedback(p,{frameId:0},result,signal,scope):result;
  }
  browser.webNavigation.onCommitted.addListener(d=>{if(d.frameId===0)revisions.set(d.tabId,(revisions.get(d.tabId)||0)+1);});
  for(const event of [browser.webNavigation.onHistoryStateUpdated,browser.webNavigation.onReferenceFragmentUpdated])event.addListener(d=>{if(d.frameId===0)revisions.set(d.tabId,(revisions.get(d.tabId)||0)+1);});
  browser.tabs.onRemoved.addListener(id=>revisions.delete(id));
  return {state,execute,overlay,features};
};
