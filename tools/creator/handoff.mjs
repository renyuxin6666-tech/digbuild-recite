import path from "node:path";
import { parseArgs } from "node:util";
import {
  checkedProjectRoot,
  hashFile,
  writeShareFolder,
  loadRuntime,
  isMain,
} from "./local-files.mjs";
const { assertReciteWebHandoff } = await loadRuntime(
  "graph-core/src/recite-web-handoff.mjs",
);
const { digest } = await loadRuntime("graph-core/src/serialize.mjs");

export async function makeHandoff({
  project,
  file,
  title,
  authors,
  license,
  task,
}) {
  const root = await checkedProjectRoot(project);
  if (
    !title?.trim() ||
    !license?.trim() ||
    !authors?.length ||
    authors.some((name) => !name?.trim())
  )
    throw new Error(
      "Supply a title, each credited author, and the declared licence.",
    );
  if (!/\.blend$/i.test(file))
    throw new Error("The current adapter requires a .blend file.");
  const hashed = await hashFile(root, file, { source: true });
  const asset = {
    name: path.basename(hashed.full),
    role: "source",
    sha256: hashed.digest.slice(7),
    bytes: hashed.bytes,
    license,
  };
  const workId = "work-" + digest({ authors, title }).slice(7, 31);
  const identity = "draft:" + workId + "@" + asset.sha256;
  const declaration = {
    workId,
    identity,
    kind: "draft",
    submissionId: null,
    draftId: workId,
    title,
    licenseId: license,
    attribution: authors.map((authorName) => ({
      authorName,
      title,
      sourceIdentity: identity,
      licenseId: license,
    })),
  };
  return assertReciteWebHandoff({
    schema: "digbuild-recite-handoff/v0",
    target: "codex",
    task,
    source: {
      ...declaration,
      sourceDigest: digest({ declaration, asset }).slice(7),
    },
    selectedAsset: asset,
    assets: [asset],
    status: {
      eligibility: "not_checked",
      acquisition: "not_started",
      adoption: "not_recorded",
      ledger: "not_configured",
      publication: "unchanged",
    },
  });
}
if (isMain(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      file: { type: "string" },
      title: { type: "string" },
      author: { type: "string", multiple: true },
      license: { type: "string" },
      task: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help)
    console.log(
      "node tools/creator/handoff.mjs --project <absolute project> --file <relative.blend> --title <work title> --author <name> [--author <name>] --license <licence>",
    );
  else {
    if (!values.file)
      throw new Error("Select a project-relative .blend with --file.");
    const handoff = await makeHandoff({
      ...values,
      authors: values.author,
      task:
        values.task ||
        "Check this authorised local source against the declaration before discussing an edit.",
    });
    console.log(
      "Review the handoff before sending:",
      await writeShareFolder(values.project, "handoff", {
        "handoff.json": handoff,
      }),
    );
  }
}
