import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pluginToolchain } from '../plugin/scripts/runtime-paths.mjs';

test('an ordinary Node launch keeps its executable and environment', () => {
  const env = { PATH: '/usr/bin:/bin' };
  assert.deepEqual(pluginToolchain(env, '/usr/local/bin/node'), { node: '/usr/local/bin/node', env });
});

test('a macOS app launch selects an external Node and npm together', { skip: process.platform !== 'darwin' }, async t => {
  const bin = await mkdtemp(path.join(os.tmpdir(), 'camofox-node-bin-'));
  t.after(() => rm(bin, { recursive: true, force: true }));
  await symlink(process.execPath, path.join(bin, 'node'));
  await writeFile(path.join(bin, 'npm'), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
  const env = { PATH: [bin, '/usr/bin', '/bin'].join(path.delimiter) };
  const toolchain = pluginToolchain(env, '/Applications/Example.app/Contents/Resources/node');
  assert.equal(toolchain.node, path.join(bin, 'node'));
  assert.equal(toolchain.env.PATH.split(path.delimiter)[0], bin);
});
