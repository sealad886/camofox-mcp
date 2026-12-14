import { spawn } from 'node:child_process';
import { access, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const manifest = JSON.parse(await readFile(path.join(pluginRoot, 'plugin.json'), 'utf8'));
export const packageName = '@sealad886/camofox-mcp';
export const home = path.resolve(process.env.CAMOFOX_MCP_HOME || (process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'camofox-mcp')
  : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'camofox-mcp')));
const clientRoot = path.join(home, 'client', manifest.version);

export async function sourceEntry() {
  const root = path.resolve(pluginRoot, '..');
  try {
    const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
    if (pkg.name !== packageName || pkg.version !== manifest.version) return null;
    await access(path.join(root, 'node_modules', '@modelcontextprotocol', 'sdk', 'package.json'));
    const entry = path.join(root, 'src', 'cli.mjs');
    await access(entry);
    return entry;
  } catch { return null; }
}

async function installedClient(directory = clientRoot) {
  const packageRoot = path.join(directory, 'node_modules', packageName);
  try {
    const pkg = JSON.parse(await readFile(path.join(packageRoot, 'package.json'), 'utf8'));
    if (pkg.name !== packageName || pkg.version !== manifest.version) return null;
    const entry = path.join(packageRoot, 'src', 'cli.mjs');
    await access(entry);
    return entry;
  } catch { return null; }
}

export async function ensureClient() {
  const entry = await sourceEntry() || await installedClient();
  if (entry) return entry;
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(manifest.version)) {
    throw new Error('Camofox plugin has an invalid version.');
  }

  const target = await lstat(clientRoot).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (target) {
    const existing = await installedClient();
    if (existing) return existing;
    throw new Error(`Camofox MCP client directory is incomplete: ${clientRoot}. Move it aside and reconnect MCP.`);
  }

  const clients = path.dirname(clientRoot);
  await mkdir(clients, { recursive: true, mode: 0o700 });
  const staging = await mkdtemp(path.join(clients, '.install-'));
  try {
    await writeFile(path.join(staging, 'package.json'), '{"private":true}\n', { flag: 'wx', mode: 0o600 });
    console.error(`Installing Camofox MCP client ${manifest.version} from npm.`);
    const args = [
      'install', '--global=false', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--fetch-retries=0',
      '--registry=https://registry.npmjs.org/', '--@sealad886:registry=https://registry.npmjs.org/',
      '--', `${packageName}@${manifest.version}`,
    ];
    const windows = process.platform === 'win32';
    await new Promise((resolve, reject) => {
      const npm = spawn(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm.cmd', ...args] : args, {
        cwd: staging, stdio: ['ignore', 'ignore', 'inherit'], timeout: 25_000, killSignal: 'SIGKILL', windowsHide: true,
      });
      let interrupted;
      const stop = signal => {
        interrupted = signal;
        npm.kill(signal);
      };
      for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
      npm.once('error', error => reject(new Error(`Could not start npm for Camofox: ${error.message}`)));
      npm.once('close', (code, signal) => {
        for (const signal of ['SIGINT', 'SIGTERM']) process.off(signal, stop);
        if (code === 0 && !interrupted) resolve();
        else reject(new Error(`npm failed to install Camofox MCP ${manifest.version} (${interrupted || signal || code}).`));
      });
    });
    const stagedEntry = await installedClient(staging);
    if (!stagedEntry) throw new Error('npm did not install the Camofox version required by the plugin.');

    try {
      await rename(staging, clientRoot);
    } catch (error) {
      // A concurrent launcher may already have published this exact version.
      const existing = await installedClient();
      if (!existing) throw error;
      return existing;
    }
    return path.join(clientRoot, path.relative(staging, stagedEntry));
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export function checkNode() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Camofox MCP requires Node.js 22 or newer.');
}
