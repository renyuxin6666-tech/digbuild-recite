// The portable reply contains only the fields reviewed by its sender.
const enc = new TextEncoder();
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export const base64 = (bytes) =>
  btoa(
    Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join(""),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export const bytes = (text) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
export async function hash(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function replyTools(validate) {
  const check = (schema, type, value) => {
    if (!validate(schema, type, value)) throw Error("invalid");
    return value;
  };
  function inspect(body) {
    check("reply", "body", body);
    if (body.resultUrl) {
      const url = new URL(body.resultUrl);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /[\s\\]/u.test(body.resultUrl)
      )
        throw Error("invalid");
    }
    if (
      new Date(body.createdAt).toISOString() !== body.createdAt ||
      [
        body.by,
        body.outcome,
        body.message,
        body.work.title,
        body.work.creator,
      ].some((x) => !x.trim()) ||
      (body.comparison &&
        (body.work.kind === "preview" || !body.comparison.model.trim()))
    )
      throw Error("invalid");
  }
  async function sign(body, pair) {
    inspect(body);
    const key = base64(await crypto.subtle.exportKey("spki", pair.publicKey));
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      pair.privateKey,
      enc.encode(canonical(body)),
    );
    return { body, key, signature: base64(signature) };
  }
  async function verify(note) {
    check("reply", "envelope", note);
    inspect(note.body);
    const key = await crypto.subtle.importKey(
      "spki",
      bytes(note.key),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    if (
      !(await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        bytes(note.signature),
        enc.encode(canonical(note.body)),
      ))
    )
      throw Error("signature");
    return {
      id: await hash(canonical([note.key, note.body])),
      signer: await hash(note.key),
      note,
    };
  }
  async function fromRecords(records) {
    if (records.length === 1) {
      const r = check("creative", "receipt", records[0]);
      return {
        kind: "motion",
        asset: r.assetId,
        title:
          r.assetId === "demo:orbital-echo"
            ? "Orbital Echo · 星环回响"
            : r.assetId,
        creator: r.creator,
        licence: r.licence,
        source: r.sourceSHA256,
        output: r.outputSHA256,
        reference: r.target,
      };
    }
    if (records.length !== 3) throw Error("records");
    const h = check(
      "handoff",
      "handoff",
      records.find((x) => x?.schema === "digbuild-recite-handoff/v0"),
    );
    const a = check(
      "takeover",
      "adoptionCredential",
      records.find((x) => x?.schema === "continuation-adoption-credential/v0"),
    );
    const p = check(
      "takeover",
      "versionProvenance",
      records.find((x) => x?.schema === "continuation-version-provenance/v0"),
    );
    const { adoptionId, ...content } = a;
    const source = h.selectedAsset.sha256,
      version = "v-" + source,
      output = p.outputDigest.slice(7);
    const used = a.sources.find(
      (x) => x.version === version && x.relation === "used",
    );
    if (
      adoptionId !== "adoption-" + (await hash(canonical(content))) ||
      a.state !== "accepted" ||
      a.resultCheck !== "passed" ||
      !used ||
      h.selectedAsset.role !== "source" ||
      !h.assets.some((x) => canonical(x) === canonical(h.selectedAsset)) ||
      !p.parents.some(
        (x) => x.assetId === used.assetId && x.version === version,
      ) ||
      !p.componentSources.some(
        (x) =>
          x.sourceAssetId === used.assetId &&
          x.sourceVersion === version &&
          x.relation === "used",
      ) ||
      p.versionId !== "v-" + output ||
      output === source
    )
      throw Error("records");
    return check("reply", "work", {
      kind: "blender",
      asset: h.source.workId,
      title: h.source.title,
      creator: h.source.attribution.map((x) => x.authorName).join(" · "),
      licence: h.source.licenseId,
      source,
      output,
      reference: adoptionId,
    });
  }
  return { sign, verify, fromRecords };
}

let dbPromise;
function database() {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("recite-creator-inbox-v1", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("keys");
        request.result.createObjectStore("replies");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    }).catch((e) => {
      dbPromise = null;
      throw e;
    });
  return dbPromise;
}
async function transact(store, mode, fn) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || Error("storage"));
  });
}
export async function deviceKey() {
  const get = () => transact("keys", "readonly", (s) => s.get("device"));
  const prior = await get();
  if (prior) return prior;
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  try {
    await transact("keys", "readwrite", (s) => s.add(pair, "device"));
    return pair;
  } catch (e) {
    if (e.name === "ConstraintError") return get();
    throw e;
  }
}
export async function receive(checked) {
  try {
    await transact("replies", "readwrite", (s) =>
      s.add(checked.note, checked.id),
    );
    return true;
  } catch (e) {
    if (e.name === "ConstraintError") return false;
    throw e;
  }
}
export const inbox = () => transact("replies", "readonly", (s) => s.getAll());
