import path from 'node:path';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ROOT } from '../lib/paths.mjs';

export async function connectMcp(stateDir, { name = 'Emao test client', defaultBrowser = '', cli = false, stateDirArg = cli } = {}) {
  const client = new Client({ name, version: '1.0.0' });
  const args = cli ? [path.join(ROOT, 'bin', 'emao-browser.mjs'), 'mcp'] : [path.join(ROOT, 'bin', 'mcp-server.mjs')];
  if (stateDirArg) args.push('--state-dir', stateDir);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args,
    env: { EMAO_BROWSER_STATE_DIR: stateDirArg ? path.join(stateDir, 'unused-env-override') : stateDir,
      EMAO_BROWSER_DEFAULT_BROWSER: defaultBrowser },
    stderr: 'pipe',
  });
  let stderr = '';
  transport.stderr.on('data', chunk => { stderr += chunk; });
  try { await client.connect(transport); }
  catch (error) { await client.close(); throw Error(stderr || error.message, { cause: error }); }

  return {
    client,
    stderr: () => stderr,
    call: (args, options) => client.callTool({ name: 'emao_browser', arguments: args }, undefined, options),
  };
}

export async function verifyMcpPage({ stateDir, browserId, pageId }) {
  const { client, call } = await connectMcp(stateDir);
  async function tool(args) {
    const reply = await call(args);
    assert.ok(!reply.isError, reply.content[0].text);
    return reply;
  }
  try {
    assert.ok((await tool({ action: 'browsers' })).structuredContent.browsers.some(browser => browser.id === browserId));
    assert.equal((await tool({ action: 'bind', browserId })).structuredContent.id, browserId);
    assert.ok((await tool({ action: 'list_pages' })).structuredContent.pages.some(page => page.id === pageId));
    const snapshot = (await tool({ action: 'snapshot', pageId })).structuredContent;
    const title = snapshot.controls.find(control => control.name === '标题');
    const save = snapshot.controls.find(control => control.name === '保存草稿');
    assert.ok(title?.ref && save?.ref);
    await tool({ action: 'fill', pageId, ref: title.ref, revision: snapshot.revision, text: 'Emao Browser MCP' });
    await tool({ action: 'click', pageId, ref: save.ref, revision: snapshot.revision });
    const screenshot = await tool({ action: 'screenshot', pageId });
    assert.ok(screenshot.content.some(item => item.type === 'image' && item.mimeType === 'image/png' && item.data.length > 0));
  } finally { await client.close(); }
}
