import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { createBroker } from '../lib/broker.mjs';
import { createBrowserConnection } from '../lib/connection.mjs';
import { requestAt } from '../lib/client.mjs';

const until=async fn=>{const end=Date.now()+3000;while(Date.now()<end){const value=await fn();if(value)return value;await new Promise(r=>setTimeout(r,10));}throw Error('Connection did not settle');};
async function broker(t){const dir=await mkdtemp(path.join(os.tmpdir(),'emao-auto-'));const b=await createBroker({stateDir:dir,persist:false});t.after(async()=>{await b.close();await rm(dir,{recursive:true,force:true});});return b;}
async function browser(b){
 const id='chromium:'+crypto.randomUUID(),ws=new WebSocket(`ws://127.0.0.1:${b.port}/ws/browser?token=${b.token}`);
 await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
 const ready=new Promise(r=>ws.on('message',raw=>{if(JSON.parse(raw).type==='ready')r();}));
 ws.send(JSON.stringify({type:'hello',browserId:id,name:'Automatic fixture',state:{paused:false}}));await ready;return{id,ws};
}
test('factory is inert and startup connects without a browser command',async t=>{
 const b=await broker(t);let discoveries=0;const connection=createBrowserConnection({discover:async()=>{discoveries++;return b;}});t.after(()=>connection.stop());
 assert.equal(discoveries,0);assert.equal(connection.snapshot().phase,'idle');connection.start();
 const state=await connection.whenReady();assert.equal(state.phase,'connected');assert.deepEqual(state.browsers,[]);assert.equal(discoveries,1);
});
test('late browser, pause, rename and close update the client automatically',async t=>{
 const b=await broker(t);const connection=createBrowserConnection({discover:async()=>b});t.after(()=>connection.stop());connection.start();await connection.whenReady();
 const a=await browser(b);await until(()=>connection.snapshot().browsers.length===1);assert.equal(connection.snapshot().browsers[0].id,a.id);
 a.ws.send(JSON.stringify({type:'state',state:{displayName:'改名后的浏览器',paused:true}}));
 await until(()=>connection.snapshot().browsers[0]?.paused);assert.equal(connection.snapshot().browsers[0].name,'改名后的浏览器');
 a.ws.close();await until(()=>connection.snapshot().browsers.length===0);
});
test('client reconnects to a restarted server without replaying browser actions',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'emao-reconnect-'));let current=await createBroker({stateDir:dir,persist:false});t.after(async()=>{await current.close();await rm(dir,{recursive:true,force:true});});
 const states=[];const connection=createBrowserConnection({discover:async()=>current,retryMs:20,onState:s=>states.push(s.phase)});t.after(()=>connection.stop());connection.start();await connection.whenReady();
 await current.close();await until(()=>states.includes('disconnected'));current=await createBroker({stateDir:dir,persist:false});
 await until(()=>connection.snapshot().phase==='connected');assert.deepEqual(connection.snapshot().browsers,[]);assert.equal(current.pending.size,0);
});
test('session shutdown prevents a delayed discovery from opening a socket',async t=>{
 const b=await broker(t);let release;const connection=createBrowserConnection({discover:()=>new Promise(r=>release=r)});
 connection.start();connection.stop();release(b);await new Promise(r=>setTimeout(r,30));
  const health=await fetch(`http://127.0.0.1:${b.port}/health`,{headers:{Authorization:`Bearer ${b.token}`}}).then(r=>r.json());assert.equal(health.clients,0);assert.equal(connection.snapshot().phase,'stopped');
});
test('multiple clients subscribe independently without replacing one another',async t=>{
 const b=await broker(t);const one=createBrowserConnection({discover:async()=>b}),two=createBrowserConnection({discover:async()=>b});t.after(()=>{one.stop();two.stop();});
 one.start();two.start();await Promise.all([one.whenReady(),two.whenReady()]);const a=await browser(b);
 await until(()=>one.snapshot().browsers.length===1&&two.snapshot().browsers.length===1);one.stop();
 a.ws.send(JSON.stringify({type:'state',state:{paused:true}}));await until(()=>two.snapshot().browsers[0]?.paused);assert.equal(two.snapshot().phase,'connected');
});
test('client subscription cannot register a browser or forge its action result',async t=>{
 const b=await broker(t);const client=new WebSocket(`ws://127.0.0.1:${b.port}/ws/client?token=${b.token}`);t.after(()=>client.close());await new Promise(r=>client.once('open',r));
 client.send(JSON.stringify({type:'hello',browserId:'chromium:'+crypto.randomUUID()}));assert.equal((await requestAt(b,{action:'browsers'})).browsers.length,0);
 const a=await browser(b);a.ws.on('message',raw=>{const m=JSON.parse(raw);if(m.type!=='request')return;client.send(JSON.stringify({type:'result',id:m.id,ok:true,result:{source:'forged'}}));setTimeout(()=>a.ws.send(JSON.stringify({type:'result',id:m.id,ok:true,result:{source:'browser'}})),20);});
 assert.equal((await requestAt(b,{action:'snapshot',browserId:a.id})).source,'browser');
});
test('client subscription rejects an incorrect connection token',async t=>{
 const b=await broker(t),ws=new WebSocket(`ws://127.0.0.1:${b.port}/ws/client?token=wrong`);await assert.rejects(new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);}),/403/);
});
