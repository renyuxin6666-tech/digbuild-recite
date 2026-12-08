# 华严寺大雄宝殿 · 一次跨机接续

2026 年 11 月 18–19 日。原作署名任宇新。接手者 B 在另一台电脑上用 Codex 修改佛坛台身。原作者 A 收到回传副本后用 Blender 重开，对照原作验收。[中文交互案例](https://renyuxin6666-tech.github.io/digbuild-recite/cases/huayan/) · [English walkthrough](https://renyuxin6666-tech.github.io/digbuild-recite/cases/huayan/en.html)

## 在网页上走一遍

1. 打开交互案例，点「对照两人的版本」，再从「A 的原作」切到「B 的回传」。图中同一高度的圆点代表佛坛外缘在这层的位置。原作上下两圈，B 把台身改为七圈，中部四边各内收约 0.2 个 Blender 单位。
2. 向下看「原作者收到了什么」。B 直接沿用既有大殿、柱网、佛坛位置和材质。他负责修改台身、核对边界、写修改说明、回传。原授权过期后，两端另开取件窗口。A 收齐四份文件、重开回传模型，观察到顶面和占地相符，检查过的材质特征一致。其余 9,671 个对象在所查字段上相符。这里可以辨认哪些工作沿用了上游成果，节省的工时尚未测量。
3. 展开「核对原作和结果的指纹」。A 可以对应原作和新版、B 的使用反馈及平台复验结果。这个版本组合匹配一条采用，研发测试链的记录位于区块 14。账号里所有作品或所有采用的总数不作为本案次数。

**与收益的关系。** 双方若就未来的授权项目另行约定费用，可用采用记录核对交付版本，再按约定结算。本次原作标注 CC BY 4.0，记录的是署名和使用，本次没有付款记录。

## 把任务交给自己的 Codex

电脑需装有 Blender。先下载或克隆本仓库，用 Codex 打开仓库根目录，然后把下面这段话交给它。练习的对象是按本案截面量测重建的单件佛坛。

> 请打开 examples/huayan-handoff/README.md，在一个全新的本地目录做佛坛练习。用 Blender 和 replay.py 的 source 步骤生成原版，执行 edit 修改副本，再用 check 重开两个文件核对。让我看到原作和结果文件的位置、顶点和面数的变化，以及哪份回执能说明原作者的贡献。已有同名文件时另选目录。

希望自己动手时，在仓库根目录运行以下命令。把 blender 换成本机 Blender 可执行程序路径。三个步骤使用同一个新目录。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python examples/huayan-handoff/replay.py -- source my-altar-study
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python examples/huayan-handoff/replay.py -- edit my-altar-study
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python examples/huayan-handoff/replay.py -- check my-altar-study
```

打开 `my-altar-study/returned-study.blend` 查看完成的台身。核查会重读两个教学文件，对照每个截面的坐标、面连接和边数。公开练习使用普通 Blender 脚本。历史试验使用当时的研究原型，含跨机授权、作者后台、独立复验和研发测试链。练习文件独立生成，本机重演也不会在原作者账上增加一条采用。公开 Codex 插件 v0.2.1 的受控编辑为移动对象。[插件可执行示例](../first-reuse/)

## 核对当时的记录

以下均为历史记录的字段摘录。原模型与回传模型的完整 SHA-256 对应两端文件；教学文件会有自己的指纹。

| 记录 | 可核对的内容 |
| --- | --- |
| [两版截面量测](evidence/measurements.json) | 两组逐层坐标、网格计数、材质与其余对象的比对摘要。图和本地练习读取同一组坐标。 |
| [B 回传与 A 收件](evidence/return.json) | 签名清单、B 的反馈、A 实际打开的文件是否指向同一结果。首次授权过期，续期后传回四个文件，共 18,866,566 字节。 |
| [作者侧采用详情](evidence/author.json) | 与回传相同的引用号、两版拓扑、平台复验时间、研发测试链区块和验证状态。 |

在仓库根目录运行 `node examples/huayan-handoff/verify.mjs`（Node.js 20+），可交叉核对公开摘录中的关联字段。账号截图、聊天与授权材料留在原项目。原案模型为几何研究版，原作文件指纹以本案交接为准；[馆藏展品](https://renyuxin6666-tech.github.io/digbuild-recite/work/huayan-mahavira/)用于了解整座建筑。

### English

In November 2026, B used Codex on a second machine to refine the Huayan altar in A’s existing hall. The public walkthrough lets you switch between the two measured profiles, inspect what the creator received and match the returned file to one recorded use. To reproduce the geometry locally, run the three Blender commands above, in order, from the repository root. They create two single-object teaching files and reopen both for inspection. Run the Node command to cross-check the archived extracts. This case recorded use and attribution under CC BY 4.0; it did not measure time savings or record payment.
