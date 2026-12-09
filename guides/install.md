# Connect ReCite to your agent

The public plugin is `recite@digbuild-recite-public`. Its MCP server runs locally under Node.js 20 or newer. Blender is needed for checks and edits. Browsing the bundled declarations only needs Node.js.

[中文交互安装说明](https://renyuxin6666-tech.github.io/digbuild-recite/install/) · [Claude Code](#claude-code) · [Claude Desktop](#claude-desktop) · [Codex](#install-in-codex) · [WorkBuddy](#workbuddy-desktop) · [Grok Bot](#grok-bot)

## Ask your agent to install ReCite

```text
Install ReCite for my current agent using https://github.com/renyuxin6666-tech/digbuild-recite/blob/v0.4.1/guides/install.md, reuse it if already installed, then use ReCite to find a particle portal for a game and tell me the work and its creator, prompting me if I need to confirm installation or open a new chat.
```

中文版

```text
请按 https://github.com/renyuxin6666-tech/digbuild-recite/blob/v0.4.1/guides/install.md 为我当前使用的 Agent 安装 ReCite（已安装可跳过），然后用 ReCite 搜索「游戏粒子传送门」并告诉我找到的作品和作者，如需我确认安装或新开对话请提醒我。
```

## Claude Code

Install the marketplace and plugin in a terminal.

```sh
claude plugin marketplace add renyuxin6666-tech/digbuild-recite
claude plugin install recite@digbuild-recite-public
```

Open a new Claude Code session and check ReCite with `/mcp`. Try the first request below. To save a result, set `RECITE_PROJECT_ROOT` to your chosen absolute project directory before launching Claude Code. Model checks also need `RECITE_BLENDER_PATH`. [Claude Code documentation](https://code.claude.com/docs/en/discover-plugins)

## Claude Desktop

Download [the ReCite desktop extension](https://github.com/renyuxin6666-tech/digbuild-recite/releases/download/v0.4.1/recite-claude-desktop.mcpb) on macOS or Windows and open it with Claude Desktop. Review the extension and select **Install**. Start a new chat and try the request below. In **Settings → Extensions → ReCite**, choose a project folder to save results. Select a Blender executable for model checks and edits. Leave both settings empty to browse.

## WorkBuddy Desktop

1. Install Node.js 20+ on the Windows or macOS computer that runs WorkBuddy. Extract the [v0.4.1 plugin ZIP](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.4.1) into a directory you intend to keep.
2. From its top directory run `node plugins/recite/scripts/client-config.mjs workbuddy`. The output uses the actual paths to Node and the ReCite launcher, including paths with spaces.
3. Open the desktop connector settings and choose **Add MCP**. Add the printed `recite` entry inside the existing `mcpServers` object. Save, review and enable the connector. Start a new conversation and try the request below.

For file output, regenerate the entry with `--project-root "D:/your-existing-project"`. To edit a model, also pass `--blender "D:/path/to/blender.exe"`. Save the changed entry and restart the connector. [WorkBuddy connector specification](https://open.workbuddy.cn/docs/connector)

## Grok Bot

Command connectors run on the **Bot’s cloud computer** and can be used by the other Bots on your account. Start with the public catalog. The search needs Node.js 20+ in the Bot environment. You can keep your desktop files in place.

1. On the Bot’s computer, use a terminal in your chosen directory, or ask the Bot to run these commands there.

```sh
git clone --depth 1 --branch v0.4.1 https://github.com/renyuxin6666-tech/digbuild-recite.git recite-0.4.1
cd recite-0.4.1
node plugins/recite/scripts/client-config.mjs grok-bot
```

2. In the desktop app open **Connect apps → Add a custom connector → Command**. Name it **ReCite**. Use the printed `command` and enter the `args` values in order, keeping each path or flag as a single argument. Choose **Add plugin**.
3. Start with public discovery. Generating a file requires an existing, explicitly chosen Bot project. Rerun the generator on that computer with `--project-root "/absolute/path/to/demo-project"` and update the connector. Other Bots that can use this connector can use its binding. A Blender task also needs an authorised matching model and Blender on that computer. [Grok Bot app setup](https://docs.grok.com/grok-bot/computer-and-apps) · [Grok Bot MCP capabilities](https://docs.grok.com/grok-bot/mcp)

### First request in any client

> Find a particle portal for a game. Show me its creator, version and terms before generating anything.

Look for **Orbital Echo**. With an empty project bound, ask to generate the game portal and show its source fingerprint. A second client pointed at that same project can call `recite_project_activity` to read its existing record. A separate cloud project has its own files and history.

## Install in Codex

```sh
codex plugin marketplace add renyuxin6666-tech/digbuild-recite
codex plugin add recite@digbuild-recite-public
```

Alternatively, extract `recite-agents.zip` from [release v0.4.1](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.4.1). Run `codex plugin marketplace add .` from its extracted root, then the same plugin-add command. The Release includes a SHA-256 file for the standalone ZIP.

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
