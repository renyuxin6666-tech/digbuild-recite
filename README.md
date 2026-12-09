# ReCite

**Give your agent a task. Let it find work to build on and carry the maker into the result.** Use Claude, Codex, WorkBuddy or Grok Bot to search a collection of buildings, a motion preset or a creator-selected catalog of scripts and components. Share a declaration and version fingerprint while keeping the source file with its holder.

[Watch The Next Maker and try the effect](https://renyuxin6666-tech.github.io/digbuild-recite/studio/en.html) · [Creator desk](https://renyuxin6666-tech.github.io/digbuild-recite/creators/) · [Choose your client](https://renyuxin6666-tech.github.io/digbuild-recite/install/) · [中文](README.zh-CN.md)

## Paste this into your agent

```text
Install ReCite for my current agent using https://github.com/renyuxin6666-tech/digbuild-recite/blob/v0.4.1/guides/install.md, reuse it if already installed, then use ReCite to find a particle portal for a game and tell me the work and its creator, prompting me if I need to confirm installation or open a new chat.
```

[![Watch the 52-second launch film](docs/studio/poster.jpg)](https://renyuxin6666-tech.github.io/digbuild-recite/studio/en.html)

- [Orbital Echo](examples/orbital-echo/) — use a particle preset in a game portal and a web palette component. Inspect both local receipts.
- [Huayan field case](https://renyuxin6666-tech.github.io/digbuild-recite/cases/huayan/en.html) — follow a two-maker handoff through the original model, returned geometry and creator readback.
- [Spatial collection](https://renyuxin6666-tech.github.io/digbuild-recite/) — explore 13 buildings and prepare an exact-version Blender handoff.

## Follow one edit

A creator hands over a scene containing an entrance door and a stair core. A borrower asks Codex to move the door 1.2 metres. What should come back to the creator?

| During the job | What ReCite retains |
| --- | --- |
| The borrower selects the supplied file | Its fingerprint, declared author and licence |
| The agent checks the edit and stages a copy | A verified working copy with its source version |
| The runner saves and reopens the revised model | A local adoption record and a parent link from the revised file |
| The borrower shares the result | A credit note and three inspectable records in the worked example |

**Look at the actual output.** The example keeps the same adoption ID when the same logical edit is retried. The published run uses a synthetic scene and a real Blender process. [Credit note](examples/first-reuse/evidence/credit.txt) · [Source declaration](examples/first-reuse/evidence/handoff.json) · [Result provenance](examples/first-reuse/evidence/provenance.json)

## Try it from a clean clone

Requires Node.js 20 or later. The first command after cloning checks the supplied evidence offline. Add Blender to run the edit yourself.

```sh
git clone https://github.com/renyuxin6666-tech/digbuild-recite.git
cd digbuild-recite
node examples/first-reuse/check.mjs
node examples/first-reuse/run.mjs --blender "/absolute/path/to/blender"
```

The run prints the original project location, the saved result and a folder you can review before sharing with the creator. [Walkthrough and expected output](examples/first-reuse/)

## Install in Claude

[Download the Claude Desktop extension](https://github.com/renyuxin6666-tech/digbuild-recite/releases/download/v0.4.1/recite-claude-desktop.mcpb) · [Install in Claude Code](guides/install.md#claude-code)

## Install in Codex

```sh
codex plugin marketplace add renyuxin6666-tech/digbuild-recite
codex plugin add recite@digbuild-recite-public
```

Start a new Codex chat. You can search the bundled collection immediately. For local edits, point the plugin to the project you chose and your Blender executable. [Configuration and troubleshooting](guides/install.md) · [Versioned plugin download](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.4.1)

## What creators can do with a use record

The borrower can return evidence that a particular version contributed to a new file. The creator can put that record alongside the project credit or refer to it when discussing a reuse fee. The public preview records use in the borrower’s workspace. Both parties arrange delivery and any payment themselves. Public contribution accounting and settlement are separate stages of the research. [Prepare a handoff and export credit](guides/creator-credit.md)

Architecture is the first application of a broader question: when agents work with digital assets across projects, how can the people who created those assets remain visible in the result? The runnable adapter here supports a bounded Blender object-location edit. [Research and implementation scope](guides/architecture.md)

## Inside the project

[Repository map and verification commands](guides/repository.md)

| I want to… | Start here |
| --- | --- |
| Explore a model and point out a detail to Codex | [Interactive collection](https://renyuxin6666-tech.github.io/digbuild-recite/) |
| Try a real edit without supplying my own model | [Self-contained example](examples/first-reuse/) |
| Understand the tools, files and verification boundaries | [Architecture and MCP tools](guides/architecture.md) |
| Inspect the plugin or track a release | [Plugin source](plugins/recite/) · [Releases](https://github.com/renyuxin6666-tech/digbuild-recite/releases) |
| Report a problem, propose an adapter or cite the software | [Contributing](CONTRIBUTING.md) · [Software citation](CITATION.cff) |

For a model or a rendered work, use its own handoff for attribution and licence. Citations to the software identify the version of ReCite used.

## Creator accounts

Browse the [public creator profile](https://renyuxin6666-tech.github.io/digbuild-recite/creators/?profile=ren-yuxin&lang=en) to see works and recorded citations. The [account service](services/creator-accounts/README.md) handles email sign-in, asset-scoped private desks and public comments. Email sign-in opens after delivery is configured.
