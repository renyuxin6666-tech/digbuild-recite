# ReCite

**让 Agent 找到别人做好的作品，接着创作，把来源带进新成果。** 告诉 Claude、Codex、WorkBuddy 或 Grok Bot 你想做什么。它可以按任务检索建筑或动效，也能读一份由创作者分享的脚本、组件清单。创作者只需提供作品说明和版本指纹，源文件可以留在自己手里。

[观看《下一位创作者》并试用动效](https://renyuxin6666-tech.github.io/digbuild-recite/studio/) · [打开创作者看板](https://renyuxin6666-tech.github.io/digbuild-recite/creators/?lang=zh) · [选择客户端并安装](https://renyuxin6666-tech.github.io/digbuild-recite/install/) · [English](README.md)

## 复制给你的 Agent

```text
请按 https://github.com/renyuxin6666-tech/digbuild-recite/blob/v0.4.1/guides/install.md 为我当前使用的 Agent 安装 ReCite（已安装可跳过），然后用 ReCite 搜索「游戏粒子传送门」并告诉我找到的作品和作者，如需我确认安装或新开对话请提醒我。
```

[![播放 52 秒短片《下一位创作者》](docs/studio/poster.jpg)](https://renyuxin6666-tech.github.io/digbuild-recite/studio/)

| 我想试什么 | 从这里开始 |
| --- | --- |
| 找到一种动效，同时用在游戏和网页里 | [星环回响 · Codex 跟做与项目记录](examples/orbital-echo/) |
| 看两个人怎样交接真实建筑模型 | [华严寺 · 实测剖面与作者回执](https://renyuxin6666-tech.github.io/digbuild-recite/cases/huayan/) |
| 让别人的 Agent 找到我做的组件或脚本 | [创建自己的作品声明](examples/orbital-echo/#让别人的-agent-找到你的作品) |
| 选择一座建筑继续工作 | [探索 13 件建筑作品](https://renyuxin6666-tech.github.io/digbuild-recite/) |

## 从一次借用看双方能得到什么

| | 借用者 | 原作者 |
| --- | --- | --- |
| 交付模型 | 核对手头文件与作者指定的版本 | 在交接单里留下作者、许可和原文件指纹 |
| 修改模型 | 让 Agent 检查任务能否执行，在副本里移动构件 | 原文件继续由持有者保管 |
| 交付新版本 | 重新打开结果，检查门和参照物 | 可以从借用者处收到署名、采用编号和新旧版本关系 |

示例实际移动了一扇门。重试同一次修改，仍然只有一条本地采用记录。一个创作者若要按授权获得回报，这份记录能帮助双方说明**哪次交付用了哪件作品**。当前公开版由借用者主动交回记录。定价、收款和分账属于后续建设。[查看这次运行的署名记录](examples/first-reuse/evidence/credit.txt)

## 在自己的电脑试一次

需要 Node.js 20 或更新版本。检查看得见的示例证据只用 Node.js；实际移动模型需要 Blender。

```sh
git clone https://github.com/renyuxin6666-tech/digbuild-recite.git
cd digbuild-recite
node examples/first-reuse/check.mjs
node examples/first-reuse/run.mjs --blender "D:/Blender/blender.exe"
```

将最后一行的路径换成本机的 Blender 可执行文件。程序会生成一个专用的两构件场景，保留原文件，输出修改后的副本和可以交还作者的记录。[中文操作与结果解读](guides/first-reuse.zh-CN.md)

## 把插件装进 Claude

[下载 Claude 桌面扩展](https://github.com/renyuxin6666-tech/digbuild-recite/releases/download/v0.4.1/recite-claude-desktop.mcpb) · [Claude Code 安装步骤](https://renyuxin6666-tech.github.io/digbuild-recite/install/?client=claude-code&lang=zh)

## 把插件装进 Codex

```sh
codex plugin marketplace add renyuxin6666-tech/digbuild-recite
codex plugin add recite@digbuild-recite-public
```

新开项目对话即可检索作品。编辑前还需要绑定本地项目与 Blender。网站中的 13 座建筑提供浏览和版本交接，完整可编辑模型由获准持有者另行交付。[安装与排错](guides/install.md) · [插件 v0.4.1](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.4.1)

## 深入了解

[仓库目录与校验命令](guides/repository.md)

- **创作者**可以从交付一件作品开始，了解哪些记录适合交给合作方。[创作者实操](guides/creator-credit.md)
- **开发者**可以沿着一次工具调用，检查版本匹配、修改和采用分别在哪一步发生。[架构、工具与证据范围](guides/architecture.md)
- **研究者**可以查看当前公开实现和研究原型各自验证了什么。[研究页](https://renyuxin6666-tech.github.io/digbuild-recite/research/) · [软件引用](CITATION.cff)

## 创作者主页与账号

[公开作者主页](https://renyuxin6666-tech.github.io/digbuild-recite/creators/?profile=ren-yuxin&lang=zh)展示作品与引用数。[独立账号服务](services/creator-accounts/README.md)支持邮箱验证码、按归属访问的私有面板和公开评论。正式发信配置就绪后开放登录。
