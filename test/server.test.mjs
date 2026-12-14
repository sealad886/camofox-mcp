import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createBrowserServer } from '../src/server.mjs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.mjs';
import { loadSavedSettings, settingsEnvironment } from '../src/settings.mjs';

test('real MCP client discovers all tools without starting or installing runtime', async t => {
  let starts = 0;
  const app = createBrowserServer({ userId: 'task', sessionKey: 'default' }, { settingsEnv: {}, runtimeFactory: async () => { starts++; throw new Error('not set up'); } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await app.server.connect(serverTransport); await client.connect(clientTransport);
  t.after(async () => { await client.close(); await app.close(); });
  assert.equal((await client.listTools()).tools.length, 46); assert.equal(starts, 0);
  assert.equal(client.getServerCapabilities().extensions?.['openai/settings'], undefined);
  assert((await client.callTool({ name: 'camofox_update_settings', arguments: { set: { requestTimeoutMs: 1 } } })).isError);
  assert.equal(starts, 0);
  const invalid = await client.callTool({ name: 'camofox_list_tabs', arguments: { userId: 'other' } });
  assert(invalid.isError); assert.equal(starts, 0);
  const result = await client.callTool({ name: 'camofox_health', arguments: {} });
  assert(result.isError); assert.match(result.content[0].text, /not set up/); assert.equal(starts, 1);
});

test('MCP closure cleans up owned runtime exactly once', async () => {
  let closed = 0;
  const app = createBrowserServer({ userId: 'task', sessionKey: 'default', requestTimeoutMs: 50 }, { runtimeFactory: async () => ({ baseUrl: 'http://127.0.0.1:1', owned: true, close: async () => { closed++; } }) });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await app.server.connect(st); await client.connect(ct);
  await client.callTool({ name: 'camofox_health', arguments: {} });
  await client.close(); await app.close(); await app.close();
  assert.equal(closed, 1);
});


test('plugin settings are app-only, validated, and loaded by the next connection', async t => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'camofox-settings-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const env = { CAMOFOX_MCP_HOME: home, CAMOFOX_MCP_MAX_TABS_GLOBAL: '42', CAMOFOX_ACCESS_KEY: 'synthetic-key' };
  const config = loadConfig(env);
  const app = createBrowserServer(config, {
    settingsEnv: env,
    runtimeFactory: async () => { throw new Error('Settings must not start the browser'); },
  });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'settings-test', version: '1' }, {
    capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
  });
  await app.server.connect(st); await client.connect(ct);
  t.after(() => client.close());
  const { readTool, updateTool } = client.getServerCapabilities().extensions['openai/settings'];
  const tools = (await client.listTools()).tools;
  assert.equal(tools.length, 48);
  for (const name of [readTool, updateTool]) {
    assert.deepEqual(tools.find(tool => tool.name === name)._meta.ui.visibility, ['app']);
  }
  const read = () => client.callTool({ name: readTool, arguments: {} });
  const update = set => client.callTool({ name: updateTool, arguments: { set } });
  const original = await read();
  assert.equal(original.structuredContent.values.requestTimeoutMs, 45000);
  assert(!Object.hasOwn(original.structuredContent.schema.properties, 'maxTabsGlobal'));
  assert(!JSON.stringify(original).includes('synthetic-key'));
  assert.deepEqual(loadSavedSettings(home), {});
  const file = path.join(home, 'settings.json');
  await assert.rejects(stat(file), { code: 'ENOENT' });
  const saved = await update({ requestTimeoutMs: 20000 });
  assert.equal(saved.structuredContent.values.requestTimeoutMs, 20000);
  await update({ maxTabsPerSession: 5 });
  assert.equal((await read()).structuredContent.values.requestTimeoutMs, 20000);
  const before = await readFile(file, 'utf8');
  for (const set of [{ requestTimeoutMs: -1 }, { maxTabsGlobal: 2 }, { accessKey: 'synthetic-key' }]) {
    const invalid = await update(set);
    assert(invalid.isError);
    assert(!JSON.stringify(invalid).includes('synthetic-key'));
  }
  assert.equal(await readFile(file, 'utf8'), before);
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
  const next = loadConfig(settingsEnvironment(env, loadSavedSettings(home)));
  assert.equal(config.requestTimeoutMs, 45000);
  assert.equal(next.requestTimeoutMs, 20000);
  assert.equal(next.maxTabsPerSession, 5);
  assert.equal(next.maxTabsGlobal, 42);
  assert.equal(loadConfig(settingsEnvironment({ ...env, CAMOFOX_MCP_REQUEST_TIMEOUT_MS: '32000' }, loadSavedSettings(home))).requestTimeoutMs, 32000);
});
