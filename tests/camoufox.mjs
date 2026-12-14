import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { build } from 'esbuild';
import { ROOT, CAMOUFOX } from '../lib/paths.mjs';
import { requestAt } from '../lib/client.mjs';
import { createBroker } from '../lib/broker.mjs';
import { verifyMcpPage } from './mcp-client.mjs';
import { semanticChecks } from '../adapters/camoufox/tests/semantic-checks.mjs';
import { richEditorChecks } from '../adapters/camoufox/tests/rich-editor-checks.mjs';
import { feedbackChecks } from '../adapters/camoufox/tests/feedback-checks.mjs';
import { defaultSettings } from '../adapters/shared/settings.js';

const runDir=await fs.mkdtemp(path.join(os.tmpdir(),'emao-camoufox-')),name=path.basename(runDir),stateDir=path.join(runDir,'bridge');
const report={startedAt:new Date().toISOString(),checks:[],mode:'stdio MCP, real headless Camoufox, local test accounts only'};
const check=(name,ok,detail)=>{report.checks.push({name,pass:!!ok,...(detail?{detail}:{})});assert.ok(ok,name);console.log('PASS '+name);};
const until=async(fn,ms=30000)=>{const end=Date.now()+ms;while(Date.now()<end){const r=await fn();if(r)return r;await new Promise(r=>setTimeout(r,100));}throw Error('Timed out waiting for browser');};
const html=await fs.readFile(path.join(CAMOUFOX,'tests/accounts.html'),'utf8');
const semanticHtml=await fs.readFile(path.join(CAMOUFOX,'tests/semantic-fixture.html'),'utf8');
const richJs=(await build({entryPoints:[path.join(CAMOUFOX,'tests/rich-editor-fixture.jsx')],bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"',global:'globalThis'}})).outputFiles[0].text;
const css=await fs.readFile(path.join(ROOT,'node_modules/draft-js/dist/Draft.css'),'utf8'),drafts={alpha:[],beta:[]};
const server=http.createServer(async(req,res)=>{
 if(req.url==='/rich-debug.js'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end("window.__fixtureErrors=[];window.addEventListener('error',e=>window.__fixtureErrors.push(e.message));window.addEventListener('securitypolicyviolation',e=>window.__fixtureErrors.push('CSP '+e.violatedDirective));");}
 if(req.url==='/rich-editor.js'){res.writeHead(200,{'Content-Type':'application/javascript;charset=utf-8'});return res.end(richJs);}
 if(req.url==='/rich-editor.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(css+'body{font:16px sans-serif;margin:24px}section{border:1px solid #bbc;padding:16px;max-height:220px;overflow:auto}iframe{width:95%;height:240px}label{display:block;margin:12px 0}output{display:block}');}
 if(req.url.startsWith('/rich-editor')){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:* http://localhost:*"});return res.end('<!doctype html><meta charset="utf-8"><title>Draft.js 回归</title><link rel="stylesheet" href="/rich-editor.css"><div id="app"></div><script src="/rich-debug.js"></script><script src="/rich-editor.js"></script>');}
 let raw='';for await(const c of req)raw+=c;let data={};try{data=JSON.parse(raw||'{}')}catch{}
 const account=(req.headers.cookie||'').match(/test_session=(alpha|beta)(?:;|$)/)?.[1];
 const reply=(value,status=200,headers={})=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8',...headers});res.end(JSON.stringify(value));};
 if(req.url==='/api/login'){const key=data.username;if(!['alpha','beta'].includes(key)||data.password!=='demo-'+key)return reply({},401);return reply({ok:true},200,{'Set-Cookie':[`test_session=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600`,`session_only=${key}; Path=/; HttpOnly; SameSite=Strict`]});}
 if(req.url==='/api/session')return reply({account,sessionOnly:(req.headers.cookie||'').match(/session_only=(alpha|beta)(?:;|$)/)?.[1],name:account==='alpha'?'松间生活店':'海岸文具店',drafts:drafts[account]||[]});
 if(req.url==='/api/drafts'&&account){drafts[account].push(data.text);return reply({ok:true});}
 if(req.url==='/worker.js'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end('postMessage({cores:navigator.hardwareConcurrency,ua:navigator.userAgent})');}
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});
 if(req.url==='/semantic')return res.end(semanticHtml);
 if(req.url==='/semantic-frame')return res.end('<!doctype html><label>框架备注<input></label>');
  if(req.url==='/mcp-fixture')return res.end('<meta charset="utf-8"><label>标题<input id="title"></label><button id="save" onclick="document.querySelector(\'#result\').textContent=document.querySelector(\'#title\').value">保存草稿</button><output id="result"></output><button id="generate" aria-label="立即生成" onclick="this.dataset.clicked=\'yes\'">开始</button>');
 res.end(html);
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/workspace`;
const runtime=await fs.readFile(path.join(ROOT,'.state/runtime.json'),'utf8').then(JSON.parse).catch(()=>({}));
const python=process.env.EMAO_BROWSER_PYTHON||runtime.python;
if(!python)throw Error('未配置 Camoufox 的 Python 路径。请设置 EMAO_BROWSER_PYTHON 或运行 install-native.ps1 -Python <路径>。');
const endpoint=await createBroker({stateDir}),calls=new Map();let child,stderr='',serial=0;
const chrome=m=>new Promise((resolve,reject)=>{const id=String(++serial),timer=setTimeout(()=>{calls.delete(id);reject(Error('Driver timeout: '+m.action));},30000);calls.set(id,{resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)}});child.stdin.write(JSON.stringify({id,...m})+'\n');});
async function launch(){
 child=spawn(python,['-u',path.join(ROOT,'tests/camoufox-driver.py'),name,runDir,url],{cwd:ROOT,windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,EMAO_BROWSER_STATE_DIR:stateDir,PYTHONUTF8:'1'}});
 child.stderr.on('data',c=>stderr+=c);createInterface({input:child.stdout}).on('line',line=>{try{const m=JSON.parse(line),c=calls.get(m.id);if(c){calls.delete(m.id);m.ok?c.resolve(m.result):c.reject(Error(m.error));}}catch{}});
 await until(async()=>chrome({action:'status'}).catch(()=>false));
 await until(async()=>(await requestAt(endpoint,{action:'browsers'})).browsers.some(b=>b.name.startsWith(name+' / ')));
}
const browserId=async id=>until(async()=>{const list=await requestAt(endpoint,{action:'browsers'});return list.browsers.find(b=>b.name.startsWith(name+' / ')&&b.id.endsWith(':'+id))?.id;});
const call=async(id,args,signal)=>{const a={...args};if(a.filesData){a.files=a.filesData.map(f=>f.localPath);delete a.filesData;}return requestAt(endpoint,{...a,browserId:await browserId(id)},signal);};
const evaluate=async(id,pageId,script)=>(await call(id,{action:'evaluate',pageId,script})).result;
const rpc=async m=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),m.delay);try{return await call(m.identity,m.args,controller.signal);}finally{clearTimeout(timer);}};
let a,b,pa,pb;
try{
 await launch();
  const windows=await chrome({action:'chrome_state'});check('native_agent_sidebar_registered_in_workspace',windows.length===1&&windows[0].hasExtensionSidebar);
 const ca=await chrome({action:'native_create',name:'松间生活店',url});const cb=await chrome({action:'native_create',name:'海岸文具店',url,color:'purple'});
 a=await until(async()=>(await chrome({action:'status'})).identities.find(i=>i.cookieStoreId===ca.cookieStoreId)?.id);b=await until(async()=>(await chrome({action:'status'})).identities.find(i=>i.cookieStoreId===cb.cookieStoreId)?.id);
  pa=await until(async()=>(await call(a,{action:'list_pages'})).pages.find(p=>p.url===url)?.id);pb=await until(async()=>(await call(b,{action:'list_pages'})).pages.find(p=>p.url===url)?.id);
  const features=await call(a,{action:'status'});
    check('camoufox_reports_native_group_api_and_defaults',typeof features.features.tabGroups==='boolean'&&features.features.nativeInput===true&&features.settings.autoGroup&&!features.settings.overlay&&Array.isArray(features.capabilities),{version:windows[0].version,tabGroups:features.features.tabGroups});
   assert.deepEqual(features.settings,defaultSettings('camoufox'));
   assert.equal(features.adapter,'camoufox');
   assert.equal(features.browserName,'Camoufox');
   assert.ok(features.identitiesCount>=2);
  const sameSession={clientName:'codex',sessionId:'identity-group-test'};
  const groupUrl=new URL('/overlay-groups',url).href;
  const [groupA,groupA2,groupB]=await Promise.all([
    call(a,{action:'new_page',url:groupUrl+'?a',...sameSession}),
    call(a,{action:'new_page',url:groupUrl+'?a2',...sameSession}),
    call(b,{action:'new_page',url:groupUrl+'?b',...sameSession}),
  ]);
   let tabs;
   const groupTabs=await until(async()=>{
     tabs=(await chrome({action:'chrome_state'})).flatMap(window=>window.tabs);
     const matching=tabs.filter(tab=>tab.url.startsWith(groupUrl));
     return matching.length===3&&matching;
   }).catch(error=>{throw Error(`Camoufox group pages did not load: ${JSON.stringify({ groupA, groupA2, groupB, tabs })}`,{cause:error});});
  check('camoufox_new_pages_are_background',groupTabs.every(tab=>!tab.selected));
  const ga=groupTabs.find(tab=>tab.url.endsWith('?a')),ga2=groupTabs.find(tab=>tab.url.endsWith('?a2')),gb=groupTabs.find(tab=>tab.url.endsWith('?b'));
  if(features.features.tabGroups){
    check('camoufox_groups_are_isolated_by_cookie_store',ga.groupId!==null&&gb.groupId!==null&&ga.groupId===ga2.groupId&&ga.groupId!==gb.groupId&&ga.container!==gb.container&&ga.groupLabel==='AI · Codex'&&gb.groupLabel==='AI · Codex');
  }else check('camoufox_skips_grouping_when_the_api_is_absent',groupTabs.every(tab=>tab.groupId===null));
  await call(a,{action:'fill',pageId:groupA.pageId,selector:'#username',text:'overlay fixture'});
  const overlayState="(()=>{const host=document.querySelector('emao-overlay'); return host&&{closed:host.shadowRoot===null,passThrough:getComputedStyle(host).pointerEvents==='none'}})()";
  check('camoufox_default_overlay_mounts_no_dom',await evaluate(a,groupA.pageId,overlayState)===null);
  await call(a,{action:'hover',pageId:groupA.pageId,selector:'#username',overlay:true});
  const mounted=await until(()=>call(a,{action:'evaluate',pageId:groupA.pageId,script:overlayState,overlay:true}).then(result=>result.result));
  check('camoufox_explicit_overlay_renders_closed_shadow_root',mounted.closed&&mounted.passThrough);
  await call(a,{action:'focus',pageId:groupA.pageId});
  await call(a,{action:'hover',pageId:groupA.pageId,selector:'#login button',overlay:true});
  await evaluate(a,groupA.pageId,`()=>{
    const target=document.querySelector('#username');
    target.addEventListener('input',event=>{
      try {
        const host=document.querySelector('emao-overlay');
        const root=host.openOrClosedShadowRoot??globalThis.browser?.dom?.openOrClosedShadowRoot(host);
        const pointer=root.querySelector('.pointer');
        const [x,y]=getComputedStyle(pointer).translate.split(' ').map(parseFloat);
        const rect=target.getBoundingClientRect();
        target.dataset.pointerAtInput=JSON.stringify({trusted:event.isTrusted,distance:Math.hypot(x-rect.x-rect.width/2,y-rect.y-rect.height/2),flying:pointer.getAnimations().length});
      } catch(error) { target.dataset.pointerAtInput=JSON.stringify({error:error.message}); }
    },{once:true});
  }`);
  const typed=await call(a,{action:'type',pageId:groupA.pageId,selector:'#username',text:'native',overlay:true});
  assert.equal(typed.writeVerification?.matched,true);
  const landed=JSON.parse(await evaluate(a,groupA.pageId,"document.querySelector('#username').dataset.pointerAtInput ?? 'null'"));
  assert.ok(landed?.trusted&&landed.distance<2&&landed.flying===0,JSON.stringify(landed));
  check('camoufox_native_input_starts_after_pointer_arrival',true,landed);
  await call(a,{action:'close_page',pageId:groupA.pageId});
  await call(a,{action:'close_page',pageId:groupA2.pageId});
  await call(b,{action:'close_page',pageId:groupB.pageId});
 for(const[id,key,pageId]of[[a,'alpha',pa],[b,'beta',pb]]){
  await call(id,{action:'fill',pageId,selector:'#username',text:key});await call(id,{action:'fill',pageId,selector:'#password',text:'demo-'+key});await call(id,{action:'click',pageId,selector:'#login button'});
  await until(()=>evaluate(id,pageId,"document.querySelector('#account').dataset.account").then(v=>v===key));check(key+'_separate_login_and_cookie',await evaluate(id,pageId,"async()=>(await(await fetch('/api/session')).json()).account")===key);
  await evaluate(id,pageId,`async()=>{localStorage.setItem('privateOwner','${key}');return new Promise((resolve,reject)=>{const r=indexedDB.open('identity-test',1);r.onupgradeneeded=()=>r.result.createObjectStore('owner');r.onsuccess=()=>{const db=r.result;const tx=db.transaction('owner','readwrite');tx.objectStore('owner').put('${key}','id');tx.oncomplete=()=>{db.close();resolve(true)}};r.onerror=()=>reject(r.error)})}`);
 }
 const fpScript="async()=>({cores:navigator.hardwareConcurrency,worker:await new Promise(r=>{const w=new Worker('/worker.js');w.onmessage=e=>{r(e.data.cores);w.terminate()}})})";
 const fa=await evaluate(a,pa,fpScript),fb=await evaluate(b,pb,fpScript);check('page_and_worker_fingerprints_separate',fa.cores!==fb.cores&&fa.worker===fa.cores&&fb.worker===fb.cores);
 await assert.rejects(call(a,{action:'fill',pageId:pb,selector:'#draft',text:'FOREIGN'}),/IDENTITY_MISMATCH/);check('cross_identity_page_rejected',true);
 await semanticChecks({call,evaluate,identity:a,otherIdentity:b,otherPageId:pb,url,check});
 await richEditorChecks({call,rpc,identity:a,otherIdentity:b,otherPageId:pb,url,check,root:ROOT,screenshot:file=>chrome({action:'screenshot',path:path.join(runDir,file)})});
 await feedbackChecks({call,chrome,identity:a,url,check});
  await call(a,{action:'setPaused',paused:true});await assert.rejects(call(a,{action:'fill',pageId:pa,selector:'#draft',text:'NO'}),/暂停/);await call(a,{action:'setPaused',paused:false});check('pause_via_broker',true);
  const {pageId:mcpPage}=await call(a,{action:'new_page',url:new URL('/mcp-fixture',url).href});
  const spendClick={action:'click',pageId:mcpPage,role:'button',name:'立即生成'};
  const confirmation=await call(a,spendClick);
  check('spend_inspects_accessible_name_without_clicking',confirmation.targetName==='立即生成'&&await evaluate(a,mcpPage,"document.querySelector('#generate').dataset.clicked ?? null")===null);
  await call(a,{...spendClick,confirmId:confirmation.confirmId});
  check('approved_spend_click_dispatches',await evaluate(a,mcpPage,"document.querySelector('#generate').dataset.clicked")==='yes');
  await verifyMcpPage({stateDir,browserId:await browserId(a),pageId:mcpPage});
  check('mcp_controls_camoufox',await evaluate(a,mcpPage,"document.querySelector('#result').textContent")==='Emao Browser MCP');
  await call(a,{action:'close_page',pageId:mcpPage});
 await chrome({action:'native_rename',userContextId:ca.userContextId,name:'松间生活店改名'});await until(async()=>(await chrome({action:'status'})).identities.some(i=>i.id===a&&i.name==='松间生活店改名'));check('rename_preserves_identity_and_fingerprint',(await evaluate(a,pa,fpScript)).cores===fa.cores);
  check('rename_updates_broker_browser_name',!!await until(async()=>(await requestAt(endpoint,{action:'browsers'})).browsers.find(v=>v.id.endsWith(':'+a)&&v.name.endsWith('松间生活店改名'))));
 await chrome({action:'close'});await until(()=>child.exitCode!==null);await launch();
 for(const[id,key,fp]of[[a,'alpha',fa],[b,'beta',fb]]){
  const p=await until(async()=>(await call(id,{action:'list_pages'})).pages.find(p=>p.url===url));
  await until(()=>evaluate(id,p.id,"document.querySelector('#account')?.dataset.account").then(v=>v===key));
  check(key+'_persistent_login',true);check(key+'_session_cookie_restored',await evaluate(id,p.id,"async()=>(await(await fetch('/api/session')).json()).sessionOnly")===key);
  check(key+'_local_storage_restored',await evaluate(id,p.id,"localStorage.getItem('privateOwner')")===key);
  check(key+'_indexeddb_restored',await evaluate(id,p.id,"new Promise(r=>{const q=indexedDB.open('identity-test',1);q.onsuccess=()=>{const db=q.result;const t=db.transaction('owner').objectStore('owner').get('id');t.onsuccess=()=>{db.close();r(t.result)}}})")===key);
  check(key+'_fixed_fingerprint_restored',(await evaluate(id,p.id,fpScript)).cores===fp.cores);
 }
 await assert.rejects(call(a,{action:'snapshot',pageId:pa}),/IDENTITY_MISMATCH/);check('browser_epoch_rejects_old_page_id',true);
 await chrome({action:'native_delete',userContextId:cb.userContextId});await until(async()=>!(await chrome({action:'status'})).identities.some(i=>i.id===b));check('identity_delete_removes_routing',true);
 report.pass=true;
}catch(e){report.pass=false;report.error=e.stack;report.browserError=stderr.slice(-3000);console.error(e,report.browserError);process.exitCode=1;}
 finally{try{if(child?.exitCode===null){await chrome({action:'close'});await until(()=>child.exitCode!==null,5000);}}catch{child?.kill();}await endpoint.close();await new Promise(r=>server.close(r));await fs.writeFile(path.join(runDir,'report.json'),JSON.stringify(report,null,2));console.log('Report: '+path.join(runDir,'report.json'));}
