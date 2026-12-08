# Move a door and follow its source

A creator supplies a tiny architectural scene with two objects. The borrower moves `EntranceDoor` 1.2 metres along X. The runner must preserve `StairCore`, reopen the saved result, and retain the declared creator alongside the source version. The scene and the studio name are synthetic. The published records were produced by the Blender runner.

[Read the resulting credit note](evidence/credit.txt) · [中文操作指南](../../guides/first-reuse.zh-CN.md)

## Inspect the checked-in run

From the repository root, run this with Node.js 20 or later. It reads three local JSON files and checks their contracts, the adoption ID and the source-to-result link.

```sh
node examples/first-reuse/check.mjs
```

Expected first line: `Records agree on the adopted source and derived version.` This check establishes internal agreement. To observe the edit itself, run Blender below.

## Run the edit

From a clone of this repository, supply the absolute path to your Blender executable. The published example was exercised with Blender 5.0.1. No npm packages or accounts are required.

```sh
node examples/first-reuse/run.mjs --blender "/absolute/path/to/blender"
```

On Windows, a path might be `"D:/Blender/blender.exe"`. You can also set `RECITE_BLENDER_PATH` and omit the argument. Each invocation creates a new directory under `.recite-examples/` and prints its location. A successful run prints:

```text
Source matched. Door moved. Result reopened. One local adoption.
```

Open the original `door.blend` and the **Result** path printed by the command. The original door is at (0, 0, 1) metres. In the saved copy it is at (1.2, 0, 1). The stair core stays at (4, 0, 1). Repeating the operation on the same logical unit must return the same adoption ID. A fresh run creates a new source file and may produce different digests.

## Try the same job in Codex

```sh
node examples/first-reuse/run.mjs --prepare-only --blender "/absolute/path/to/blender"
```

Open the printed project in Codex. Set `RECITE_PROJECT_ROOT` to that project and `RECITE_BLENDER_PATH` to the executable for the plugin process. Start a new chat with ReCite enabled. [Installation and project setup](../../guides/install.md)

> Use ReCite with the supplied handoff.json and door.blend. Move EntranceDoor to (1.2, 0, 1) metres in a separate copy. Reopen it, check StairCore and show me the source creator, original version and adoption ID.

The automated example calls the same MCP tool router as the plugin with explicit arguments. An interactive Codex session supplies its own prompts and approvals.

## What to share with the creator

The automated example prints a **Review before sharing** directory. Open `credit.txt` first. It includes the declared author, licence and source and result fingerprints. The three adjacent JSON files let a recipient inspect the declaration, accepted local use and version relationship. Send them to the creator if both parties want a record. All four are written locally. This example does not contact a ledger or a payment service.

| File | Question it answers |
| --- | --- |
| [handoff.json](evidence/handoff.json) | Which exact file was offered, by whom and under which declared licence? |
| [adoption.json](evidence/adoption.json) | Which source version did the runner record as used after the edit passed? |
| [provenance.json](evidence/provenance.json) | Which output version lists that source as a parent? |
