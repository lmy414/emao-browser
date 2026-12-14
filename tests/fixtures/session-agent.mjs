// A deterministic stdio peer. No network, credentials, model, or user history.
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
const pending = new Map();
const state = 'fixture-history.json';
const rows = JSON.parse(await readFile(state, 'utf8').catch(() => '{}'));
const notify = (sessionId, update) => send({ method: 'session/update', params: { sessionId, update } });
const chunk = (kind, text) => ({ sessionUpdate: `${kind}_message_chunk`, content: { type: 'text', text } });
const modelOptions = ['local', 'alternate'].map(value => ({ value, name: `Fixture / ${value}` }));
const select = (id, category, values) => ({ id, category, name: id, type: 'select', currentValue: values[0],
  options: values.map(value => ({ value, name: value })) });
const models = [{ ...select('model', 'model', ['local']), options: modelOptions },
  select('effort', 'thought_level', ['default', 'low', 'high']), select('mode', 'mode', ['build', 'plan'])];
let busy = false;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params = {}, result } = JSON.parse(line);
  const { sessionId } = params;
  const ok = value => send({ id, result: value });
  if (method === 'initialize') {
    ok({ protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, sessionCapabilities: { list: {} } }, authMethods: [] });
  } else if (method === 'session/new') {
    if (!params.mcpServers.some(m => m.name === 'emao-browser' && m.env.some(e => e.name === 'EMAO_AGENT_SESSION_ID'))) {
      send({ id, error: { code: -32602, message: 'missing browser MCP' } }); continue;
    }
    const key = randomUUID();
    rows[key] = [];
    ok({ sessionId: key, configOptions: models });
  } else if (method === 'session/list') {
    ok({ sessions: Object.keys(rows).map(sessionId => ({ sessionId, title: 'Fixture', cwd: process.cwd() })) });
  } else if (method === 'session/load') {
    if (!rows[sessionId]) { send({ id, error: { code: -32002, message: 'unknown session' } }); continue; }
    for (const update of rows[sessionId]) notify(sessionId, update);
    ok({ configOptions: models });
  } else if (method === 'session/set_config_option') {
    const option = models.find(o => o.id === params.configId);
    if (!option?.options.some(o => o.value === params.value)) { send({ id, error: { code: -32602, message: 'invalid option' } }); continue; }
    option.currentValue = params.value;
    if (option.id === 'model') models[1] = select('effort', 'thought_level', ['default', 'low', params.value === 'alternate' ? 'medium' : 'high']);
    ok({ configOptions: models });
  } else if (method === 'session/prompt') {
    if (busy) { send({ id, error: { code: -32600, message: 'already busy' } }); continue; }
    busy = true;
    const text = params.prompt[0].text;
    rows[sessionId].push(chunk('user', text));
    const finish = async answer => {
      const update = chunk('agent', answer);
      rows[sessionId].push(update);
      await writeFile(state, JSON.stringify(rows));
      notify(sessionId, update);
      busy = false;
      ok({ stopReason: 'end_turn' });
    };
    if (text === 'permission') {
      const token = randomUUID();
      pending.set(token, finish);
      send({ id: token, method: 'session/request_permission', params: { sessionId, toolCall: { toolCallId: token, title: 'Fixture approval' },
        options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow once' }, { optionId: 'deny', kind: 'reject_once', name: 'Reject' }] } });
    } else if (text === 'render') {
      for (const update of [
        { sessionUpdate: 'tool_call', toolCallId: 'lookup-1', title: 'execute', kind: 'execute', status: 'in_progress',
          rawInput: { code: `return await tools['emao-browser'].emao_browser({action:'snapshot',pageId:'fixture-page'})` } },
        { sessionUpdate: 'tool_call_update', toolCallId: 'lookup-1', status: 'completed', rawOutput: { result: 'fixture-receipt' } },
      ]) { rows[sessionId].push(update); notify(sessionId, update); }
      await finish('## 流量变化\n\n| 页面 | 访问 |\n| --- | ---: |\n| 文档 | 920 |\n\n- [x] 已核对\n  - 子项\n\n~~旧值~~\n\n```js\nconst foo_bar = 42;\n```\n\n[不安全](javascript:alert%281%29) <img src=x onerror=alert(1)>');
    } else if (text === 'long') await finish('BEGIN_OF_ANSWER\n\n' + '长'.repeat(20100) + '\n\nEND_OF_ANSWER');
    else await finish(`reply ${rows[sessionId].length}: ${text} (${params.prompt.length} blocks)`);
  } else if (!method && pending.has(id)) {
    await pending.get(id)(`choice: ${result.outcome.optionId || 'cancelled'}`);
    pending.delete(id);
  } else if (id !== undefined) send({ id, error: { code: -32601, message: 'not implemented' } });
}
