import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { createBroker } from '../lib/broker.mjs';
import { requestAt } from '../lib/client.mjs';

async function setup(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'emao-browser-unit-'));
  const broker = await createBroker({ stateDir: dir, persist: false });
  t.after(async () => { await broker.close(); await rm(dir, { recursive: true, force: true }); });
  return { broker, dir };
}
async function adapter(b, onRequest = a => ({ action: a.action }), id = `chromium:${crypto.randomUUID()}`) {
  const socket = new WebSocket(`ws://127.0.0.1:${b.port}/ws/browser?token=${b.token}`);
  await new Promise((r,j) => { socket.once('open',r);socket.once('error',j); });
  const ready = new Promise(r => socket.on('message', raw => { const m=JSON.parse(raw); if(m.type==='ready')r(); }));
  socket.on('message', async raw => { const m=JSON.parse(raw); if(m.type==='request'){ const result = await onRequest(m.args,m,socket);if(result!==undefined&&socket.readyState===1)socket.send(JSON.stringify({type:'result',id:m.id,ok:true,result})); } });
  socket.send(JSON.stringify({type:'hello',browserId:id,name:'fixture',state:{paused:false}}));await ready;return {id,socket};
}
test('authentication rejects HTTP and WebSocket requests from unrelated pages',async t=>{
  const {broker:b}=await setup(t);
  const response=await fetch(`http://127.0.0.1:${b.port}/health`);assert.equal(response.status,403);
  const cross=await fetch(`http://127.0.0.1:${b.port}/health`,{headers:{Authorization:`Bearer ${b.token}`,Origin:'https://example.com'}});assert.equal(cross.status,403);
  const ws=new WebSocket(`ws://127.0.0.1:${b.port}/ws/browser?token=wrong`);await assert.rejects(new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)}),/403/);
  const health = await fetch(`http://127.0.0.1:${b.port}/health`, { headers: { Authorization: `Bearer ${b.token}` } }).then(r => r.json());
  assert.equal(health.service, 'emao-browser');
  assert.deepEqual(health.features, ['client-autoconnect']);
});
test('browser selection is explicit when multiple browsers are connected',async t=>{
  const {broker:b}=await setup(t);const a=await adapter(b),c=await adapter(b);
  assert.equal((await requestAt(b,{action:'browsers'})).browsers.length,2);
  await assert.rejects(requestAt(b,{action:'list_pages'}),/多个浏览器/);
  assert.equal((await requestAt(b,{action:'snapshot',browserId:a.id})).browserId,a.id);
  c.socket.close();
});
test('per-browser requests are serial and cancelled queued writes never dispatch',async t=>{
  const {broker:b}=await setup(t);let release;const seen=[];
  await adapter(b,async a=>{seen.push(a.action);if(a.action==='first')await new Promise(r=>release=r);return {done:true};});
  const first=requestAt(b,{action:'first'});while(!release)await new Promise(r=>setTimeout(r,5));
  const controller=new AbortController();const cancelled=requestAt(b,{action:'write'},controller.signal);const rejection=assert.rejects(cancelled);await new Promise(r=>setTimeout(r,20));controller.abort();await rejection;
  const last=requestAt(b,{action:'last'});await new Promise(r=>setTimeout(r,20));release();await first;await last;
  assert.deepEqual(seen,['first','last']);assert.equal(b.pending.size,0);
});
test('sidebar takeover interrupts an in-flight batch and preserves another task in the queue', { timeout: 5000 }, async t => {
  const { broker } = await setup(t);
  const begun = Promise.withResolvers(), seen = [];
  const browser = await adapter(broker, args => {
    seen.push(args.action);
    if (args.action === 'wait') { begun.resolve(); return; }
    return { ok: true };
  });
  const scope = { browserId: browser.id, sessionId: 'chat', taskId: 'reading' };
  const batch = broker.perform({ ...scope, action: 'batch', steps: [{ action: 'wait' }, { action: 'click', x: 1, y: 1 }] });
  const stopped = assert.rejects(batch, { code: 'BATCH_CANCELLED' });
  await begun.promise;
  const other = broker.perform({ ...scope, taskId: 'second', action: 'snapshot' });
  await broker.perform({ ...scope, action: 'task_pause', paused: true });
  await Promise.all([stopped, other]);
  assert.deepEqual(seen, ['wait', 'snapshot', 'task_pause']);
  assert.equal(broker.pending.size, 0);
});
test('disconnect rejects in-flight work and reconnect never replays it',async t=>{
  const {broker:b}=await setup(t);let sent;const a=await adapter(b,(_args,m,ws)=>{sent=m.id;ws.close();});
  await assert.rejects(requestAt(b,{action:'click',browserId:a.id}),/中断/);assert.ok(sent);assert.equal(b.pending.size,0);
  let replayed=0;await adapter(b,()=>{replayed++;return {};});assert.equal(replayed,0);
});
test('screenshot and downloaded files refuse to overwrite existing local files',async t=>{
  const {broker:b,dir}=await setup(t);const file=path.join(dir,'shot.png');await writeFile(file,'keep');
  await adapter(b,()=>({data:Buffer.from('image').toString('base64'),width:1,height:1}));
  await assert.rejects(requestAt(b,{action:'screenshot',saveAs:file}),/exist/i);assert.equal(await readFile(file,'utf8'),'keep');
});
test('large upload rejection occurs before browser dispatch',async t=>{
  const {broker:b,dir}=await setup(t);let calls=0;await adapter(b,()=>{calls++;return {};});
  const file=path.join(dir,'large');await writeFile(file,Buffer.alloc(16*1024*1024+1));
  await assert.rejects(requestAt(b,{action:'upload',files:[file]}),/16 MiB/);assert.equal(calls,0);
});
test('upload preserves MIME type, Unicode filename and file bytes',async t=>{
  const {broker:b,dir}=await setup(t);let received;await adapter(b,a=>{received=a;return {uploaded:a.files.length};});
  const file=path.join(dir,'图片.PNG');await writeFile(file,Buffer.from([1,2,3]));
  await requestAt(b,{action:'upload',files:[file]});assert.equal(received.files[0].type,'image/png');assert.equal(received.files[0].name,'图片.PNG');assert.equal(received.files[0].data,'AQID');
});
test('Firefox identities register and Gecko accepts only input uploads', async t => {
  const { broker, dir } = await setup(t);
  const firefoxId = `firefox:${crypto.randomUUID()}:Container_42`;
  const camoufoxId = 'camoufox:legacy-instance:default';
  const received = [];
  for (const id of [firefoxId, camoufoxId]) {
    await adapter(broker, args => { received.push(args); return { uploaded: true }; }, id);
  }
  const { browsers } = await requestAt(broker, { action: 'browsers' });
  assert.deepEqual(browsers.map(({ id, adapter }) => [id, adapter]), [[firefoxId, 'firefox'], [camoufoxId, 'camoufox']]);
  const file = path.join(dir, '附件.txt');
  await writeFile(file, 'fixture');
  const upload = { action: 'upload', browserId: firefoxId, files: [file] };
  for (const mode of ['cdp', 'drop']) {
    await assert.rejects(requestAt(broker, { ...upload, mode }), /Firefox 上传仅支持 input 模式/);
    await assert.rejects(requestAt(broker, { ...upload, mode, browserId: camoufoxId }), /Camoufox 上传仅支持 input 模式/);
  }
  assert.equal(received.length, 0);
  await requestAt(broker, upload);
  await requestAt(broker, { ...upload, mode: 'input' });
  assert.deepEqual(received.map(args => args.mode), [undefined, 'input']);
  assert.deepEqual(received[1].filesData, [{ name: '附件.txt', localPath: file, mimeType: 'text/plain', data: 'Zml4dHVyZQ==' }]);
});
test('Firefox registration rejects invalid instance and identity IDs', async t => {
  const { broker } = await setup(t);
  for (const id of ['firefox:short:default', `firefox:${crypto.randomUUID()}:bad/name`, `firefox:${crypto.randomUUID()}:${'a'.repeat(49)}`]) {
    const socket = new WebSocket(`ws://127.0.0.1:${broker.port}/ws/browser?token=${broker.token}`);
    const closed = new Promise((resolve, reject) => { socket.once('close', resolve); socket.once('error', reject); });
    socket.once('open', () => socket.send(JSON.stringify({ type: 'hello', browserId: id })));
    assert.equal(await closed, 1008);
  }
  assert.deepEqual((await requestAt(broker, { action: 'browsers' })).browsers, []);
});
test('identity rename updates its display name while preserving the browser ID',async t=>{
  const {broker:b}=await setup(t);const a=await adapter(b);
  a.socket.send(JSON.stringify({type:'state',state:{identity:'same',displayName:'新的身份名称',paused:false}}));
  let value;for(let n=0;n<20;n++){value=(await requestAt(b,{action:'browsers'})).browsers[0];if(value.name==='新的身份名称')break;await new Promise(r=>setTimeout(r,5));}
  assert.equal(value.id,a.id);assert.equal(value.name,'新的身份名称');
});
test('spend confirmations expire after 60 seconds and coordinate spending requires confirmation', async t => {
  const { broker } = await setup(t);
  t.mock.timers.enable({ apis: ['Date'], now: new Date() });
  let dispatched = 0;
  await adapter(broker, () => { dispatched++; return { clicked: true }; });
  const click = { action: 'click', pageId: 'page', x: 12, y: 18, spend: true };
  const { confirmId, targetName } = await requestAt(broker, click);
  assert.equal(targetName, '坐标点击');
  t.mock.timers.tick(60000);
  await assert.rejects(requestAt(broker, { ...click, confirmId }), { code: 'CONFIRM_EXPIRED' });
  assert.equal(dispatched, 0);
});
