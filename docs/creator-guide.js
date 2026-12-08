// Presentation of the checked-in example. Identifiers and credit come from its actual output.
export async function showCreatorGuide({ element, t, at, github }) {
  const example = "/examples/first-reuse/";
  element.innerHTML = `<article class="creator-guide">
    <header class="creator-intro">
      <div class="region">${t("For creators", "给创作者")}</div>
      <h1>${t("When another agent builds on your work.", "当别人的 Agent 用上了你的作品。")}</h1>
      <p>${t("You hand over a finished model. Someone moves a door and delivers a new file. When that file changes hands again, how will anyone know where it started?", "你把做完的模型交给别人。对方用 Codex 挪了一扇门，交付了一个新文件。等这个文件再转手，谁还知道最初的模型是你做的？")}</p>
      <a class="cta" href="${at("/cases/huayan/" + t("en.html",""))}">${t("Inside the Huayan handoff", "走一遍华严寺双人接续")} ↗</a>
      <a href="#record">${t("Follow one edit", "看一次实际采用")} ↓</a>
    </header>
    <section class="creator-record" id="record" aria-labelledby="record-title">
      <div class="record-story"><div class="micro">${t("Blender example · synthetic scene", "Blender 实例 · 合成场景")}</div>
        <h2 id="record-title">${t("One door moves. The source stays in view.", "一扇门移了位置，原作者仍有据可查。")}</h2>
        <div class="record-steps" aria-label="${t("Stages of reuse", "复用阶段")}"></div>
        <p class="step-copy" aria-live="polite"></p>
      </div>
      <div class="record-detail"><p role="status">${t("Loading the example record…", "正在读取实例记录…")}</p></div>
    </section>
    <section class="creator-next"><div><h2>${t("What the creator receives", "创作者能拿到什么")}</h2>
    <p>${t("The borrower can send you the source credit, the version used and the link between the original and the revised file. The borrower can export a credit note and three records from the local project, review them and send them to you.", "借用者可以把署名、采用的版本，以及原文件和新文件的对应关系交还给你。借用者可以在项目中导出一份署名说明和三份原始记录，核对后亲自发给你。")}</p>
    <a href="${github}/blob/main/guides/creator-credit.md">${t("Prepare a handoff and return credit", "生成交接单、交还署名记录")} ↗</a></div>
    <div><h2>${t("From credit to compensation", "从署名到收益")}</h2>
    <p>${t("Creators who license their assets should be able to point to the work that used them. A record of use can support a licensing conversation or an agreed fee. Payment terms, settlement and payouts are future work.", "如果你按次授权一件资产，双方首先要说清是哪一版、哪次交付采用了它。采用记录可以成为谈授权、对约定费用的依据。定价、收款和分账仍是后续工作。")}</p>
    <a href="${github}/tree/main/examples/first-reuse">${t("Run the example yourself", "亲自跑一次实例")} ↗</a></div></section>
    </article>`;
  const section = element.querySelector(".creator-guide");
  const card = section.querySelector(".record-detail"),
    choices = section.querySelector(".record-steps");
  const descriptions = [
    t(
      "The creator supplies the file and the handoff. Its fingerprint lets the borrower check the exact version before doing any work.",
      "创作者交付文件和交接单。借用者先核对文件指纹，确认手里的正是作者指定的那一版。",
    ),
    t(
      "The local plugin checks the requested edit and stages a working copy. At this point the project has recorded no adoption.",
      "插件核对这次修改需要的条件，再准备工作副本。走到这一步，还没有产生采用记录。",
    ),
    t(
      "The runner moves EntranceDoor by 1.2 m, saves a new file and reopens it. The source version and result are linked. Repeating the same operation keeps the same adoption ID.",
      "执行器把入口门沿 X 轴移了 1.2 米，另存副本，再重新打开检查。记录由此关联原版本与结果；重试同一次操作仍沿用同一采用编号。",
    ),
  ];
  const labels = [
    t("Handoff", "交付原作"),
    t("Working copy", "准备副本"),
    t("Recorded use", "留下采用记录"),
  ];
  const documents = ["handoff.json", "adoption.json", "provenance.json"];
  try {
    const [handoff, adoption, provenance] = await Promise.all(
      documents.map(async (name) => {
        const res = await fetch(at(example + "evidence/" + name));
        if (!res.ok) throw new Error("missing");
        return res.json();
      }),
    );
    const author = handoff.source.attribution
      .map((x) => x.authorName)
      .join(", ");
    const brief = (value) => value.slice(0, 12) + "…" + value.slice(-7);
    const source = handoff.selectedAsset.sha256;
    if (
      adoption.state !== "accepted" ||
      adoption.sources[0].version !== "v-" + source ||
      provenance.parents[0].version !== adoption.sources[0].version
    )
      throw new Error("mismatch");
    const rows = [
      [
        [t("Work", "作品"), handoff.source.title],
        [t("Declared creator", "声明作者"), author],
        [t("Licence", "许可"), handoff.source.licenseId],
        [t("Source fingerprint", "原文件指纹"), brief(source)],
      ],
      [
        [t("Source version", "来源版本"), brief(source)],
        [t("Requested edit", "本次任务"), t("Move EntranceDoor", "移动入口门")],
        [t("Adoptions at staging", "准备副本时的采用次数"), "0"],
      ],
      [
        [t("Credited source", "原作署名"), author],
        [
          t("Original → result", "原文件 → 新文件"),
          brief(source) + " → " + brief(provenance.outputDigest.slice(7)),
        ],
        [t("Local adoption", "本地采用"), brief(adoption.adoptionId.slice(9))],
        [
          t("Repeat of same edit", "重试同次操作"),
          t("1 local record", "仍为 1 条记录"),
        ],
      ],
    ];
    function select(index) {
      for (const [i, b] of [...choices.children].entries())
        b.setAttribute("aria-pressed", String(i === index));
      section.querySelector(".step-copy").textContent = descriptions[index];
      card.replaceChildren();
      const heading = document.createElement("h3");
      heading.textContent = labels[index];
      card.append(heading);
      const dl = document.createElement("dl");
      for (const [term, value] of rows[index]) {
        const dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = term;
        dd.textContent = value;
        dl.append(dt, dd);
      }
      card.append(dl);
      const link = document.createElement("a");
      link.href = at(
        example + "evidence/" + (index === 2 ? "credit.txt" : "handoff.json"),
      );
      link.textContent =
        index === 2
          ? t("Open the credit note ↗", "打开署名记录 ↗")
          : t("Inspect the handoff ↗", "查看原始交接单 ↗");
      card.append(link);
    }
    labels.forEach((label, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.onclick = () => select(i);
      choices.append(b);
    });
    select(2);
  } catch {
    card.textContent = t(
      "The example records could not be loaded. Open the original files on GitHub.",
      "实例记录暂时无法读取，可到 GitHub 打开原始文件。",
    );
    const a = document.createElement("a");
    a.href = github + "/tree/main/examples/first-reuse/evidence";
    a.textContent = "GitHub ↗";
    card.append(" ", a);
  }
  if (section.isConnected && location.hash === "#record")
    section.querySelector("#record")?.scrollIntoView();
}
