#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { ensureClient, pluginToolchain } from './runtime-paths.mjs';

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env, shell: false });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`${command} failed (${signal || code}).`)));
  });
}

try {
  const toolchain = pluginToolchain();
  const entry = await ensureClient(toolchain);
  await run(toolchain.node, [entry, 'setup', ...process.argv.slice(2)], toolchain.env);
} catch (error) {
  console.error(`Camofox setup failed: ${error.message}`);
  process.exitCode = 1;
}
