// Reproduce a single local adoption through the public plugin's MCP tool router.
import assert from "node:assert/strict";
import { makeHandoff } from "../../tools/creator/handoff.mjs";
import { exportCredit } from "../../tools/creator/export-credit.mjs";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    blender: { type: "string" },
    "prepare-only": { type: "boolean" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    'node examples/first-reuse/run.mjs --blender "<absolute Blender executable>" [--prepare-only]',
  );
  process.exit(0);
}
const blender = values.blender || process.env.RECITE_BLENDER_PATH;
if (!blender || !path.isAbsolute(blender) || !existsSync(blender))
  throw new Error(
    "Pass an absolute Blender executable with --blender or RECITE_BLENDER_PATH.",
  );
const repo = fileURLToPath(new URL("../../", import.meta.url));
const packaged = path.join(repo, "plugins/recite/runtime/packages");
const runtime = existsSync(packaged) ? packaged : path.join(repo, "packages");
const load = (name) => import(pathToFileURL(path.join(runtime, name)));
const { createReciteService } = await load("recite-client/src/service.mjs");
const { createToolRouter } = await load("recite-client/src/tools.mjs");
const { assertReciteWebHandoff } = await load(
  "graph-core/src/recite-web-handoff.mjs",
);
const { digest } = await load("graph-core/src/serialize.mjs");
const base = path.join(repo, ".recite-examples");
await mkdir(base, { recursive: true });
const project = await mkdtemp(path.join(base, "door-"));
const source = path.join(project, "door.blend");
const generator = fileURLToPath(new URL("make-scene.py", import.meta.url));
const generated = spawnSync(
  blender,
  [
    "--background",
    "--factory-startup",
    "--disable-autoexec",
    "--python-exit-code",
    "1",
    "--python",
    generator,
    "--",
    source,
  ],
  { cwd: project, encoding: "utf8", windowsHide: true, timeout: 90000 },
);
if (generated.error || generated.status !== 0)
  throw generated.error || new Error(generated.stderr || generated.stdout);
const hash = (data) => createHash("sha256").update(data).digest("hex");
const input = await readFile(source);
const handoff = await makeHandoff({
  project,
  file: "door.blend",
  title: "Entrance study",
  authors: ["ReCite example studio"],
  license: "CC0-1.0",
  task: "Move EntranceDoor 1.2 metres along X. Preserve StairCore and reopen the result.",
});
const asset = handoff.selectedAsset;
assert.equal(asset.sha256, hash(input));
async function save(directory, name, data) {
  await writeFile(
    path.join(directory, name),
    JSON.stringify(data, null, 2) + "\n",
    { flag: "wx" },
  );
}
await save(project, "handoff.json", handoff);
console.log("Example project:", project);
if (values["prepare-only"]) {
  console.log(
    "Open this project in Codex. Select door.blend and handoff.json and use the prompt in the example guide.",
  );
  process.exit(0);
}
const configuration = { projectRoot: project, blenderPath: blender };
const service = await createReciteService(configuration);
const call = createToolRouter({
  configuration,
  getService: async () => service,
});
const registered = await call("recite_register_handoff", {
  file: asset.name,
  handoff,
});
const operation = {
  kind: "set_object_location",
  objectName: "EntranceDoor",
  location: [1.2, 0, 1],
};
const checked = await call("recite_check_task", {
  assetId: registered.assetId,
  operation,
  budgetSeconds: 60,
});
assert.equal(checked.verdict, "eligible", JSON.stringify(checked.limitations));
const staged = await call("recite_acquire", { checkId: checked.checkId });
assert.equal(staged.state, "acquired");
assert.equal(staged.adoption, null);
const edited = await call("recite_execute", { unitId: staged.unitId });
assert.equal(edited.state, "accepted", edited.error);
const repeat = await call("recite_execute", { unitId: staged.unitId });
const record = await call("recite_get_record", { unitId: staged.unitId });
assert.equal(record.adoption.adoptionId, repeat.adoption.adoptionId);
assert.equal(repeat.effectiveReferenceCount, 1);
assert.equal(record.ledgerStatus, "not_configured");
assert.equal(record.evidenceLevel, "local_runtime");
assert.deepEqual(record.sourceAsset.webSource.handoff, handoff);
assert.equal(record.provenance.parents[0].version, "v-" + asset.sha256);
assert.equal(hash(await readFile(source)), asset.sha256);
assert.equal(
  "sha256:" + hash(await readFile(path.join(project, record.outputFile))),
  record.provenance.outputDigest,
);
const share = await exportCredit(project, staged.unitId);
console.log("Source matched. Door moved. Result reopened. One local adoption.");
console.log("Result:", path.join(project, record.outputFile));
console.log("Review before sharing:", share);
