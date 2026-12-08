// 平台注入点（U-1，规格 §1–§2）：生成链里只有这里碰平台。Node 版：读文件、node:crypto。
// 浏览器拿到的是同目录的 platform.browser.mjs——本机服务按 design-workspace/src/generic/browser-map.mjs 的换名表把同一个地址换成浏览器版（等同 package.json 的 browser 字段）。
// 两版对同一输入的结果必须逐字节一致（tests/platform.test.mjs）。
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export const PLATFORM = 'node';
/** 读一份 JSON（契约 schema、夹具）。url：new URL('…', import.meta.url)。 */
export async function loadJson(url) { return JSON.parse(await readFile(url, 'utf8')); }
/** 读一份文件的原始字节（生成器指纹用）。 */
export async function readBytes(url) { const b = await readFile(url); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); }
/** SHA-256 十六进制。data：字符串（按 UTF-8）或字节。同步。 */
export function sha256Hex(data) { return createHash('sha256').update(typeof data === 'string' ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength), typeof data === 'string' ? 'utf8' : undefined).digest('hex'); }
