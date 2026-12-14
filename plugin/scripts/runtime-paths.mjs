import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, realpathSync } from 'node:fs';
import { access, lstat, mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const manifest = JSON.parse(await readFile(path.join(pluginRoot, 'plugin.json'), 'utf8'));
export const packageName = '@sealad886/camofox-mcp';
export const home = path.resolve(process.env.CAMOFOX_MCP_HOME || (process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'camofox-mcp')
  : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'camofox-mcp')));
const clientRoot = path.join(home, 'client', manifest.version);
const installer = fileURLToPath(import.meta.url);
const installTimeoutMs = 120_000;
const installLock = `${clientRoot}.install-lock`;
const installLog = `${clientRoot}.install.log`;

export function pluginToolchain(env = process.env, executable = process.execPath) {
  const systemDirectories = [...(env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin'];
  if (process.platform === 'darwin' && executable.includes('.app/Contents/')) {
    for (const directory of new Set(systemDirectories.filter(candidate => path.isAbsolute(candidate)))) {
      const node = path.join(directory, 'node');
      try {
        accessSync(path.join(directory, 'npm'), constants.X_OK);
        if (realpathSync(node).includes('.app/Contents/')) continue;
      } catch { continue; }
      const nodeEnv = { ...env, PATH: [directory, env.PATH].filter(Boolean).join(path.delimiter) };
      const result = spawnSync(node, ['--version'], { env: nodeEnv, encoding: 'utf8', timeout: 1000 });
      if (result.status === 0 && Number(/^v(\d+)\./.exec(result.stdout.trim())?.[1]) >= 22) {
        return { node, env: nodeEnv };
      }
    }
  }
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Camofox MCP requires Node.js 22 or newer.');
  return { node: executable, env };
}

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

export async function ensureClient(toolchain = pluginToolchain()) {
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

  await mkdir(path.dirname(clientRoot), { recursive: true, mode: 0o700 });
  const deadline = Date.now() + installTimeoutMs + 10_000;
  for (;;) {
    const entry = await installedClient();
    if (entry) return entry;
    const lock = await lstat(installLock).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!lock || Date.now() - lock.mtimeMs > installTimeoutMs + 5_000) break;
    if (Date.now() >= deadline) throw new Error(`Camofox npm client installation timed out. See ${installLog}.`);
    await delay(200);
  }

  const log = await open(installLog, constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | (constants.O_NOFOLLOW || 0), 0o600);
  try {
    const child = spawn(toolchain.node, [installer, '--install-client'], {
      env: toolchain.env, detached: true, windowsHide: true, stdio: ['ignore', log.fd, log.fd],
    });
    await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
  } finally {
    await log.close();
  }
  const installed = await installedClient();
  if (!installed) throw new Error(`Camofox npm client installation failed. See ${installLog}.`);
  return installed;
}

async function installClient(toolchain) {
  let ownsLock = false;
  try { await mkdir(installLock, { mode: 0o700 }); ownsLock = true; }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  try {
    if (!ownsLock) {
      const deadline = Date.now() + installTimeoutMs + 10_000;
      for (;;) {
        if (await installedClient()) return;
        const lock = await lstat(installLock).catch(error => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (!lock) return installClient(toolchain);
        if (Date.now() - lock.mtimeMs > installTimeoutMs + 5_000) break;
        if (Date.now() >= deadline) throw new Error('Waiting for the Camofox npm client install timed out.');
        await delay(200);
      }
    }
    if (!await installedClient()) await installFromRegistry(toolchain);
  } finally {
    if (ownsLock) await rm(installLock, { recursive: true, force: true });
  }
}

async function installFromRegistry(toolchain) {
  const clients = path.dirname(clientRoot);
  const staging = await mkdtemp(path.join(clients, '.install-'));
  try {
    await writeFile(path.join(staging, 'package.json'), '{"private":true}\n', { flag: 'wx', mode: 0o600 });
    console.error(`Installing Camofox MCP client ${manifest.version} from npm.`);
    const args = [
      'install', '--global=false', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--prefer-offline', '--fetch-retries=0',
      '--registry=https://registry.npmjs.org/', '--@sealad886:registry=https://registry.npmjs.org/',
      '--', `${packageName}@${manifest.version}`,
    ];
    const windows = process.platform === 'win32';
    await new Promise((resolve, reject) => {
      const npm = spawn(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm.cmd', ...args] : args, {
        cwd: staging, env: { ...toolchain.env, npm_config_cache: path.join(clients, '.npm-cache') }, stdio: ['ignore', 'ignore', 'inherit'], timeout: installTimeoutMs, killSignal: 'SIGKILL', windowsHide: true,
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

if (process.argv[1] && path.resolve(process.argv[1]) === installer && process.argv[2] === '--install-client') {
  try { await installClient(pluginToolchain()); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
