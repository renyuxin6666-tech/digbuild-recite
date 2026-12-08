# Install ReCite in Codex

The public plugin is `recite@digbuild-recite-public`. Its MCP server runs locally under Node.js 20 or newer. Blender is needed for checks and edits. Browsing the bundled declarations only needs Node.js.

## Install in Codex

```sh
codex plugin marketplace add renyuxin6666-tech/digbuild-recite
codex plugin add recite@digbuild-recite-public
```

Alternatively, extract `recite-codex-preview.zip` from [release v0.3.0](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.3.0). Run `codex plugin marketplace add .` from its extracted root, then the same plugin-add command. The Release includes a SHA-256 file for the standalone ZIP.

Open a fresh project chat. Ask: **“Use ReCite to find Villa Savoye and show its source declaration.”** Finding a work checks the catalogue path. A model edit requires a project binding and a Blender executable.

For motion discovery, ask Codex to find a particle portal for a game. Generating the game and web demos needs a bound project and Node.js. Blender is optional for this workflow. [Walk through the motion example](../examples/orbital-echo/)

## Bind one project

The MCP process reads `RECITE_PROJECT_ROOT` and `RECITE_BLENDER_PATH` from its launch environment. Use absolute paths. Restart the host after changing its environment. An alternative is an explicit project MCP entry in a trusted `.codex/config.toml`:

```toml
[mcp_servers.recite_preview]
command = "node"
args = ["C:/tools/digbuild-recite/plugins/recite/scripts/launch.mjs", "--project-root", "D:/models/my-project", "--blender", "D:/Blender/blender.exe"]
```

Adapt the example paths to the checkout or extracted plugin and the chosen project. Use one server entry for this project. Ask for `recite_status` to verify the binding and whether the runner is available.

| What you see | What to check |
| --- | --- |
| Codex cannot start the plugin | Run `node --version` in the environment that launches Codex. |
| Discovery works, registration reports `PROJECT_NOT_CONFIGURED` | Supply the project root to the MCP process and reopen the project chat. |
| `HANDOFF_FILE_MISMATCH` | Confirm the leaf filename, byte count and SHA-256 match the supplied handoff. Ask the holder for the specified version. |
| A requirement is `unknown` | Read the returned limitations. The runner only executes eligible checks. |
| An edit succeeded and the ledger status is `not_configured` | Read the local unit with `recite_get_record`. This release stores adoption in the borrower’s project. |

[Try an edit with the supplied example](../examples/first-reuse/) · [Inspect the plugin manifest](../plugins/recite/.codex-plugin/plugin.json)
