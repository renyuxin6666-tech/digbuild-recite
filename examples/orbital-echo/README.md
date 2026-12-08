# Orbital Echo · 星环回响

一个游戏作者要给通关做粒子反馈，网页设计师想在导出配色时用上同一份效果。两人可以从任务出发，让 Agent 查找动效。这个可运行样例由 DIGBUILD 制作，动效参数按 CC0-1.0 提供。[看短片并试用两种效果](https://renyuxin6666-tech.github.io/digbuild-recite/studio/)

### 第一次使用

先装 Node.js 20+。在 Codex 中安装 [ReCite 插件并绑定本地项目](../../guides/install.md)，打开新的项目对话。动效练习只需要 Node.js。

> 用 ReCite 给游戏通关找一个粒子传送门。用找到的星环回响在当前项目生成游戏样例，再用同一版本生成网页配色组件。把两个可打开的 HTML 和来源记录给我，看看哪份结果待审阅。

无需绑定项目也可以先让 Codex 查找。生成作品时需要绑定一个你选定的目录。打开游戏结果点击 **Activate portal**；打开网页结果点击 **Export palette**，下载当前配色。将对应的 receipt.json 交回给创作者，即可核对源版本、结果指纹、声明署名和用途。

### 用一个命令复现插件调用

在仓库根目录运行 `node examples/orbital-echo/run.mjs`。这会启动真实的 stdio MCP 插件进程，在新的本地示例目录中按任务检索并生成两份独立 HTML。输出中的 project 是项目根路径，output 和 record 是相对路径。重复同一请求会得到同一份结果；改过的输出会列为需要核查。打开网页观看演示不会产生采用记录。

### 让别人的 Agent 找到你的作品

在仓库根目录运行以下命令，将示例值替换为自己的文件、署名和真实许可。命令读取你明确选择的文件，输出一份可分享的 catalog.json。它包含描述、关键词、署名、许可、文件摘要；源文件由你保管和交付。

```sh
node tools/creator/declare-creative.mjs --project "D:/my-studio" --file "components/color-card.css" --id color-card --title "配色卡组件" --kind web-component --creator "Studio A" --licence "由双方另行确认" --keyword 配色 --keyword 网页组件
```

把 catalog.json 分享给合作方，放进对方绑定的项目，请 Codex 「用 ReCite 从 catalog.json 给这次网页设计找配色组件」。一个清单可以容纳多件作品，每个 assetId 在清单内唯一。检索范围是随插件提供的作品和本次选定的清单。游戏脚本、网页组件目前可登记和发现，使用方式由持有者说明。对符合 recite-orbit/v1 的动效，拿到获准的本地 JSON 后，插件会匹配版本并生成作品。插件不会运行卡片里的脚本。源码和历史对话由创作者决定是否交付。

### 团队能看到什么

`recite_project_activity` 核对当前绑定项目内由动效适配器生成的结果和回执，列出源作者、用途、源版本、结果版本及待审阅状态。团队成员可据此交接结果，另外记录人工审阅。它没有测量个人劳动量、完成比例或收益。真实跨机的建筑接续见[华严寺记录](../huayan-handoff/)。

### English

Ask Codex to find a particle portal for a game and reuse the same preset in a web palette component. The finder ranks metadata in the bundled collection and an optional selected local catalog. A match transfers zero source bytes. The motion tool checks the selected local version, generates an offline HTML and writes a source receipt. The project activity tool rereads those files. Generic game scripts and web components are discoverable declarations. The executable motion adapter accepts bounded orbital presets. To reproduce both integrations with Node.js alone, run `node examples/orbital-echo/run.mjs` from the repository root.
