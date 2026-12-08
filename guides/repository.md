# Repository map

| Directory | Purpose |
| --- | --- |
| [docs/](../docs/) | Published static website. Each work has a deep link, handoff, rendered cover and two interactive preview layers. GitHub Pages serves this directory at `/digbuild-recite/`. |
| [plugins/recite/](../plugins/recite/) | Plugin manifests, skill, MCP entry point and packaged runtime. |
| [.agents/plugins/](../.agents/plugins/) | Codex marketplace declaration for this repository. |
| [tools/creator/](../tools/creator/) | Create a handoff for a selected local file or export credit from an accepted local unit. |
| [examples/first-reuse/](../examples/first-reuse/) | Runnable example, scene generator, expected observations and recorded output. |
| [guides/](./) | Setup, attribution and technical reference. |

## Verify a checkout

From the repository root:

```sh
node examples/first-reuse/check.mjs
node tools/check-collection.mjs
```

Both commands read local files with Node.js 20 or later. The collection check compares the 3D preview digests, the source fingerprint in each handoff and the evidence files served to visitors. The GitHub Actions workflow runs both checks on pushes and pull requests. Running the Blender example additionally exercises physical file I/O and the bounded edit.
