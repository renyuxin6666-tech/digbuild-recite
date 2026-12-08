import { parseArgs } from "node:util";
import {
  checkedProjectRoot,
  hashFile,
  writeShareFolder,
  loadRuntime,
  isMain,
} from "./local-files.mjs";
const { createReciteService } = await loadRuntime(
  "recite-client/src/service.mjs",
);
const { assertReciteWebHandoff } = await loadRuntime(
  "graph-core/src/recite-web-handoff.mjs",
);
const { digest } = await loadRuntime("graph-core/src/serialize.mjs");
const oneLine = (text) => text.replace(/[\r\n\t]+/g, " ");
export async function exportCredit(project, unitId) {
  const root = await checkedProjectRoot(project);
  const service = await createReciteService({ projectRoot: root });
  const record = await service.getRecord({ unitId });
  if (
    record.state !== "accepted" ||
    record.localStatus !== "local_verified" ||
    record.evidenceLevel !== "local_runtime" ||
    record.adoption?.state !== "accepted" ||
    !record.sourceAsset.webSource
  )
    throw new Error(
      "A locally accepted run with its original creator handoff is required.",
    );
  const handoff = assertReciteWebHandoff(record.sourceAsset.webSource.handoff);
  const { adoption, provenance, sourceAsset } = record;
  const { adoptionId, ...body } = adoption;
  const sourceVersion = "v-" + handoff.selectedAsset.sha256;
  const used = adoption.sources.some(
    (x) =>
      x.assetId === sourceAsset.assetId &&
      x.version === sourceVersion &&
      x.relation === "used",
  );
  const parent = provenance?.parents.some(
    (x) => x.assetId === sourceAsset.assetId && x.version === sourceVersion,
  );
  if (
    digest(handoff) !== sourceAsset.webSource.handoffDigest ||
    adoptionId !== "adoption-" + digest(body).slice(7) ||
    !used ||
    !parent
  )
    throw new Error(
      "The stored handoff, adoption and parent version disagree.",
    );
  const result = await hashFile(root, record.outputFile);
  if (result.digest !== provenance.outputDigest)
    throw new Error("The derived file no longer matches the accepted result.");
  const note = [
    oneLine(handoff.source.title) + " — local use record",
    "",
    ...handoff.source.attribution.map(
      (x) =>
        "Declared creator: " +
        oneLine(x.authorName) +
        " | " +
        oneLine(x.licenseId),
    ),
    "Source version: " + oneLine(handoff.source.identity),
    "Source SHA-256: " + handoff.selectedAsset.sha256,
    "Result SHA-256: " + result.digest.slice(7),
    "Adoption ID: " + adoptionId,
    "The local runner recorded a completed object-location edit and reopened its result.",
    "This borrower-side record carries the source declaration. Ledger and payment status: not configured.",
  ];
  return writeShareFolder(root, "credit", {
    "handoff.json": handoff,
    "adoption.json": adoption,
    "provenance.json": provenance,
    "credit.txt": note.join("\n") + "\n",
  });
}
if (isMain(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      unit: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help)
    console.log(
      "node tools/creator/export-credit.mjs --project <absolute borrower project> --unit <accepted unit ID>",
    );
  else {
    if (!values.unit)
      throw new Error("Supply an accepted unit ID with --unit.");
    console.log(
      "Review before sharing:",
      await exportCredit(values.project, values.unit),
    );
  }
}
