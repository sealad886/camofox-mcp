#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { ensureClient, pluginToolchain } from './runtime-paths.mjs';

try {
  const toolchain = pluginToolchain();
  const entry = await ensureClient(toolchain);
  const child = spawn(toolchain.node, [entry, 'serve', '--provision', ...process.argv.slice(2)], { stdio: 'inherit', env: toolchain.env });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.once('error', error => { console.error(`Camofox MCP launch failed: ${error.message}`); process.exitCode = 1; });
  child.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
