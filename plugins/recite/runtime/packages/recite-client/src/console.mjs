import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createToolRouter } from './tools.mjs';

export async function startConsole({ projectRoot, blenderPath, port = 53431, service: suppliedService } = {}) {
  if (!projectRoot) throw new Error('--project-root must identify the owner-selected project');
  let service;
  const callTool = createToolRouter({ configuration: { projectRoot, blenderPath }, getService: async () => {
    if (!service) service = suppliedService || import('./service.mjs').then(m => m.createReciteService({ projectRoot, blenderPath }));
    return service;
  } });
  let origin;
  const server = http.createServer(async (req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
    const send = (status, value) => { res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); };
    if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) return send(403, { error: { code: 'ORIGIN_DENIED', message: 'Use the local console origin' } });
    try {
      const url = new URL(req.url, origin);
      if (req.method === 'GET' && ['/', '/app.js', '/style.css'].includes(url.pathname)) {
        const filename = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        const content = await readFile(new URL(`../public/${filename}`, import.meta.url));
        res.writeHead(200, { ...headers, 'Content-Type': filename.endsWith('.html') ? 'text/html; charset=utf-8' : filename.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8' }); res.end(content); return;
      }
      const reads = { '/api/status': 'recite_status', '/api/assets': 'recite_list_assets', '/api/records': 'recite_list_records' };
      if (req.method === 'GET' && reads[url.pathname]) return send(200, await callTool(reads[url.pathname], {}));
      if (req.method !== 'POST' || url.pathname !== '/api/tool') return send(404, { error: { code: 'NOT_FOUND', message: 'Not found' } });
      if (req.headers['x-recite-request'] !== '1' || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '') || req.headers.origin !== origin) return send(403, { error: { code: 'REQUEST_DENIED', message: 'Same-origin JSON request required' } });
      const chunks = []; let length = 0;
      for await (const chunk of req) { length += chunk.length; if (length > 65536) { send(413, { error: { code: 'BODY_TOO_LARGE', message: 'Request too large' } }); return; } chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!body || Array.isArray(body) || Object.keys(body).some(k => !['name', 'arguments'].includes(k))) throw Object.assign(new Error('Invalid request envelope'), { code: 'INVALID_INPUT' });
      send(200, await callTool(body.name, body.arguments ?? {}));
    } catch (e) {
      send(400, { error: { code: e.code || 'RECITE_ERROR', message: e.message } });
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
  return { server, origin, close: () => new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve())) };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { 'project-root': { type: 'string' }, blender: { type: 'string' }, port: { type: 'string', default: '53431' } } });
  startConsole({ projectRoot: values['project-root'] || process.env.RECITE_PROJECT_ROOT, blenderPath: values.blender || process.env.RECITE_BLENDER_PATH, port: Number(values.port) })
    .then(({ origin }) => process.stdout.write(`ReCite local console: ${origin}\n`))
    .catch(e => { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
}
