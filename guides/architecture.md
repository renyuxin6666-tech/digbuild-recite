# From a source declaration to a local adoption

ReCite’s broader research question is how agents can continue digital work across projects while keeping its origin visible. This public distribution contains the collection, a Codex plugin and an executable Blender example. The diagram below describes the Blender workflow. The [motion workflow](../examples/orbital-echo/) ranks selected metadata, matches a local JSON preset, generates an offline HTML, and rereads its receipt in the chosen project.

```mermaid
flowchart LR
  A["Creator supplies model and handoff"] --> B["Borrower's project"]
  B --> C["Match file and check the requested edit"]
  C --> D["Stage a working copy"]
  D --> E["Edit, save and reopen"]
  E --> F["Accepted local adoption"]
  F --> G["Borrower returns credit and version records"]
```

## Where to look in the code

| Operation | Normal entry point | What it establishes |
| --- | --- | --- |
| Discover a work | `recite_list_works`, `recite_get_handoff` | Candidate metadata, a source declaration and an exact expected file |
| Register the supplied file | `recite_register_handoff` | Name, byte count and SHA-256 match the declaration |
| Check a proposed move | `recite_check_task` | A scoped verdict and the applicable limitations |
| Prepare a copy | `recite_acquire` | The staged working copy matches the checked version |
| Perform and inspect the edit | `recite_execute`, `recite_get_record` | The saved result reopened, the checked operation passed and its parent was recorded |
| Return a record | `tools/creator/export-credit.mjs` | The local result file still matches the accepted output, and the borrower can review and send the selected records |

The plugin exposes its tool descriptions and inputs in [tools.mjs](../plugins/recite/runtime/packages/recite-client/src/tools.mjs). The [local service](../plugins/recite/runtime/packages/recite-client/src/service.mjs) checks the original again before committing the result. The [Blender runner](../plugins/recite/runtime/packages/recite-client/blender/runner.py) handles the physical edit and checks. Project-bound registration and execution operate on files explicitly supplied by the user.

## Three files to inspect

The [handoff](../examples/first-reuse/evidence/handoff.json) supplies the expected source digest, licence and declared attribution. The [adoption](../examples/first-reuse/evidence/adoption.json) identifies the logical use, source version, checkpoints and result check. The [provenance record](../examples/first-reuse/evidence/provenance.json) names the derived version, its output digest and its parent. A checkpoint also covers observed scene state, so it serves a different purpose from a raw file hash.

The local runner recognises a bounded move of a named object in a supported self-contained scene. Its probes cannot certify architectural accuracy, engineering safety or ownership. A local result can be shared with a collaborator. The public preview does not aggregate it into a creator-wide total. The broader research prototype investigates agent-to-agent acquisition and ledger-backed credit. Financial compensation, open-ended asset adapters and community-scale outcomes remain research and product questions. [Research overview](https://renyuxin6666-tech.github.io/digbuild-recite/research/)

## Where a citation is recorded

The distributed plugin keeps new project activity in the selected project's `.recite/state.json`. The public creator account service stores sign-ins and comments in SQLite. The Huayan citation count uses the archived receipt for that work.

The Huayan handoff used a local Hyperledger Fabric development network. On its `reciteadoption` channel, the `reciteadoptions` chaincode registered the source in block 12. Block 14 records the adoption, binding the source and result versions to the digest of the original usage record. Two peers read back the same block hash and the same transaction, validated as `VALID` with endorsements from `Org1MSP` and `Org2MSP`. Blender independently checked the geometry. The public site serves an archived extract. The source model, sign-in details and public comments stay off chain. The case records neither a payment nor measured token savings.

[Huayan author receipt](../examples/huayan-handoff/evidence/author.json) · [Returned file comparison](../examples/huayan-handoff/evidence/return.json)
