// 零依赖 JSON Schema 子集校验器（CG-01）
// 支持的关键字：$ref（仅本地 #/$defs/...）、type（含联合数组）、required、properties、
// additionalProperties（false 或子 schema）、items、enum、const、pattern、
// minLength、maxLength、minItems、maxItems、minimum、maximum、uniqueItems。
// 不支持：oneOf/anyOf/allOf、format、patternProperties、远程 $ref——schema 设计时刻意回避。

function jsType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function typeMatch(value, type) {
  switch (type) {
    case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
    case 'array': return Array.isArray(value);
    case 'integer': return Number.isInteger(value);
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'string': return typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    default: return false;
  }
}

function joinPath(base, key) {
  return base ? `${base}.${key}` : String(key);
}

export function createValidator(schemaDoc) {
  const defs = schemaDoc.$defs || {};

  function resolveRef(ref) {
    const m = /^#\/\$defs\/([A-Za-z0-9_-]+)$/.exec(ref);
    if (!m || !defs[m[1]]) throw new Error(`无法解析的 $ref: ${ref}`);
    return defs[m[1]];
  }

  function validate(value, schema, path, errors) {
    if (schema.$ref) {
      validate(value, resolveRef(schema.$ref), path, errors);
      return;
    }
    if (schema.const !== undefined) {
      if (value !== schema.const) {
        errors.push({ path, code: 'CONST', message: `应为常量 ${JSON.stringify(schema.const)}，实际 ${JSON.stringify(value)}` });
      }
      return;
    }
    if (schema.enum) {
      if (!schema.enum.includes(value)) {
        errors.push({ path, code: 'ENUM', message: `取值 ${JSON.stringify(value)} 不在枚举 ${JSON.stringify(schema.enum)} 内` });
      }
      return;
    }
    if (schema.type) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (!types.some((t) => typeMatch(value, t))) {
        errors.push({ path, code: 'TYPE', message: `类型应为 ${types.join('|')}，实际 ${jsType(value)}` });
        return;
      }
    }
    if (typeof value === 'string') {
      if (schema.minLength !== undefined && value.length < schema.minLength) {
        errors.push({ path, code: 'MIN_LENGTH', message: `长度 ${value.length} 小于 ${schema.minLength}` });
      }
      if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        errors.push({ path, code: 'MAX_LENGTH', message: `长度 ${value.length} 超过 ${schema.maxLength}` });
      }
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
        errors.push({ path, code: 'PATTERN', message: `不匹配模式 ${schema.pattern}` });
      }
    }
    if (typeof value === 'number') {
      if (schema.minimum !== undefined && value < schema.minimum) {
        errors.push({ path, code: 'MINIMUM', message: `${value} 小于下限 ${schema.minimum}` });
      }
      if (schema.maximum !== undefined && value > schema.maximum) {
        errors.push({ path, code: 'MAXIMUM', message: `${value} 超过上限 ${schema.maximum}` });
      }
    }
    if (Array.isArray(value)) {
      if (schema.minItems !== undefined && value.length < schema.minItems) {
        errors.push({ path, code: 'MIN_ITEMS', message: `数组长度 ${value.length} 小于 ${schema.minItems}` });
      }
      if (schema.maxItems !== undefined && value.length > schema.maxItems) {
        errors.push({ path, code: 'MAX_ITEMS', message: `数组长度 ${value.length} 超过 ${schema.maxItems}` });
      }
      if (schema.uniqueItems) {
        const seen = new Set(value.map((v) => JSON.stringify(v)));
        if (seen.size !== value.length) {
          errors.push({ path, code: 'DUPLICATE_ITEMS', message: '数组存在重复项' });
        }
      }
      if (schema.items) {
        value.forEach((item, i) => validate(item, schema.items, `${path}[${i}]`, errors));
      }
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const props = schema.properties || {};
      for (const req of schema.required || []) {
        if (!(req in value)) {
          errors.push({ path: joinPath(path, req), code: 'REQUIRED', message: `缺少必需字段 ${req}` });
        }
      }
      for (const [key, val] of Object.entries(value)) {
        if (props[key]) {
          validate(val, props[key], joinPath(path, key), errors);
        } else if (schema.additionalProperties === false) {
          errors.push({ path: joinPath(path, key), code: 'UNKNOWN_FIELD', message: `未知字段 ${key}（核心对象拒绝未声明字段）` });
        } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          validate(val, schema.additionalProperties, joinPath(path, key), errors);
        }
      }
    }
  }

  return {
    validate(defName, value) {
      const schema = defs[defName];
      if (!schema) throw new Error(`未知定义: ${defName}`);
      const errors = [];
      validate(value, schema, defName, errors);
      return { ok: errors.length === 0, errors };
    },
  };
}
