# ReCite for Claude, Codex, WorkBuddy and Grok Bot

In a Claude Code session, run `/plugin install recite --marketplace renyuxin6666-tech/digbuild-recite`.

[Install in Claude Code](https://renyuxin6666-tech.github.io/digbuild-recite/install/?client=claude-code) · [Download the Claude Desktop extension](https://github.com/renyuxin6666-tech/digbuild-recite/releases/download/v0.4.1/recite-claude-desktop.mcpb)

[Choose your client and connect ReCite](https://renyuxin6666-tech.github.io/digbuild-recite/install/)

WorkBuddy users can generate a local connector entry with `node plugins/recite/scripts/client-config.mjs workbuddy` from the extracted root. For Grok Bot, run the generator with `grok-bot` on the Bot’s cloud computer and enter the printed command and arguments in Connect apps. Add an absolute `--project-root` to enable project outputs.


ReCite lets Codex discover building-model declarations and register an exact local Blender version. The public showcase stores previews and metadata. Creators authorise and deliver model files separately.

For task-led discovery, ask for a particle portal or supply a shared project-relative catalog. The bundled orbital motion adapter generates a game scene or web component plus a checked local receipt. The project activity tool lists these outputs and their pending review status. Motion needs Node.js; the building workflow also needs Blender.

## Install in Codex

1. Install Node.js 20 or newer. Confirm that `node --version` works in the terminal used by Codex.
2. In the Codex desktop Plugins Directory, add the marketplace from `renyuxin6666-tech/digbuild-recite`, or download and extract `recite-agents.zip` from the release. From the extracted root, run `codex plugin marketplace add .`. The marketplace name is `digbuild-recite-public`.
3. Install `DIGBUILD · ReCite` from the marketplace or run `codex plugin add recite@digbuild-recite-public`, then open a new Codex chat for the project. With no configured project root, discovery and handoff retrieval still work from the bundled catalogue.
4. For registration and local editing, set `RECITE_PROJECT_ROOT` for the MCP process to the absolute, explicitly chosen model project. Set `RECITE_BLENDER_PATH` to the absolute Blender executable for scripted Blender checks and edits.

You can also configure the same packaged server directly in Codex using a project `.codex/config.toml`:

```toml
[mcp_servers.recite_preview]
command = "node"
args = ["C:/absolute/path/to/extracted/plugins/recite/scripts/launch.mjs", "--project-root", "D:/my-model-project", "--blender", "D:/Blender/blender.exe"]
```

Omit the `--blender` pair if you only need discovery and registration. Paths are examples. Trusted project configuration is required by Codex. Enable either this server or the plugin for the same chat to avoid duplicate ReCite tools.

## Start with a work

- Open the work page and download its client-specific handoff JSON, or call `recite_list_works` and `recite_get_handoff` against the bundled catalogue.
- If you already have the author-authorised file, explicitly select it under the project root. Pass its relative path and the complete JSON to `recite_register_handoff`. ReCite matches the name, SHA-256, and size and saves the declaration in the local project record.
- For a supported object-location edit, call `recite_check_task`, `recite_acquire`, then `recite_execute` using the checked operation. The runner creates and reopens a separate output file. The source stays in place.
- The public showcase publishes unverified declarations. File matching does not establish author identity, licence permission, task eligibility, or any ledger credit. The local diagnostic covers one bounded Blender operation. No Fabric or peer transfer service is configured in this distribution.

[Public showcase](https://renyuxin6666-tech.github.io/digbuild-recite/) · [Downloads](https://github.com/renyuxin6666-tech/digbuild-recite/releases)
