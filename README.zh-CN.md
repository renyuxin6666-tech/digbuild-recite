# ReCite

**让别人的 Agent 用上你的作品，也让下一份成果说得清你的贡献。** 一座建筑已经有人建好了。下一个人只想改一扇门，理应能从现有模型接着做。等新文件交到第三个人手上，最初的建模者也应该有据可查。ReCite 把作者声明、许可和具体版本带进 Codex 的工作过程，在修改成功后记录这次采用。

[探索 13 座建筑](https://renyuxin6666-tech.github.io/digbuild-recite/) · [走一遍华严寺双人接续](https://renyuxin6666-tech.github.io/digbuild-recite/cases/huayan/) · [创作者入口](https://renyuxin6666-tech.github.io/digbuild-recite/creators/) · [跑一次实例](guides/first-reuse.zh-CN.md) · [English](README.md)

[![应县木塔三维预览和建筑选择栏](media/collection.jpg)](https://renyuxin6666-tech.github.io/digbuild-recite/work/yingxian-pagoda/)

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

## 把插件装进 Codex

```sh
codex plugin marketplace add renyuxin6666-tech/digbuild-recite
codex plugin add recite@digbuild-recite-public
```

新开项目对话即可检索作品。编辑前还需要绑定本地项目与 Blender。网站中的 13 座建筑提供浏览和版本交接，完整可编辑模型由获准持有者另行交付。[安装与排错](guides/install.md) · [插件 v0.2.1](https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.2.1)

## 深入了解

[仓库目录与校验命令](guides/repository.md)

- **创作者**可以从交付一件作品开始，了解哪些记录适合交给合作方。[创作者实操](guides/creator-credit.md)
- **开发者**可以沿着一次工具调用，检查版本匹配、修改和采用分别在哪一步发生。[架构、工具与证据范围](guides/architecture.md)
- **研究者**可以查看当前公开实现和研究原型各自验证了什么。[研究页](https://renyuxin6666-tech.github.io/digbuild-recite/research/) · [软件引用](CITATION.cff)
