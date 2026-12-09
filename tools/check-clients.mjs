// Exercise the distributed commands directly. Desktop approvals are a separate host step.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] ? path.resolve(process.argv[2]) : fileURLToPath(new URL('../', import.meta.url));
const scripts = path.join(root, 'plugins/recite/scripts');
const base = path.join(root, '.recite-examples');
mkdirSync(base, { recursive: true });
const shared = mkdtempSync(path.join(base, 'shared project '));
const cloudTest = mkdtempSync(path.join(base, 'cloud project '));
const task = 'Find a particle portal for a game';
function run(command, args, input) {
  const result = spawnSync(command, args, { input, encoding: 'utf8', windowsHide: true, timeout: 20000,
    env: { ...process.env, RECITE_CONSOLE_URL: '', RECITE_PROJECT_ROOT: args.includes('--catalog-only') ? shared : '', RECITE_BLENDER_PATH: '' } });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function settings(host, project) {
  const binding = project ? ['--project-root', project] : [];
  if (host === 'claude-code' || host === 'claude-desktop') {
    const plugin = path.dirname(scripts);
    const desktop = host === 'claude-desktop';
    const manifest = JSON.parse(readFileSync(path.join(plugin, desktop ? 'desktop/manifest.json' : '.claude-plugin/plugin.json'), 'utf8'));
    const entry = desktop ? manifest.server.mcp_config : manifest.mcpServers.recite;
    const args = entry.args.map(arg => arg.replace(desktop ? '${__dirname}' : '${CLAUDE_PLUGIN_ROOT}', plugin));
    return { command: entry.command, args: [...args, ...binding] };
  }
  if (host === 'codex') return { command: process.execPath, args: [path.join(scripts, 'launch.mjs'), ...binding] };
  const config = JSON.parse(run(process.execPath, [path.join(scripts, 'client-config.mjs'), host, ...binding]));
  return host === 'workbuddy' ? config.mcpServers.recite : config;
}
function call(entry, name, args = {}) {
  const requests = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'ReCite transport check', version: '1' } } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name, arguments: args } },
  ];
  const input = requests.map(x => JSON.stringify({ jsonrpc: '2.0', ...x })).join('\n') + '\n';
  const [init, list, response] = run(entry.command, entry.args, input).split(/\r?\n/).map(x => JSON.parse(x));
  assert.equal(init.result.serverInfo.version, '0.4.1');
  assert.ok(list.result.tools.some(t => t.name === name));
  assert.ok(!response.error && !response.result.isError, JSON.stringify(response));
  return response.result.structuredContent;
}
let source, signature;
for (const host of ['codex', 'claude-code', 'claude-desktop', 'workbuddy', 'grok-bot']) {
  const project = host === 'grok-bot' ? cloudTest : shared;
  const discover = settings(host);
  assert.equal(call(discover, 'recite_status').state, 'unconfigured');
  const handoff = call(discover, 'recite_get_handoff', { assetId: 'huayan-mahavira' });
  assert.equal(handoff.target, host);
  source ??= handoff.selectedAsset.sha256;
  assert.equal(handoff.selectedAsset.sha256, source);
  const preset = call(discover, 'recite_find_for_task', { task }).matches.find(m => m.key === 'demo:orbital-echo');
  assert.ok(preset);
  const entry = settings(host, project);
  const before = call(entry, 'recite_project_activity').records;
  assert.equal(before.length, host === 'codex' || host === 'grok-bot' ? 0 : 1);
  const generated = call(entry, 'recite_use_motion', { key: preset.key, sha256: preset.sha256, target: 'game' });
  const records = call(entry, 'recite_project_activity').records;
  assert.equal(records.length, 1);
  assert.equal(records[0].status, 'generated');
  if (host === 'codex') signature = generated.record;
  if (host !== 'codex' && host !== 'grok-bot') assert.equal(generated.record, signature);
  console.log(host + ' configuration: discovery, versioned handoff, generation and record readback passed');
}
