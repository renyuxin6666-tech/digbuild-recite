// Read three exported records without Blender or network access.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const repo = path.resolve(here, "../..");
const packaged = path.join(repo, "plugins/recite/runtime/packages");
const core = path.join(
  existsSync(packaged) ? packaged : path.join(repo, "packages"),
  "graph-core/src",
);
const { assertReciteWebHandoff } = await import(
  pathToFileURL(path.join(core, "recite-web-handoff.mjs"))
);
const { validateContinuationRecord } = await import(
  pathToFileURL(path.join(core, "continuation-takeover.mjs"))
);
const { digest } = await import(
  pathToFileURL(path.join(core, "serialize.mjs"))
);
const directory = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(here, "evidence");
async function read(name) {
  return JSON.parse(
    await readFile(path.join(directory, name + ".json"), "utf8"),
  );
}
const [handoff, adoption, provenance] = await Promise.all(
  ["handoff", "adoption", "provenance"].map(read),
);
assertReciteWebHandoff(handoff);
assert.ok(
  validateContinuationRecord("adoptionCredential", adoption).ok,
  "Invalid adoption contract",
);
assert.ok(
  validateContinuationRecord("versionProvenance", provenance).ok,
  "Invalid provenance contract",
);
const { adoptionId, ...body } = adoption;
assert.equal(
  adoptionId,
  "adoption-" + digest(body).slice(7),
  "Adoption content changed",
);
assert.equal(adoption.state, "accepted");
assert.equal(adoption.resultCheck, "passed");
const version = "v-" + handoff.selectedAsset.sha256;
const used = adoption.sources.find(
  (item) => item.version === version && item.relation === "used",
);
assert.ok(used, "Declared source version missing from adoption");
assert.ok(
  provenance.parents.some(
    (p) => p.version === version && p.assetId === used.assetId,
  ),
  "Missing matching parent",
);
assert.ok(
  provenance.componentSources.some(
    (c) =>
      c.sourceAssetId === used.assetId &&
      c.sourceVersion === version &&
      c.relation === "used",
  ),
  "Missing component source",
);
assert.equal(provenance.versionId, "v-" + provenance.outputDigest.slice(7));
assert.notEqual(
  provenance.outputDigest,
  "sha256:" + handoff.selectedAsset.sha256,
);
console.log("Records agree on the adopted source and derived version.");
console.log(
  "Declared creator:",
  handoff.source.attribution.map((x) => x.authorName).join(", "),
);
console.log("Source:", version, "\nResult:", provenance.versionId);
