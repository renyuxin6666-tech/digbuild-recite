import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, lstat, realpath, open, readFile, rename, unlink } from 'node:fs/promises';
import { assertReciteClientRecord } from '../../graph-core/src/recite-client.mjs';

const queues = new Map();
export const failure = (code, message = code) => Object.assign(new Error(message), { code });
const same = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
const contained = (root, full) => { const rel = path.relative(root, full); return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`)); };

export function relativePath(value, { source = false } = {}) {
  if (typeof value !== 'string' || !value || value.length > 400 || /[\x00-\x1f:]/.test(value) || path.isAbsolute(value) || /^[\\/]/.test(value)) throw failure('UNSAFE_PATH');
  const parts = value.split(/[\\/]/);
  if (parts.some(p => !p || p === '.' || p === '..' || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) throw failure('UNSAFE_PATH');
  if (source && parts.some(p => /^(?:\.recite|\.git|\.codex|\.claude|\.ssh|\.aws|\.env(?:\..*)?|auth(?:\..*)?|credentials?(?:\..*)?|secrets?(?:\..*)?|id_rsa|id_ed25519)$/i.test(p))) throw failure('FORBIDDEN_SOURCE');
  return parts.join('/');
}

/** Check every path component, including the project ancestors, without following links. */
export async function checkedProjectRoot(projectRoot) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) throw failure('PROJECT_ROOT_REQUIRED');
  const root = path.resolve(projectRoot), volume = path.parse(root).root;
  let current = volume;
  for (const part of root.slice(volume.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const st = await lstat(current);
    if (st.isSymbolicLink() || !st.isDirectory() || !same(await realpath(current), current)) throw failure('UNSAFE_PATH');
  }
  if (same(root, volume)) throw failure('PROJECT_ROOT_REQUIRED');
  return root;
}

export async function checkedPath(root, relative, { allowMissing = false, source = false, file = false } = {}) {
  const rel = relativePath(relative, { source }), full = path.resolve(root, ...rel.split('/'));
  if (!contained(root, full)) throw failure('UNSAFE_PATH');
  let current = root;
  for (const [index, segment] of rel.split('/').entries()) {
    current = path.join(current, segment);
    let st;
    try { st = await lstat(current); }
    catch (error) { if (allowMissing && error.code === 'ENOENT') return full; throw error; }
    if (st.isSymbolicLink() || !same(await realpath(current), current)) throw failure('UNSAFE_PATH');
    if (index < rel.split('/').length - 1 && !st.isDirectory()) throw failure('UNSAFE_PATH');
    if (st.isFile() && st.nlink !== 1) throw failure('UNSAFE_PATH');
    if (index === rel.split('/').length - 1 && file && !st.isFile()) throw failure('INVALID_FILE');
  }
  return full;
}

export async function ensureDirectory(root, relative) {
  const target = await checkedPath(root, relative, { allowMissing: true });
  await mkdir(target, { recursive: true, mode: 0o700 });
  await checkedPath(root, relative);
  return target;
}

export async function hashFile(root, relative, { source = false } = {}) {
  const full = await checkedPath(root, relative, { source, file: true });
  const before = await lstat(full);
  if (before.size <= 0 || before.size > 256 * 1024 * 1024) throw failure('FILE_SIZE_LIMIT');
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(full)) { bytes += chunk.length; if (bytes > 256 * 1024 * 1024) throw failure('FILE_SIZE_LIMIT'); hash.update(chunk); }
  await checkedPath(root, relative, { source, file: true });
  const after = await lstat(full);
  if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs || bytes !== after.size) throw failure('FILE_CHANGED');
  return { digest: `sha256:${hash.digest('hex')}`, bytes, full };
}

const fresh = () => ({ schema: 'recite-client-store/v0', revision: 0, assets: [], checks: [], units: [] });
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } };

export async function createReciteStore(projectRoot) {
  const root = await checkedProjectRoot(projectRoot);
  await ensureDirectory(root, '.recite');
  async function read() {
    const file = await checkedPath(root, '.recite/state.json', { allowMissing: true });
    try {
      if ((await lstat(file)).size > 64 * 1024 * 1024) throw failure('STORE_SIZE_LIMIT');
      return assertReciteClientRecord('state', JSON.parse(await readFile(file, 'utf8')));
    } catch (error) { if (error.code === 'ENOENT') return fresh(); throw failure('STORE_INVALID'); }
  }
  async function save(state) {
    state.revision += 1;
    assertReciteClientRecord('state', state);
    const rel = `.recite/state-${randomBytes(8).toString('hex')}.tmp`;
    const target = await checkedPath(root, '.recite/state.json', { allowMissing: true });
    const temp = await checkedPath(root, rel, { allowMissing: true });
    const handle = await open(temp, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(state, null, 2)); await handle.sync(); } finally { await handle.close(); }
    await checkedPath(root, '.recite/state.json', { allowMissing: true });
    await rename(temp, target);
  }
  async function lock() {
    const lockFile = await checkedPath(root, '.recite/write.lock', { allowMissing: true });
    for (let attempt = 0; attempt < 300; attempt++) {
      try {
        const handle = await open(lockFile, 'wx', 0o600);
        try { await handle.writeFile(JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() })); } finally { await handle.close(); }
        return async () => { await checkedPath(root, '.recite/write.lock', { file: true }); await unlink(lockFile); };
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        await checkedPath(root, '.recite/write.lock', { file: true });
        const stat = await lstat(lockFile);
        if (stat.size > 1024) throw failure('STORE_LOCK_INVALID');
        const owner = JSON.parse(await readFile(lockFile, 'utf8').catch(() => '{}') || '{}');
        if (Number.isInteger(owner.pid) && owner.pid > 0 && !alive(owner.pid)) { await unlink(lockFile); continue; }
        if (!owner.pid && Date.now() - stat.mtimeMs > 120000) { await unlink(lockFile); continue; }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    throw failure('STORE_BUSY');
  }
  function transact(fn) {
    const previous = queues.get(root) || Promise.resolve();
    const work = previous.catch(() => {}).then(async () => {
      const release = await lock();
      try { const state = await read(); return await fn(state, () => save(state)); }
      finally { await release(); }
    });
    const settled = work.catch(() => {});
    queues.set(root, settled);
    settled.finally(() => { if (queues.get(root) === settled) queues.delete(root); });
    return work;
  }
  return { root, transact, read: () => transact(async state => structuredClone(state)) };
}
