import { randomUUID } from 'node:crypto';
import {
  closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync,
  readSync, renameSync, rmdirSync, rmSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import { loadConfig, runtimeLimits } from './config.mjs';

const fields = {
  sessionKey: ['CAMOFOX_SESSION_KEY', {
    type: 'string', title: 'Session group', maxLength: 128, pattern: '^[^\\x00-\\x1f\\x7f]*$',
    description: 'Groups tabs within your configured browser profile. Leave blank to use the default group.',
  }],
  ...Object.fromEntries(Object.entries(runtimeLimits).map(([key, [name, , maximum, title]]) =>
    [key, [name, { type: 'integer', title, minimum: 1, maximum }]])),
};

const fieldSchema = properties => ({ type: 'object', properties, additionalProperties: false });
const schemaFor = keys => fieldSchema(Object.fromEntries(keys.map(key => [key, fields[key][1]])));
const validateSaved = new Ajv().compile(schemaFor(Object.keys(fields)));
const filePath = home => path.join(home, 'settings.json');
const maxSettingsBytes = 8192;

function assertPrivateHome(home) {
  const stat = lstatSync(home);
  if (!stat.isDirectory() || (process.getuid && (stat.uid !== process.getuid() || stat.mode & 0o022))) {
    throw new Error('Camofox settings require a user-owned data directory.');
  }
}

export function loadSavedSettings(home) {
  let input, content;
  try {
    input = openSync(filePath(home), constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
    assertPrivateHome(home);
    const stat = fstatSync(input);
    if (!stat.isFile() || stat.size > maxSettingsBytes || (process.getuid && (stat.uid !== process.getuid() || stat.mode & 0o077))) {
      throw new Error('Camofox settings.json must be a private, user-owned settings file.');
    }
    const buffer = Buffer.alloc(maxSettingsBytes + 1);
    const size = readSync(input, buffer);
    if (size > maxSettingsBytes) throw new Error('Camofox settings.json exceeds its size limit.');
    content = buffer.toString('utf8', 0, size);
  }
  catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  } finally {
    if (input !== undefined) closeSync(input);
  }
  try {
    const saved = JSON.parse(content);
    if (validateSaved(saved)) return saved;
  } catch {
    // Parsing errors can quote file contents.
  }
  throw new Error('Camofox settings.json is invalid. Correct or move it before reconnecting Camofox.');
}

export function settingsEnvironment(env, saved) {
  const effective = { ...env };
  for (const [key, value] of Object.entries(saved)) {
    const [name] = fields[key];
    if (!env[name]) effective[name] = String(value);
  }
  return effective;
}

function saveSettings(home, patch) {
  const target = filePath(home);
  const lock = path.join(home, '.settings-lock');
  const temp = path.join(home, `.settings-${randomUUID()}.tmp`);
  mkdirSync(home, { recursive: true, mode: 0o700 });
  assertPrivateHome(home);
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('Camofox settings are locked. Retry after the other save finishes. If a save was interrupted, verify none is active before removing .settings-lock from the Camofox data directory.');
    throw error;
  }
  try {
    const saved = { ...loadSavedSettings(home), ...patch };
    writeFileSync(temp, JSON.stringify(saved, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(temp, target);
    return saved;
  } finally {
    rmSync(temp, { force: true });
    rmdirSync(lock);
  }
}

const capability = { readTool: 'camofox_read_settings', updateTool: 'camofox_update_settings' };
const appOnly = { ui: { visibility: ['app'] } };
const makeGroup = (title, keys) => ({
  kind: 'group', title, items: keys.map(property => ({ kind: 'property', property })),
});

export function createSettingsTools(home, env) {
  const editable = Object.keys(fields).filter(key => !env[fields[key][0]]);
  const schema = schemaFor(editable);
  const groups = [
    makeGroup('MCP session · Reconnect after saving', ['sessionKey', 'requestTimeoutMs', 'maxResponseBytes', 'maxArtifactBytes', 'maxArtifacts', 'maxArtifactTotalBytes']),
    makeGroup('Managed browser · Applies on browser restart', ['startupTimeoutMs', 'maxSessions', 'maxTabsPerSession', 'maxTabsGlobal']),
  ].map(group => ({ ...group, items: group.items.filter(item => editable.includes(item.property)) }))
    .filter(group => group.items.length);
  const readInput = fieldSchema({});
  const updateInput = {
    ...fieldSchema({ set: { ...schema, minProperties: 1 } }),
    required: ['set'],
  };
  const ajv = new Ajv();
  const validateRead = ajv.compile(readInput);
  const validateUpdate = ajv.compile(updateInput);
  const tools = [
    {
      name: capability.readTool, title: 'Read Camofox settings', description: 'Read the settings available in the plugin.',
      inputSchema: readInput, _meta: appOnly,
      annotations: { readOnlyHint: true, openWorldHint: false },
      outputSchema: {
        ...fieldSchema({ schema: { type: 'object' }, values: { type: 'object' }, layout: { type: 'array', items: { type: 'object' } } }),
        required: ['schema', 'values'],
      },
    },
    {
      name: capability.updateTool, title: 'Save Camofox settings', description: 'Save the selected settings for future Camofox connections.',
      inputSchema: updateInput, _meta: appOnly,
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      outputSchema: { ...fieldSchema({ values: { type: 'object' } }), required: ['values'] },
    },
  ];
  function values(saved) {
    const effective = loadConfig(settingsEnvironment(env, saved));
    return Object.fromEntries(editable.map(key => [key, effective[key]]));
  }
  return {
    capability, tools,
    handles: name => name === capability.readTool || name === capability.updateTool,
    call(name, args) {
      if (name === capability.readTool && validateRead(args)) {
        return { content: [], structuredContent: { schema, values: values(loadSavedSettings(home)), layout: groups } };
      }
      if (name === capability.updateTool && validateUpdate(args)) {
        return { content: [], structuredContent: { values: values(saveSettings(home, args.set)) } };
      }
      return { isError: true, content: [{ type: 'text', text: 'Choose valid values for the editable Camofox settings.' }] };
    },
  };
}
