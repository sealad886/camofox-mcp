import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
const cli = new URL('../src/cli.mjs', import.meta.url);
test('CLI help/version work without browser setup', () => {
  const help = spawnSync(process.execPath, [cli.pathname, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0); assert.match(help.stdout, /setup/); assert.match(help.stdout, /serve/);
  const version = spawnSync(process.execPath, [cli.pathname, '--version'], { encoding: 'utf8' });
  assert.equal(version.status, 0); assert.equal(version.stdout.trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
});
test('CLI rejects unknown commands and options without changing runtime', () => {
  for (const args of [['unknown'], ['setup', '--unknown']]) {
    const child = spawnSync(process.execPath, [cli.pathname, ...args], { encoding: 'utf8' });
    assert.equal(child.status, 1); assert.match(child.stderr, /Unknown/);
  }
});


test('CLI recovery commands work even if the saved settings are invalid', t => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'camofox-settings-recovery-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(path.join(home, 'settings.json'), '{invalid', { mode: 0o600 });
  const options = { encoding: 'utf8', env: { PATH: process.env.PATH, CAMOFOX_MCP_HOME: home } };
  const stop = spawnSync(process.execPath, [cli.pathname, 'stop'], options);
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(JSON.parse(stop.stdout).status, 'stopped');
  const status = spawnSync(process.execPath, [cli.pathname, 'status'], options);
  assert.equal(status.status, 0, status.stderr);
  const serve = spawnSync(process.execPath, [cli.pathname, 'serve'], options);
  assert.equal(serve.status, 1);
  assert.match(serve.stderr, /settings.json is invalid/);
});
