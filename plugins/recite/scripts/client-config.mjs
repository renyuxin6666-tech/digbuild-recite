// Generate settings on the computer that will run ReCite. Never edit a host profile.
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { isAbsolute } from 'node:path';
import { realpath, stat } from 'node:fs/promises';

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    'project-root': { type: 'string' }, blender: { type: 'string' },
  } });
  const [host] = positionals;
  if (positionals.length !== 1 || !['workbuddy', 'grok-bot'].includes(host)) {
    throw Error('Usage: node client-config.mjs workbuddy|grok-bot [--project-root <absolute directory>] [--blender <absolute executable>]');
  }
  if (values.blender && !values['project-root']) throw Error('--blender requires --project-root');
  const args = [fileURLToPath(new URL('./launch.mjs', import.meta.url)), '--host', host];
  for (const [name, value] of Object.entries(values)) {
    if (!isAbsolute(value)) throw Error('--' + name + ' requires an absolute path on this computer');
    const file = await realpath(value);
    const info = await stat(file);
    if (name === 'project-root' ? !info.isDirectory() : !info.isFile()) throw Error('Invalid --' + name);
    args.push('--' + name, file);
  }
  if (!values['project-root']) args.push('--catalog-only');
  const entry = { command: process.execPath, args };
  const config = host === 'workbuddy' ? { mcpServers: { recite: { type: 'stdio', ...entry } } } : entry;
  console.log(JSON.stringify(config, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
