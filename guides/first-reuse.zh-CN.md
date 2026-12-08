# 跑通第一次借用

**目标**是把入口门沿 X 轴移 1.2 米，然后回答三个问题：谁提供了原作？新文件源于哪一版？同一次操作重试后产生几条记录？

## 先读现成的结果

克隆仓库，在根目录用 Node.js 20 或更新版本运行：

```sh
node examples/first-reuse/check.mjs
```

终端会显示声明作者、原版本和结果版本。这个命令核对三个文件之间的一致性。在 [credit.txt](../examples/first-reuse/evidence/credit.txt) 中能看到本次留给创作者的文字。在 [adoption.json](../examples/first-reuse/evidence/adoption.json) 中可以找到同一次采用的编号。

## 亲自执行一次

下面以 Windows 为例。把路径换成自己的 Blender 可执行文件。公开示例用 Blender 5.0.1 实测。

```sh
node examples/first-reuse/run.mjs --blender "D:/Blender/blender.exe"
```

脚本会在新的示例目录中生成一扇入口门和一个楼梯参照物。它使用插件的工具核对文件、检查任务、准备副本、执行修改，再重读采用记录。打开终端给出的结果文件，检查门的 X 坐标从 0 变为 1.2，楼梯仍在 (4, 0, 1)。最后一行指向可供分享的目录，含交接单、采用记录、新旧版本关系和署名说明。

## 改由自己的 Codex 来做

```sh
node examples/first-reuse/run.mjs --prepare-only --blender "D:/Blender/blender.exe"
```

这个选项只准备示例文件与交接单。打开打印出的项目目录，为插件设置 `RECITE_PROJECT_ROOT` 与 `RECITE_BLENDER_PATH`，在新的 Codex 对话中说：

> 用 ReCite 核对 handoff.json 和 door.blend。把 EntranceDoor 的位置改为 (1.2, 0, 1) 米，另存副本，重新打开检查 StairCore。完成后给我原作者、来源版本和采用编号。

## 换成自己的作品

创作者可以用 `tools/creator/handoff.mjs` 为选定的模型生成交接单。借用者在修改成功后，用 `tools/creator/export-credit.mjs` 从自己的项目导出记录。两步都会给出本地文件夹，由当事人决定如何发送。登记前核对自己的署名和许可，合作费用按双方约定处理。[完整命令与参数](creator-credit.md)
