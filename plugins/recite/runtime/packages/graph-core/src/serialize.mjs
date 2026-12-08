// 确定性序列化与内容散列（CG-01，对应 PRD §17.3）
// 规则：对象键按码点排序、数组保持顺序、无空白、UTF-8 编码后 SHA-256。
import { sha256Hex } from './platform.mjs';

export function canonicalize(value) {
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalize).join(',') + ']';
  }
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonicalize(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function digest(value) {
  return 'sha256:' + sha256Hex(canonicalize(value));
}
