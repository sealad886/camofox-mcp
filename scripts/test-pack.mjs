#!/usr/bin/env node
import assert from 'node:assert/strict';
import { access, cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'camofox-pack-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
async function run(command, args, options = {}) {
  return exec(command, args, { cwd: root, timeout: 180_000, maxBuffer: 4 * 1024 * 1024, ...options });
}
let transport;
let client;
try {
  const { stdout } = await run(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary]);
  const [packed] = JSON.parse(stdout);
  const names = packed.files.map(file => file.path);
  for (const required of ['src/cli.mjs', 'src/settings.mjs', 'plugin/plugin.json', 'plugin/.codex-plugin/plugin.json', 'plugin/.claude-plugin/plugin.json', 'plugin/.mcp.json', 'plugin/mcp.json', 'plugin/scripts/setup.mjs', 'plugin/scripts/launch.mjs', 'plugin/scripts/runtime-paths.mjs', 'plugin/skills/camofox/SKILL.md', 'docs/api/camofox-1.18.1.openapi.json', 'vendor/CAMOFOX-LICENSE', 'README.md', 'SECURITY.md', 'LICENSE']) assert(names.includes(required), `Packed artifact missing ${required}`);
  for (const name of names) assert(!/(^|\/)(?:\.git|\.agent-sync|\.claude|node_modules|\.env)(?:\/|$)|^skills\/|\.pem$|\.key$/.test(name), `Unexpected private/development artifact: ${name}`);
  const rootPackage = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const runtimeHome = path.join(temporary, 'runtime-home');
  const consumer = path.join(runtimeHome, 'client', rootPackage.version);
  await mkdir(consumer, { recursive: true });
  await writeFile(path.join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  await run(npm, ['install', '--prefix', consumer, '--ignore-scripts', '--no-audit', '--no-fund', path.join(temporary, packed.filename)]);
  const installed = path.join(consumer, 'node_modules', '@sealad886', 'camofox-mcp');
  const pkg = JSON.parse(await readFile(path.join(installed, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@sealad886/camofox-mcp');
  const { stdout: help } = await run(process.execPath, [path.join(installed, 'src', 'cli.mjs'), '--help'], { cwd: consumer });
  for (const command of ['setup', 'serve', 'start', 'status', 'doctor', 'uninstall']) assert(help.includes(command), `CLI help missing ${command}`);
  const require = createRequire(path.join(installed, 'package.json'));
  const { Client } = await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js')).href);
  const { StdioClientTransport } = await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/stdio.js')).href);
  // Extracted plugin launch must discover tools without browser installation or a server.
  const standalone = path.join(temporary, 'standalone-plugin');
  await cp(path.join(installed, 'plugin'), standalone, { recursive: true });
  const env = Object.fromEntries(Object.entries(process.env).filter(([key, value]) => typeof value === 'string' && !key.startsWith('CAMOFOX_')));
  const coldHome = path.join(temporary, 'cold-home');
  const fixtureBin = path.join(temporary, 'fixture-bin');
  const calls = path.join(temporary, 'npm-calls');
  await mkdir(fixtureBin);
  // Supply the already packed consumer at the npm boundary without publishing it.
  const installer = String.raw`const assert = require('node:assert/strict');
const fs = require('node:fs');
assert.deepEqual(process.argv.slice(2), ['install', '--global=false', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--prefer-offline', '--fetch-retries=0', '--registry=https://registry.npmjs.org/', '--@sealad886:registry=https://registry.npmjs.org/', '--', ${JSON.stringify(pkg.name + '@' + pkg.version)}]);
assert.equal(JSON.parse(fs.readFileSync("package.json", "utf8")).private, true);
assert.equal(process.env.npm_config_cache, require('node:path').join(process.env.CAMOFOX_MCP_HOME, 'client', '.npm-cache'));
fs.appendFileSync(${JSON.stringify(calls)}, 'install\n');
if (process.env.FIXTURE_INSTALL_FAIL === '1') process.exit(1);
if (process.env.FIXTURE_INSTALL_DELAY === '1') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
fs.cpSync(${JSON.stringify(path.join(consumer, 'node_modules'))}, 'node_modules', {recursive:true});
console.log('npm fixture output must stay off the MCP transport');
`;
  if (process.platform === 'win32') {
    await writeFile(path.join(fixtureBin, 'npm-fixture.cjs'), installer);
    await writeFile(path.join(fixtureBin, 'npm.cmd'), `@"${process.execPath}" "%~dp0npm-fixture.cjs" %*\r\n`);
  } else {
    await writeFile(path.join(fixtureBin, 'npm'), '#!/usr/bin/env node\n' + installer, { mode: 0o755 });
  }
  const coldEnv = { ...env, PATH: fixtureBin + path.delimiter + process.env.PATH, CAMOFOX_MCP_HOME: coldHome };
  const launchArgs = [path.join(standalone, 'scripts', 'launch.mjs')];
  await assert.rejects(run(process.execPath, launchArgs, { cwd: temporary, env: { ...coldEnv, FIXTURE_INSTALL_FAIL: '1' }, timeout: 10_000 }),
    error => error.code === 1 && /npm.*failed/i.test(error.stderr) && !error.stdout);
  assert.equal(await readFile(calls, 'utf8'), 'install\n');
  assert.deepEqual(await readdir(path.join(coldHome, 'client')), [pkg.version + '.install.log']);
  const previous = path.join(coldHome, 'client', '0.0.0-previous');
  await mkdir(previous);
  await writeFile(path.join(previous, 'previous-install'), 'preserve for rollback');
  env.CAMOFOX_MCP_HOME = runtimeHome;
  // Use the shipped Claude declaration from outside the standalone plugin root.
  const claude = JSON.parse(await readFile(path.join(standalone, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(claude.version, pkg.version, 'Packed Claude version must match its npm runtime');
  const server = claude.mcpServers.camofox;
  const args = server.args.map(value => value.replaceAll('${CLAUDE_PLUGIN_ROOT}', standalone));
  assert(args.every(value => !value.includes('${CLAUDE_PLUGIN_ROOT}')), 'Claude launcher root must resolve');
  transport = new StdioClientTransport({ command: server.command, args, env, stderr: 'pipe' });
  client = new Client({ name: 'packed-consumer-smoke', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport, { timeout: 15_000 });
  const tools = await client.listTools({}, { timeout: 15_000 });
  assert.equal(tools.tools.length, 46);
  assert.equal(client.getServerCapabilities().extensions?.['openai/settings'], undefined);
  await client.close();
  const codex = JSON.parse(await readFile(path.join(standalone, '.mcp.json'), 'utf8')).mcpServers.camofox;
  transport = new StdioClientTransport({ command: codex.command, args: codex.args, cwd: standalone, env: coldEnv, stderr: 'pipe' });
  client = new Client({ name: 'codex-mcp-client', version: '1.0.0' });
  const protocolErrors = [];
  client.onerror = error => protocolErrors.push(error);
  await client.connect(transport, { timeout: 30_000 });
  const { readTool, updateTool } = client.getServerCapabilities().extensions['openai/settings'];
  const initial = await client.callTool({ name: readTool, arguments: {} });
  assert.equal(initial.structuredContent.values.requestTimeoutMs, 45000);
  const saved = await client.callTool({ name: updateTool, arguments: { set: { requestTimeoutMs: 25000, sessionKey: 'packed-check' } } });
  assert.equal(saved.structuredContent.values.requestTimeoutMs, 25000);
  assert.deepEqual(protocolErrors, []);
  const bootstrapped = path.join(coldHome, 'client', pkg.version, 'node_modules', '@sealad886', 'camofox-mcp', 'package.json');
  assert.equal(JSON.parse(await readFile(bootstrapped, 'utf8')).version, pkg.version);
  assert.equal(await readFile(path.join(previous, 'previous-install'), 'utf8'), 'preserve for rollback');
  assert.deepEqual((await readdir(coldHome)).sort(), ['client', 'settings.json']);
  await client.close();
  transport = new StdioClientTransport({ command: process.execPath, args: codex.args, cwd: standalone, env: coldEnv, stderr: 'pipe' });
  client = new Client({ name: 'codex-mcp-client', version: '1.0.0' });
  await client.connect(transport, { timeout: 15_000 });
  const reopened = await client.callTool({ name: readTool, arguments: {} });
  assert.equal(reopened.structuredContent.values.requestTimeoutMs, 25000);
  assert.equal(reopened.structuredContent.values.sessionKey, 'packed-check');
  assert.equal(await readFile(calls, 'utf8'), 'install\ninstall\n', 'Warm startup must not invoke npm');
  if (process.platform !== 'win32') {
    await client.close();
    const interrupted = path.join(temporary, 'interrupted-home');
    const child = spawn(process.execPath, launchArgs, {
      env: { ...coldEnv, CAMOFOX_MCP_HOME: interrupted, FIXTURE_INSTALL_DELAY: '1' },
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    const ended = once(child, 'close');
    try {
      for (let attempt = 0; attempt < 160 && (await readFile(calls, 'utf8')).split('install').length < 4; attempt++) {
        await delay(25);
      }
      assert.equal(await readFile(calls, 'utf8'), 'install\ninstall\ninstall\n');
    } finally {
      child.kill('SIGTERM');
      await ended;
    }
    const manifest = path.join(interrupted, 'client', pkg.version, 'node_modules', '@sealad886', 'camofox-mcp', 'package.json');
    for (let attempt = 0; attempt < 200; attempt++) {
      if (await access(manifest).then(() => true, () => false)) break;
      await delay(25);
    }
    assert.equal(JSON.parse(await readFile(manifest, 'utf8')).version, pkg.version);
  }
  console.log(`Packed ${names.length} files; CLI help, client install failure and retry, warm launch, ${tools.tools.length} browser tools, and settings persistence passed without a browser.`);
} finally {
  await client?.close();
  await transport?.close();
  await rm(temporary, { recursive: true, force: true });
}
