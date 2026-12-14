#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { checkNode, ensureClient } from './runtime-paths.mjs';

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env: process.env, shell: false });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`${command} failed (${signal || code}).`)));
  });
}

try {
  checkNode();
  const entry = await ensureClient();
  await run(process.execPath, [entry, 'setup', ...process.argv.slice(2)]);
} catch (error) {
  console.error(`Camofox setup failed: ${error.message}`);
  process.exitCode = 1;
}
