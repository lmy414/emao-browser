import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { ROOT } from '../lib/paths.mjs';
import { requestAt } from '../lib/client.mjs';
import { createBroker } from '../lib/broker.mjs';
import { verifyMcpPage } from './mcp-client.mjs';
import { defaultSettings } from '../adapters/shared/settings.js';
import { verifySidebar, verifyTaskTabs } from './browser-agent.mjs';

const runDir=await fs.mkdtemp(path.join(os.tmpdir(),'emao-chromium-')),stateDir=path.join(runDir,'bridge');
const report={startedAt:new Date().toISOString(),checks:[]};
const check=(name,condition)=>{assert.ok(condition,name);report.checks.push({name,pass:true});console.log('PASS '+name);};
const until=async(fn,ms=30000)=>{const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,100));}throw Error('等待超时');};
const html=`<!doctype html><meta charset="utf-8"><title>Emao Browser local fixture</title><h1>浏览器扩展测试</h1><label>标题<input id="title"></label><label>密码<input id="secret" type="password" value="PRIVATE_SECRET"></label><button id="save" onclick="document.querySelector('#result').textContent=document.querySelector('#title').value">保存草稿</button><output id="result"></output><span id="generate-label">立即生成</span><button id="generate" aria-labelledby="generate-label" onclick="this.dataset.clicked='yes'">开始</button><label>选择<select id="select"><option value="a">第一项</option><option value="b">第二项</option></select></label><label><input type="checkbox" id="check">同意</label><div id="rich" contenteditable="true" aria-label="正文" style="border:1px solid;padding:12px">初稿</div><input type="file" id="upload" aria-label="附件"><div id="drop" role="button" aria-label="拖放附件" style="padding:20px" ondragover="event.preventDefault()" ondrop="event.preventDefault();this.textContent=event.dataTransfer.files[0].name">拖放附件</div><iframe src="/frame" title="嵌套表单"></iframe><iframe srcdoc='<label>空白框架<input id="inside"></label>' title="srcdoc"></iframe><a download="fixture.txt" href="/download" id="download">下载文件</a><div style="height:1800px;background:linear-gradient(white,#eef)"></div><script>window.pageOnly=42</script>`;
const server=http.createServer((req,res)=>{if(req.url==='/download'){res.writeHead(200,{'Content-Type':'text/plain','Content-Disposition':'attachment; filename="fixture.txt"'});res.end('download fixture');return;}res.writeHead(200,{'Content-Type':'text/html;charset=utf-8',...(req.url?.startsWith('/overlay')?{'Content-Security-Policy':"require-trusted-types-for 'script'; trusted-types 'none'; style-src 'none'"}:{})});res.end(req.url?.startsWith('/frame')?'<label>框架输入<input id="inside"></label>':html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/fixture`;
let context,endpoint;
try{
  endpoint=await createBroker({stateDir});
  const chromeCandidates = [
    process.env.EMAO_BROWSER_CHROME,
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].filter(Boolean);
  let executablePath;
  for (const candidate of chromeCandidates) {
    if (await fs.access(candidate).then(() => true, () => false)) { executablePath = candidate; break; }
  }
  if (!executablePath) throw Error('未找到 Chrome 或 Edge 可执行文件。请设置 EMAO_BROWSER_CHROME。');
 const extension=path.join(ROOT,'adapters/chromium/extension');
  context=await chromium.launchPersistentContext(path.join(runDir,'profile'),{executablePath,env:{...process.env,EMAO_BROWSER_STATE_DIR:stateDir},headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--no-first-run','--no-default-browser-check'],viewport:{width:1280,height:900},acceptDownloads:true,reducedMotion:'reduce'});
 const browserSession=await context.browser().newBrowserCDPSession();
  await browserSession.send('Extensions.loadUnpacked',{path:extension});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:20000});
  await worker.evaluate(endpoint=>chrome.storage.local.set({endpoint}),{port:endpoint.port,token:endpoint.token});
 const browserId=await until(async()=>worker.evaluate(()=>chrome.storage.local.get('browserId')).then(async s=>{const list=await requestAt(endpoint,{action:'browsers'});return list.browsers.some(b=>b.id===s.browserId)?s.browserId:null;}));
  const call=a=>requestAt(endpoint,{browserId,...a});
  const status=await call({action:'status'});
  check('real_extension_connects_to_isolated_broker',status.online);
   check('chromium_tab_groups_and_overlay_defaults',status.features.tabGroups&&status.settings.autoGroup&&status.settings.overlay&&Array.isArray(status.capabilities));
   assert.deepEqual(status.settings,defaultSettings('chromium'));
  const tabId=pageId=>Number(pageId.split(':t').at(-1));
  const tab=pageId=>worker.evaluate(id=>chrome.tabs.get(id),tabId(pageId));
 const page=await context.newPage();await page.goto(url);
 const list=await call({action:'list_pages'}),p=list.pages.find(p=>p.url===url);assert.ok(p);
 const act=a=>call({pageId:p.id,...a});
  let snap=await act({action:'snapshot',compact:true});
  check('read_only_leaves_tab_ungrouped',(await tab(p.id)).groupId===-1);
 check('snapshot_redacts_password',!JSON.stringify(snap).includes('PRIVATE_SECRET'));
 const title=snap.controls.find(c=>c.name==='标题');assert.ok(title);
  await act({action:'fill',ref:title.ref,revision:snap.revision,text:'独立扩展填写'});
  check('write_groups_existing_tab',(await tab(p.id)).groupId>=0);
  await act({action:'click',selector:'#save'});check('real_cdp_click_has_visible_result',await page.locator('#result').textContent()==='独立扩展填写');
  const spendClick={action:'click',selector:'#generate',revision:snap.revision};
  const confirmation=await act(spendClick);
  check('spend_inspects_accessible_name_without_clicking',confirmation.targetName==='立即生成'&&await page.locator('#generate').getAttribute('data-clicked')===null);
  await act({...spendClick,confirmId:confirmation.confirmId});
  check('approved_spend_click_dispatches',await page.locator('#generate').getAttribute('data-clicked')==='yes');
 await act({action:'fill',selector:'#rich',text:'中文富文本替换'});
 const inserted=await act({action:'insert_text',selector:'#rich',text:'，整段追加'});
 check('native_richtext_receipt_matches',inserted.writeVerification?.matched&&await page.locator('#rich').textContent()==='中文富文本替换，整段追加');
 await act({action:'clear',selector:'#rich'});check('clear_uses_native_input',await page.locator('#rich').textContent()==='');
 await act({action:'fill',selector:'#rich',text:'临时内容'});const empty=await act({action:'fill',selector:'#rich',text:''});check('empty_fill_removes_richtext',empty.writeVerification?.matched&&await page.locator('#rich').textContent()==='');
 await act({action:'select',selector:'#select',text:'第二项'});await act({action:'check',selector:'#check',checked:true});check('select_and_check',await page.locator('#select').inputValue()==='b'&&await page.locator('#check').isChecked());
 const found=await act({action:'find',query:'标题',compact:true});check('find_returns_actionable_refs',found.controls.some(c=>c.ref===title.ref));
 const frame=snap.frames.find(f=>f.url.endsWith('/frame'));assert.ok(frame);
 await act({action:'fill',frameId:frame.frameId,selector:'#inside',text:'框架内填写'});check('exact_frame_input',await page.frameLocator('iframe[src="/frame"]').locator('#inside').inputValue()==='框架内填写');
 const frameRef=snap.controls.find(c=>c.role==='iframe'&&c.name==='srcdoc');assert.ok(frameRef);
 await act({action:'fill',frameRef:frameRef.ref,selector:'#inside',text:'srcdoc 精确路由'});check('srcdoc_frame_ref',await page.frameLocator('iframe[srcdoc]').locator('#inside').inputValue()==='srcdoc 精确路由');
 check('isolated_world_has_no_page_global',(await act({action:'evaluate',script:'typeof window.pageOnly'})).result==='undefined');
 check('main_world_reads_page_global',(await act({action:'evaluate',world:'main',script:'async()=>window.pageOnly'})).result===42);
 check('eval_compatibility_alias',(await act({action:'eval',script:'window.pageOnly'})).result===42);
 const upload=path.join(runDir,'upload.txt');await fs.writeFile(upload,'本地文件');
 await act({action:'upload',selector:'#upload',files:[upload],mode:'input'});check('input_upload',await page.locator('#upload').evaluate(e=>e.files[0].name)==='upload.txt');
 check('upload_preserves_file_mime',await page.locator('#upload').evaluate(e=>e.files[0].type)==='text/plain');
 await act({action:'upload',selector:'#upload',files:[upload],mode:'cdp'});check('cdp_upload',await page.locator('#upload').evaluate(e=>e.files[0].size)===12);
 await act({action:'upload',selector:'#drop',files:[upload],mode:'drop'});check('drop_upload',await page.locator('#drop').textContent()==='upload.txt');
 const shot=await act({action:'screenshot',saveAs:path.join(runDir,'screenshot.png')});check('screenshot_saved',(await fs.stat(shot.file)).size>1000);
 const full=await act({action:'screenshot',fullPage:true});check('fullpage_screenshot',full.height>900);
 const down=await act({action:'download_url',src:url.replace('/fixture','/download'),saveAs:path.join(runDir,'download.txt')});check('authenticated_browser_download_copied',await fs.readFile(down.savedAs,'utf8')==='download fixture');
 const clickDown=await act({action:'download',selector:'#download',saveAs:path.join(runDir,'click-download.txt')});check('download_button_preserved',await fs.readFile(clickDown.savedAs,'utf8')==='download fixture');
 await act({action:'wheel',x:300,y:300,dy:250});await act({action:'drag',x:500,y:400,x2:530,y2:420});check('wheel_and_drag_dispatch',true);
 const second=await context.newPage();await second.goto(url+'?second');await second.bringToFront();
 await act({action:'fill',selector:'#title',text:'只写原页面'});check('active_tab_switch_does_not_retarget',await page.locator('#title').inputValue()==='只写原页面'&&await second.locator('#title').inputValue()==='');
 await act({action:'reload'});await assert.rejects(act({action:'click',selector:'#save',revision:snap.revision}),/STALE_TARGET/);check('stale_navigation_rejected',true);
 await assert.rejects(act({action:'fill',ref:title.ref,text:'不能写'}),/STALE_REF/);check('document_refs_never_reused',true);
   const panel=await context.newPage(), panelErrors=[];
   panel.on('pageerror',error=>panelErrors.push(error.message));
   panel.on('console',message=>{if(message.type()==='error'||/content security policy/i.test(message.text()))panelErrors.push(message.text());});
   await panel.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
   await panel.setViewportSize({width:250,height:640});
   await panel.goto(`chrome-extension://${worker.url().split('/')[2]}/panel.html`);
   const panelStatus=()=>panel.evaluate(()=>chrome.runtime.sendMessage({type:'status'}));
   await panel.locator('#status[data-state="connected"]').waitFor();
  const connection=await panelStatus();
  assert.equal(connection.adapter,'chromium');
  assert.equal(connection.browserId,browserId);
   assert.equal(connection.identitiesCount,0);
   assert.ok(['Chrome','Edge'].includes(connection.browserName)&&/^\d+\.\d+\.\d+$/.test(connection.version));
   assert.equal(await panel.locator('#browserName').textContent(),connection.browserName);
   assert.deepEqual(await panel.evaluate(()=>[innerWidth,document.documentElement.offsetWidth,document.body.offsetWidth]),[250,408,408]);
   check('panel_document_ignores_narrow_initial_viewport',true);
   await panel.setViewportSize({width:1280,height:900});

   await worker.evaluate(()=>chrome.action.openPopup());
   const popupLayout=()=>panel.evaluate(()=>{
     const popup=chrome.extension.getViews({type:'popup'})[0];
     const doc=popup?.document;
     const root=doc?.documentElement;
     if (!root?.hasAttribute('data-ready')) return null;
     const engine=doc.querySelector('#browserName'), label=doc.querySelector('#newTabLabel');
     if (engine.hidden) return null;
     const textFits=element=>element.clientWidth>0&&element.scrollWidth<=element.clientWidth;
     const drawer=doc.querySelector('.drawer-clip');
     const text=doc.createRange();
     text.selectNodeContents(label);
     return {
       viewportWidth:popup.innerWidth,rootWidth:root.offsetWidth,bodyWidth:doc.body.offsetWidth,
       titleFits:textFits(doc.querySelector('h1')),engineFits:textFits(engine),engineName:engine.textContent,
       labelFits:textFits(label)&&text.getClientRects().length===1,
       horizontalOverflow:root.scrollWidth>root.clientWidth||doc.body.scrollWidth>doc.body.clientWidth,
       drawerHeight:drawer.clientHeight,drawerOverflow:drawer.scrollWidth>drawer.clientWidth,
     };
   });
   try {
     const closed=await until(async()=>{const layout=await popupLayout();return layout?.viewportWidth>=400&&layout;});
     assert.equal(closed.rootWidth,408);
     assert.equal(closed.bodyWidth,408);
     assert.equal(closed.engineName,connection.browserName);
     assert.ok(closed.titleFits&&closed.engineFits&&closed.labelFits,JSON.stringify(closed));
     assert.equal(closed.horizontalOverflow,false);
     assert.equal(closed.drawerHeight,0);
     await panel.evaluate(()=>chrome.extension.getViews({type:'popup'})[0].document.querySelector('#advancedToggle').click());
     const expanded=await until(async()=>{const layout=await popupLayout();return layout?.drawerHeight>0&&layout;});
     assert.ok(!expanded.horizontalOverflow&&!expanded.drawerOverflow,JSON.stringify(expanded));
     check('native_toolbar_popup_fits_title_engine_settings_and_expanded_drawer',true);
   } finally {
     await panel.evaluate(()=>chrome.extension.getViews({type:'popup'})[0]?.close());
   }

   const theme=panel.locator('#theme'), panelTheme=()=>panel.locator('#panelTheme input:checked').inputValue();
   const effectiveTheme=()=>panel.locator('html').getAttribute('data-theme');
   const storedTheme=()=>panel.evaluate(()=>chrome.storage.local.get('emaoPanelTheme').then(value=>value.emaoPanelTheme));
   assert.equal(await effectiveTheme(),'light');
   assert.equal(await panelTheme(),'system');
   await panel.locator('body').screenshot({path:path.join(runDir,'panel-light.png')});
   await theme.click();
   assert.equal(await effectiveTheme(),'dark');
   assert.equal(await panelTheme(),'dark');
   await theme.click();
   assert.equal(await effectiveTheme(),'light');
   assert.equal(await panelTheme(),'light');
   check('theme_shortcut_flips_on_first_click_in_both_directions',true);
   await theme.click();
   await until(async()=>await storedTheme()==='dark');
   await panel.reload();
   await panel.locator('html[data-theme="dark"][data-ready]').waitFor();
   await panel.locator('#advancedToggle').click();
   assert.equal(await panel.locator('#advancedSettings').evaluate(el=>el.inert),false);
   assert.deepEqual(await panel.evaluate(()=>[document.body.getBoundingClientRect().width,document.documentElement.scrollWidth,
     getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),getComputedStyle(document.querySelector('.card')).animationName]),[408,1280,'#0c0d10','none']);
   await panel.locator('body').screenshot({path:path.join(runDir,'panel-dark.png')});
   await panel.locator('#panelTheme input[value=system]').check();
   assert.equal(await effectiveTheme(),'light');
   assert.match(await theme.getAttribute('aria-label'),/切换至深色/);
   await panel.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
   await panel.locator('html[data-theme="dark"]').waitFor();
   assert.equal(await panelTheme(),'system');
   await theme.click();
   assert.equal(await effectiveTheme(),'light');
   assert.equal(await panelTheme(),'light');
   await panel.locator('#panelTheme input[value=system]').check();
   await until(async()=>await storedTheme()==='system');
   await panel.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
   await panel.locator('#advancedToggle').click();
   check('theme_selector_tracks_system_and_syncs_with_shortcut',true);
 await panel.evaluate(()=>chrome.runtime.sendMessage({type:'setPaused',paused:true}));await assert.rejects(act({action:'fill',selector:'#title',text:'不能写'}),/暂停/);await panel.evaluate(()=>chrome.runtime.sendMessage({type:'setPaused',paused:false}));check('user_pause_respected',true);
  const activeBefore=(await worker.evaluate(()=>chrome.tabs.query({active:true,currentWindow:true})))[0].id;
  const session={clientName:'opencode',sessionId:'groups-test'};
  const opened=await call({action:'new_page',url:url+'?background',...session});
  const openedTab=await tab(opened.pageId);
  check('new_page_opens_in_background_and_groups',!openedTab.active&&openedTab.groupId>=0&&(await worker.evaluate(id=>chrome.tabGroups.get(id),openedTab.groupId)).title==='AI · OpenCode');
  check('new_page_preserves_previous_active_tab',(await worker.evaluate(id=>chrome.tabs.get(id),activeBefore)).active);
  const front=await call({action:'open',url:url+'?front',front:true,newTab:true,...session});
  const frontTab=await tab(front.pageId);
  check('open_front_activates_and_reuses_group',frontTab.active&&frontTab.groupId===openedTab.groupId);
  const pinned=await call({action:'new_page',url:url+'?pinned',autoGroup:false});
  const user=await call({action:'new_page',url:url+'?user-owned',autoGroup:false});
  check('auto_group_false_skips_new_tab',(await tab(user.pageId)).groupId===-1);
  await worker.evaluate(id=>chrome.tabs.update(id,{pinned:true}),tabId(pinned.pageId));
  const userGroup=await worker.evaluate(async id=>{const g=await chrome.tabs.group({tabIds:[id]});await chrome.tabGroups.update(g,{title:'AI · OpenCode'});return g;},tabId(user.pageId));
  await call({action:'focus',pageId:pinned.pageId,...session});
  await call({action:'focus',pageId:user.pageId,...session});
  const pinnedTab=await tab(pinned.pageId);
  check('pinned_and_user_groups_are_preserved',pinnedTab.pinned&&pinnedTab.groupId===-1&&(await tab(user.pageId)).groupId===userGroup);
  await worker.evaluate(ids=>{
    globalThis.closeEvents=[];
    const ungroup=chrome.tabs.ungroup,remove=chrome.tabs.remove;
    chrome.tabs.ungroup=async id=>{if(ids.includes(id))closeEvents.push([id,'ungroup']);return ungroup(id);};
    chrome.tabs.remove=async id=>{
      if(ids.includes(id))closeEvents.push([id,'remove',(await chrome.tabs.get(id)).groupId]);
      return remove(id);
    };
    globalThis.restoreCloseMethods=()=>{chrome.tabs.ungroup=ungroup;chrome.tabs.remove=remove;};
  },[tabId(opened.pageId),tabId(user.pageId)]);
  await call({action:'close_page',pageId:opened.pageId});
  await call({action:'close_page',pageId:user.pageId});
  assert.deepEqual(await worker.evaluate(()=>{restoreCloseMethods();return closeEvents;}),[[tabId(opened.pageId),'ungroup'],[tabId(opened.pageId),'remove',-1],[tabId(user.pageId),'remove',userGroup]]);
  check('close_ungroups_only_managed_tabs_before_removal',true);
  await call({action:'close_page',pageId:front.pageId});
  await assert.rejects(worker.evaluate(id=>chrome.tabGroups.get(id),openedTab.groupId));
  check('close_removes_last_managed_group',true);
  await verifyTaskTabs({ call, url, userPageId: p.id });
  check('task_reuse_batch_timeout_and_safe_reclaim',true);
  await verifySidebar({ context, worker, page, second, stateDir, runDir, endpoint });
  check('sidebar_context_conversation_permissions_and_replay',true);

  const visualPage=await context.newPage();
  const visualUrl=new URL('/overlay',url).href;
  await visualPage.goto(visualUrl);
  await visualPage.emulateMedia({reducedMotion:'reduce'});
  const visualTarget=(await call({action:'list_pages'})).pages.find(item=>item.url===visualUrl);
  const visual=a=>call({pageId:visualTarget.id,...a});
  const host=()=>visualPage.evaluate(()=>{const element=document.querySelector('emao-overlay');return element&&{closed:element.shadowRoot===null,pointerEvents:getComputedStyle(element).pointerEvents,marker:element.getAttribute('data-emao-overlay'),count:document.querySelectorAll('emao-overlay').length};});
  await visual({action:'fill',selector:'#title',text:'无覆层',overlay:false});
  check('overlay_false_does_not_mount_dom',await host()===null);
  await visual({action:'fill',selector:'#title',text:'严格 CSP'});
  const mounted=await until(host);
  check('overlay_has_one_closed_shadow_host_under_trusted_types',mounted.closed&&mounted.pointerEvents==='none'&&mounted.marker==='1'&&mounted.count===1);
  const observation=await visual({action:'snapshot',includeHidden:true});
  const matches=await visual({action:'find',query:'Emao Browser 正在操作'});
  check('snapshot_find_exclude_overlay',!JSON.stringify(observation).includes('Emao Browser 正在操作')&&matches.controls.length===0);
  await assert.rejects(visual({action:'click',selector:'emao-overlay'}),/TARGET_NOT_FOUND/);
  await visual({action:'click',selector:'#save'});
  check('overlay_does_not_occlude_browser_click',await visualPage.locator('#result').textContent()==='严格 CSP');
  const internals=()=>worker.evaluate(async tabId=>(await chrome.scripting.executeScript({target:{tabId},func:()=>{
    const host=document.querySelector('emao-overlay');
    const root=host&&chrome.dom.openOrClosedShadowRoot(host);
    if(!root)return null;
    const button=root.querySelector('button'),r=button.getBoundingClientRect();
     const presence=button.parentElement,badge=presence.getBoundingClientRect(),style=getComputedStyle(presence);
      return {visible:!!r.width,button:{x:r.x+r.width/2,y:r.y+r.height/2},pixel:{x:Math.round(badge.x+40),y:Math.round(badge.y+5)},
        bottom:presence.classList.contains('bottom'),radius:style.borderRadius,blur:style.backdropFilter,
        pointer:!root.querySelector('.pointer').hidden,motion:root.querySelector('.layer').dataset.motion,trail:root.querySelectorAll('.trail g').length};
  }}))[0].result,visualTarget.tabId);
  const framed=await visual({action:'snapshot'});
  const sameOrigin=framed.frames.find(frame=>frame.url.endsWith('/frame'));
  await visual({action:'fill',frameId:sameOrigin.frameId,selector:'#inside',text:'同源覆层'});
  const pointerFrames=()=>worker.evaluate(async tabId=>(await chrome.scripting.executeScript({target:{tabId,allFrames:true},func:()=>{
    const host=document.querySelector('emao-overlay'),root=host&&chrome.dom.openOrClosedShadowRoot(host);
    const pointer=root?.querySelector('.pointer');
    return pointer&&!pointer.hidden?getComputedStyle(pointer).translate:null;
  }})).filter(frame=>frame.result),visualTarget.tabId);
  check('same_origin_frame_uses_top_overlay',!!await until(async()=>{
    const position=(await pointerFrames()).find(frame=>frame.frameId===0)?.result;
    const box=await visualPage.frameLocator('iframe[src="/frame"]').locator('#inside').boundingBox();
    if(!position||!box)return false;
    const [x,y]=position.split(' ').map(parseFloat);
    return Math.abs(x-(box.x+box.width/2))<2&&Math.abs(y-(box.y+box.height/2))<2;
  }));
  const crossUrl=new URL('/frame?cross',url);crossUrl.hostname='localhost';
  await visualPage.evaluate(source=>{const iframe=document.createElement('iframe');iframe.src=source;document.body.append(iframe);},crossUrl.href);
  const crossOrigin=await until(async()=>(await visual({action:'snapshot'})).frames.find(frame=>frame.url===crossUrl.href));
  await visual({action:'fill',frameId:crossOrigin.frameId,selector:'#inside',text:'跨域覆层'});
  check('cross_origin_frame_uses_local_overlay_and_mutes_top_pointer',!!await until(async()=>{
    const visible=await pointerFrames();
    return visible.length===1&&visible[0].frameId===crossOrigin.frameId;
  }));
  await visual({action:'hover',selector:'#save'});
  const rendered=await until(async()=>{const state=await internals();return state?.visible&&state.pointer&&state;});
  await visualPage.evaluate(({x,y})=>{
    const button=document.createElement('button');button.id='overlap';button.textContent='Overlapping target';
    Object.assign(button.style,{position:'fixed',left:`${x-9}px`,top:`${y-9}px`,width:'18px',height:'18px',padding:'0',overflow:'hidden'});
    button.addEventListener('click',()=>{button.dataset.clicked='yes';});document.body.append(button);
  },rendered.button);
  await visual({action:'click',selector:'#overlap'});
  check('native_click_passes_through_status_button_area',await visualPage.locator('#overlap').getAttribute('data-clicked')==='yes');
  await visualPage.locator('#overlap').evaluate(button=>{
    button.style.top='auto'; button.style.bottom='28px';
  });
  await visual({action:'hover',selector:'#overlap'});
  const screenshotPosition=await until(async()=>{const state=await internals();return state?.visible&&state.pixel.y<76&&state.pixel;});
  check('overlay_status_avoids_pointer_near_edge',screenshotPosition.y<76);
  const shown=await visual({action:'screenshot',showOverlay:true});
  const hidden=await visual({action:'screenshot'});
  const pixel=async (file,point=screenshotPosition)=>visualPage.evaluate(async ({bytes,point})=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]));
    if (point.x>=image.width||point.y>=image.height) throw Error(`Screenshot sample ${point.x},${point.y} outside ${image.width}x${image.height}`);
    const canvas=new OffscreenCanvas(1,1),ctx=canvas.getContext('2d');
    ctx.drawImage(image,point.x,point.y,1,1,0,0,1,1);
    return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
  },{bytes:await fs.readFile(file,'base64'),point});
   assert.notDeepEqual(await pixel(shown.file),await pixel(hidden.file));
   check('screenshot_hides_overlay_and_restores_it',!!await host()&&(await internals()).visible);
   await panel.locator('#hideOverlayOnScreenshot').uncheck();
   await until(async()=>!(await panelStatus()).settings.hideOverlayOnScreenshot);
   await visual({action:'hover',selector:'#overlap'});
   const defaultShown=await visual({action:'screenshot'}),explicitHidden=await visual({action:'screenshot',showOverlay:false});
   assert.deepEqual(await pixel(defaultShown.file),await pixel(shown.file));
    assert.deepEqual(await pixel(explicitHidden.file),await pixel(hidden.file));
    check('screenshot_setting_can_be_overridden_in_both_directions',true);

  // Keep both page edges within the headless browser's physical capture area.
  await visualPage.setViewportSize({width:1000,height:650});
  for (const [colorScheme, pageColor, bottom] of [
    ['light', 255, true], ['light', 0, false], ['dark', 0, true], ['dark', 255, false],
  ]) {
    await visualPage.emulateMedia({colorScheme,reducedMotion:'reduce'});
    await visualPage.evaluate(value=>{
      let backdrop=document.querySelector('#presence-backdrop');
      if (!backdrop) {
        backdrop=document.createElement('div');backdrop.id='presence-backdrop';
        Object.assign(backdrop.style,{position:'fixed',inset:'0',zIndex:'2147483646',pointerEvents:'none'});
        document.body.append(backdrop);
      }
      backdrop.style.background=`rgb(${value} ${value} ${value})`;
    },pageColor);
    await visualPage.locator('#overlap').evaluate((target,bottom)=>{
      target.style.top=bottom?'20px':'auto';
      target.style.bottom=bottom?'auto':'28px';
    },bottom);
    await visual({action:'hover',selector:'#overlap'});
    const bar=await until(async()=>{const state=await internals();return state?.visible&&state.bottom===bottom&&state;});
    assert.equal(bar.radius,'999px');
    assert.equal(bar.blur,'blur(14px)');
    const withBar=await visual({action:'screenshot',showOverlay:true});
    const withoutBar=await visual({action:'screenshot',showOverlay:false});
    assert.deepEqual(await pixel(withoutBar.file,bar.pixel),[pageColor,pageColor,pageColor]);
    const glass=await pixel(withBar.file,bar.pixel);
    assert.ok(glass.every(channel=>colorScheme==='light'?channel>225:channel>15&&channel<50),JSON.stringify(glass));
    assert.notDeepEqual(glass,[pageColor,pageColor,pageColor]);
  }
  await visualPage.locator('#presence-backdrop').evaluate(backdrop=>backdrop.remove());
  await visualPage.setViewportSize({width:1280,height:900});
  await visualPage.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
  check('rounded_presence_bar_stands_out_on_white_and_black_at_both_edges',true);

  const overlayProbe=(setup=false)=>worker.evaluate(async ({tabId,setup})=>(await chrome.scripting.executeScript({target:{tabId},args:[setup],func:setup=>{
    const overlay=()=>chrome.dom.openOrClosedShadowRoot(document.querySelector('emao-overlay'));
    if (setup) {
      const target=document.createElement('button');
      target.id='pointer-landing';
      target.textContent='Pointer landing';
      Object.assign(target.style,{position:'fixed',right:'120px',top:'180px'});
      document.body.append(target);
      globalThis.emaoLandingEvents=[];
      target.addEventListener('mousedown',event=>{
        target.dataset.downs=String(globalThis.emaoLandingEvents.length+1);
        const pointer=overlay().querySelector('.pointer');
        const [x,y]=getComputedStyle(pointer).translate.split(' ').map(parseFloat);
        globalThis.emaoLandingEvents.push({
          trusted:event.isTrusted,distance:Math.hypot(x-event.clientX,y-event.clientY),
          flight:pointer.getAnimations().length,press:pointer.querySelector('svg').getAnimations().length,
        });
      });
    }
    const root=overlay(), tail=root.querySelector('.trail g:last-child');
    const animation=root.querySelector('.pointer').getAnimations().find(animation=>animation.effect.getKeyframes().some(frame=>frame.translate));
    return {visible:!document.hidden,flight:!!animation,events:globalThis.emaoLandingEvents,
      tailOffset:tail&&parseFloat(getComputedStyle(tail).strokeDashoffset),tailLength:tail&&parseFloat(getComputedStyle(tail).strokeDasharray)};
  }}))[0].result,{tabId:visualTarget.tabId,setup});
  await visualPage.bringToFront();
  await overlayProbe(true);
  await visual({action:'hover',selector:'#title'});
  await visualPage.emulateMedia({reducedMotion:'no-preference'});
  const movingClick=visual({action:'click',selector:'#pointer-landing'});
  void movingClick.catch(()=>{});
  const flight=await until(async()=>{const state=await overlayProbe();return state.flight&&state.tailOffset>0&&state.tailOffset<state.tailLength&&state;});
  assert.ok(flight.visible);
  assert.deepEqual(flight.events,[]);
  await movingClick;
  const [landed]=(await overlayProbe()).events;
  assert.ok(landed.trusted&&landed.distance<2&&landed.flight===0&&landed.press===1,JSON.stringify(landed));
  check('native_mousedown_waits_for_pointer_and_shares_landing_feedback',true);

  await visualPage.emulateMedia({reducedMotion:'reduce'});
  await visual({action:'hover',selector:'#title'});
  await visual({action:'click',selector:'#pointer-landing'});
  assert.equal((await overlayProbe()).events.at(-1).press,0);
  await visual({action:'hover',selector:'#title'});
  await visualPage.emulateMedia({reducedMotion:'no-preference'});
  const flightAbort=new AbortController();
  const cancelledClick=requestAt(endpoint,{browserId,pageId:visualTarget.id,action:'click',selector:'#pointer-landing'},flightAbort.signal);
  const rejectedClick=assert.rejects(cancelledClick);
  await until(async()=>(await overlayProbe()).flight);
  flightAbort.abort();
  await rejectedClick;
  await until(async()=>!(await overlayProbe()).flight);
  assert.equal((await overlayProbe()).events.length,2);
  check('cancelling_pointer_flight_never_dispatches_click',true);
  await visualPage.emulateMedia({reducedMotion:'reduce'});
  await visual({action:'hover',selector:'#title'});
  await visualPage.emulateMedia({reducedMotion:'no-preference'});
  const pausedFlight=assert.rejects(visual({action:'click',selector:'#pointer-landing'}),/aborted|暂停|取消/i);
  await until(async()=>(await overlayProbe()).flight);
  const pauseButton=(await internals()).button;
  await visualPage.mouse.click(pauseButton.x,pauseButton.y);
  await pausedFlight;
  assert.equal((await call({action:'status'})).paused,true);
  assert.equal(await visualPage.locator('#pointer-landing').getAttribute('data-downs'),'2');
  await panel.evaluate(()=>chrome.runtime.sendMessage({type:'setPaused',paused:false}));
  await visualPage.emulateMedia({reducedMotion:'reduce'});
  check('pause_button_cancels_in_flight_click_before_dispatch',true);

  await second.bringToFront();
  const backgroundStart=Date.now();
  await visual({action:'fill',selector:'#title',text:'后台操作'});
  await visual({action:'screenshot',fullPage:true});
  check('background_input_and_screenshot_do_not_stall',Date.now()-backgroundStart<4000&&await visualPage.locator('#title').inputValue()==='后台操作');
  await panel.locator('#overlay').uncheck();
  check('panel_disables_overlay_and_removes_existing_host',!!await until(async()=>await host()===null&&!(await call({action:'status'})).settings.overlay));
  await panel.locator('#autoGroup').uncheck();
  await until(async()=>!(await call({action:'status'})).settings.autoGroup);
   const optOut=await call({action:'new_page',url:url+'?settings'});
   check('panel_disables_auto_group',(await tab(optOut.pageId)).groupId===-1);
   await panel.locator('#defaultNewTabFront input[value=true]').check();
   await panel.locator('#advancedToggle').click();
   await panel.locator('#groupPrefix').fill('  Emao  ');
   await panel.locator('#groupColor input[value=purple]').check();
   await panel.locator('#pointerMotion input[value=snappy]').check();
   await until(async()=>{const {settings}=await panelStatus();return settings.defaultNewTabFront&&settings.groupPrefix==='Emao'&&settings.groupColor==='purple'&&settings.pointerMotion==='snappy';});
   const preferred=await call({action:'new_page',url:url+'?preferred',autoGroup:true,clientName:'claude',sessionId:'panel-brand'});
   const preferredTab=await tab(preferred.pageId);
   const brandedGroup=await worker.evaluate(id=>chrome.tabGroups.get(id),preferredTab.groupId);
   assert.ok(preferredTab.active);
   assert.equal(brandedGroup.title,'Emao · Claude');
   assert.equal(brandedGroup.color,'purple');
   const forcedBack=await call({action:'new_page',url:url+'?forced-back',front:false});
   assert.equal((await tab(forcedBack.pageId)).active,false);
   check('popup_settings_control_tab_focus_and_group_appearance',true);
   await panel.locator('#overlay').check();
   await visualPage.bringToFront();
   await visual({action:'hover',selector:'#save'});
   await until(async()=>{const state=await internals();return state?.motion==='snappy'&&state.visible&&state.pointer;});
   const activeVisual=visual({action:'evaluate',script:'new Promise(resolve=>setTimeout(resolve,4000))'});
   await panel.locator('#showPresenceBar').uncheck();
   await panel.locator('#pointerMotion input[value=off]').check();
   await until(async()=>{const state=await internals();return state?.motion==='off'&&!state.visible&&state.pointer;},2500);
   await panel.locator('#showPresenceBar').check();
   await until(async()=>(await internals())?.visible);
   await activeVisual;
   await panel.locator('#showPresenceBar').uncheck();
   await until(async()=>!(await panelStatus()).settings.showPresenceBar);
   await visual({action:'hover',selector:'#title'});
   await until(async()=>{const state=await internals();return state?.motion==='off'&&!state.visible&&state.pointer&&state.trail;},1500);
   check('presence_and_motion_update_live_in_the_existing_overlay',true);
   await panel.locator('#reset').click();
   await panel.locator('#confirmReset').click();
   await panel.locator('#resetFeedback').getByText('已还原').waitFor();
   assert.deepEqual((await panelStatus()).settings,defaultSettings('chromium'));
   assert.deepEqual(panelErrors,[]);
   check('chromium_panel_renders_both_themes_and_resets_without_csp_errors',true);
   const pending=visual({action:'evaluate',script:'new Promise(resolve=>setTimeout(()=>resolve("late"),8000))'});
  const paused=assert.rejects(pending,/aborted|暂停|取消|detached|Debugger/i);
  const pauseAt=await until(async()=>{const state=await internals();return state?.visible&&state.button;});
  await visualPage.mouse.click(pauseAt.x,pauseAt.y);
  await paused;
  check('overlay_pause_cancels_active_action_and_pauses_browser',(await call({action:'status'})).paused);
  await panel.evaluate(()=>chrome.runtime.sendMessage({type:'setPaused',paused:false}));
  const aborter=new AbortController();const waiting=requestAt(endpoint,{action:'wait',browserId,pageId:p.id,timeout:5000},aborter.signal);const cancelled=assert.rejects(waiting);await new Promise(r=>setTimeout(r,100));aborter.abort();await cancelled;const started=Date.now();await act({action:'fill',selector:'#title',text:'取消后继续'});check('cancelled_wait_releases_browser_queue',Date.now()-started<1500);
  await verifyMcpPage({stateDir,browserId,pageId:p.id});check('mcp_controls_real_browser',await page.locator('#result').textContent()==='Emao Browser MCP');
 report.pass=true;
}catch(e){report.pass=false;report.error=e.stack;console.error(e);process.exitCode=1;}
 finally{await context?.close();await endpoint?.close();await new Promise(r=>server.close(r));await fs.writeFile(path.join(runDir,'report.json'),JSON.stringify(report,null,2));console.log('Report: '+path.join(runDir,'report.json'));}
