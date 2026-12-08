// Installed bundles carry runtime/. Development uses the same source tree.
import { access } from 'node:fs/promises';
let entry = new URL('../runtime/packages/recite-client/src/stdio.mjs', import.meta.url);
try { await access(entry); }
catch { entry = new URL('../../../packages/recite-client/src/stdio.mjs', import.meta.url); }
try { const { main } = await import(entry.href); await main(); }
catch (e) { process.stderr.write(`ReCite startup failed: ${e.message}\n`); process.exitCode = 1; }
