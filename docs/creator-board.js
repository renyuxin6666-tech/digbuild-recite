import { createValidator } from "./board-validator.mjs";
import {
  base64,
  bytes,
  canonical,
  hash,
  replyTools,
  deviceKey,
  inbox,
  receive,
} from "./creator-reply.mjs";

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const short = (s) => s.slice(0, 10) + "…" + s.slice(-6);
const num = (n) => n.toLocaleString();
const params = () => new URLSearchParams(location.search);
const replyFile = async (file) => {
  if (!file || file.size > 192 * 1024) throw Error("size");
  return JSON.parse(await file.text());
};
function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const download = (note) =>
  downloadFile(
    new Blob([JSON.stringify(note, null, 2)], { type: "application/json" }),
    "recite-reply.json",
  );
let contracts;
async function engine(at) {
  if (!contracts)
    contracts = Promise.all(
      ["reply", "creative", "handoff", "takeover"].map(async (name) => {
        const res = await fetch(at("/board-" + name + ".json"));
        if (!res.ok) throw Error("contracts");
        return [name, createValidator(await res.json())];
      }),
    )
      .then(Object.fromEntries)
      .catch((e) => {
        contracts = null;
        throw e;
      });
  const validators = await contracts;
  return replyTools(
    (name, type, value) => value && validators[name].validate(type, value).ok,
  );
}

export async function showBoard({ element, t, at }) {
  const previous = element.querySelector("#reply-form");
  const root = document.createElement("div");
  element.replaceChildren(root);
  const $ = (s) => root.querySelector(s);
  const lang = t("en", "zh");
  const here = (view) => at("/creators/?view=" + view + "&lang=" + lang);
  const isLink = location.hash.startsWith("#reply=");
  let defaultView = "sample";
  try {
    if (localStorage.getItem("recite-has-inbox") === "yes")
      defaultView = "inbox";
  } catch {}
  const view = isLink ? "inbox" : params().get("view") || defaultView;
  const key = ["sample", "write", "inbox"].includes(view) ? view : "sample";
  document.title = t("Creator desk", "创作者看板") + " · ReCite";
  root.innerHTML =
    '<article class="creator-desk"><header class="desk-bar"><h1>' +
    t("Creator desk", "创作者看板") +
    '</h1><nav aria-label="' +
    t("Creator views", "看板视图") +
    '">' +
    [
      ["sample", t("Field case", "公开案例")],
      ["inbox", t("My inbox", "我的看板")],
      ["write", t("Write to a creator", "给作者回信")],
    ]
      .map(
        ([id, label]) =>
          "<a " +
          (key === id ? 'aria-current="page" ' : "") +
          'href="' +
          here(id) +
          '">' +
          label +
          "</a>",
      )
      .join("") +
    '</nav></header><div id="desk-body"></div><p id="desk-status" class="desk-status" role="status"></p></article>';
  const body = $("#desk-body");
  const status = (text) => {
    $("#desk-status").textContent = text;
  };
  const fail = () =>
    status(
      t(
        "Could not verify this file. Choose the original ReCite record or ask for a fresh signed reply.",
        "这份文件未通过核对。请选择 ReCite 导出的原始记录，或请对方重发签名回信。",
      ),
    );
  const storeFail = () =>
    status(
      t(
        "This browser could not open its local inbox. Allow site storage or try a normal browser window. Keep a copy of the reply file.",
        "浏览器无法打开本地收件箱。请允许网站存储，或在普通浏览窗口打开，并保留回信文件。",
      ),
    );
  const json = async (route) => {
    const r = await fetch(at(route));
    if (!r.ok) throw Error("unavailable");
    return r.json();
  };
  const guidance =
    '<details class="reward-help"><summary>' +
    t("How could this lead to a reward?", "这些记录怎样用于奖励？") +
    "</summary><p>" +
    t(
      "A reply can show whose work was used and what it helped the borrower deliver. A matched pair of token counts can inform an agreed licence fee or a future creator reward. The comparison is reported by the borrower. Rewards and payouts have not launched.",
      "回信能说明谁的作品帮别人交付了什么。借用者可附同一任务、同一模型的两次用量，供双方谈授权费或将来约定奖励时参考。用量由借用者填报，平台奖励和结算尚未开放。",
    ) +
    "</p></details>";

  function noteCard(checked) {
    const { body: b } = checked.note,
      w = b.work;
    const comparison = b.comparison;
    let usage = "";
    if (comparison) {
      const delta = comparison.baseline - comparison.reuse;
      usage =
        '<div class="compare"><strong>' +
        escape(comparison.model) +
        "</strong> · " +
        t("Borrower-reported tokens", "借用者自报 Token") +
        "<p>" +
        t("From scratch", "从头做") +
        " " +
        num(comparison.baseline) +
        " → " +
        t("With this work", "采用作品") +
        " " +
        num(comparison.reuse) +
        " · " +
        (delta >= 0 ? t("Saved ", "少用 ") : t("Used extra ", "多用 ")) +
        num(Math.abs(delta)) +
        "</p></div>";
    }
    return (
      '<article class="reply-card"><div class="small">' +
      escape(w.creator) +
      " · " +
      escape(w.title) +
      "</div><h3>" +
      escape(b.outcome) +
      "</h3>" +
      (b.resultUrl
        ? '<a class="desk-link" rel="noopener noreferrer" target="_blank" href="' +
          escape(b.resultUrl) +
          '">' +
          t("See the result on ", "查看成果 · ") +
          escape(new URL(b.resultUrl).hostname) +
          " ↗</a>"
        : "") +
      "<blockquote>" +
      escape(b.message) +
      '</blockquote><p class="by">— ' +
      escape(b.by) +
      " · " +
      escape(b.createdAt.slice(0, 10)) +
      "</p>" +
      usage +
      "<details><summary>" +
      t("Check the citation", "核对这条引用") +
      "</summary><p>" +
      t(
        "The sending device signed this reply. Its public key checks the content. Names and reported use are supplied by the sender.",
        "回信带有发信设备的签名，可用公钥核对内容。署名与使用情况由发信者提供。",
      ) +
      "</p><dl>" +
      [
        [
          t("Type", "类型"),
          w.kind === "preview"
            ? t("Tried the public demo", "公开试玩反馈")
            : t("Borrower returned a use record", "借用者回传采用记录"),
        ],
        [t("Licence", "许可"), w.licence],
        [t("Source version", "原作指纹"), w.source],
        [t("Result version", "成果指纹"), w.output],
        [t("Sender key", "发信公钥指纹"), checked.signer],
        [t("Reply fingerprint", "回信指纹"), checked.id],
      ]
        .map(
          ([label, value]) =>
            "<dt>" + label + "</dt><dd>" + escape(value) + "</dd>",
        )
        .join("") +
      "</dl></details></article>"
    );
  }
  if (key === "sample") {
    try {
      const [author, returned] = await Promise.all([
        json("/cases/huayan/evidence/author.json"),
        json("/cases/huayan/evidence/return.json"),
      ]);
      // Anchors from the fixed public archive linked in the case. Compare canonical JSON across line endings.
      if (
        (await hash(canonical(author))) !==
          "3b7805037ddfd46efbc051cb08e800634dbabd8fb0923e6f67ee1cfecdeabf2a" ||
        (await hash(canonical(returned))) !==
          "9d8101abf0b294e92367c9e43550c47cd3bce4acc74fcc9ddeed860f62dfac77"
      )
        throw Error("archive");
      if (
        author.referenceId !== returned.referenceId ||
        author.resultModelSHA256 !== returned.aOpenedModelSHA256Recomputed ||
        author.matchingReferences !== 1 ||
        author.developmentLedger.validationCode !== "VALID"
      )
        throw Error("sample");
      const preview = at(
        "/previews/huayan-mahavira" +
          (document.querySelector("meta[name=recite-static]") ? ".jpg" : ""),
      );
      body.innerHTML =
        '<section class="case-lead"><div class="desk-cover"><img src="' +
        preview +
        '" alt="' +
        t(
          "Reconstruction of the Mahavira Hall at Huayan Monastery",
          "华严寺大雄宝殿重建模型",
        ) +
        '"><div>' +
        t("Huayan Monastery · Datong", "大同 · 华严寺大雄宝殿") +
        '</div></div><div class="case-word"><p class="desk-kicker">' +
        t("Ren Yuxin’s model · Field case", "任宇新的模型 · 真实接续") +
        "</p><h2>" +
        t(
          "He shared a hall. A new version came back.",
          "他交出一座大殿，收回一个新版本。",
        ) +
        "</h2><p>" +
        t(
          "B started with the hall Ren Yuxin had already built, reshaped the altar and returned the model. The creator reopened it to see exactly what had changed.",
          "接手者 B 沿用任宇新做好的大殿，改了佛坛，再把模型交还。原作者重新打开作品，就能看到自己的哪部分工作被保留、对方又加了什么。",
        ) +
        '</p><a class="desk-link" href="' +
        at("/cases/huayan/" + t("en.html", "")) +
        '">' +
        t("Compare the two versions", "对照原作与回传成果") +
        " ↗</a></div></section>" +
        '<section class="case-facts"><div><b>' +
        author.matchingReferences +
        "</b><span>" +
        t("recorded adoption", "次有回执的采用") +
        "</span></div><div><b>" +
        num(author.geometry.matchingOtherObjects) +
        "</b><span>" +
        t(
          "other objects matched on checked fields",
          "个其他对象的已查字段一致",
        ) +
        "</span></div><div><b>" +
        t("B → Ren", "B → 任宇新") +
        "</b><span>" +
        t("result returned to creator", "成果已经交回原作者") +
        "</span></div></section>" +
        '<div class="desk-pair"><section><h2>' +
        t("What the citation proves", "这条引用有什么凭据") +
        "</h2><p>" +
        t(
          "The author’s archived receipt ties the returned model to its source. The project’s development ledger recorded the reference in block ",
          "作者端归档回执把回传模型与原作对应起来。研发测试链记录了这条引用，所在区块为 ",
        ) +
        Number(author.developmentLedger.blockNumber) +
        t(".", "。") +
        '</p><a href="' +
        "https://github.com/renyuxin6666-tech/digbuild-recite/blob/fd54c6b1495a896673978cf0897eaee3d4656c5b/examples/huayan-handoff/evidence/author.json" +
        '">' +
        t("Inspect the fixed archive copy", "核对固定版本的回执") +
        " ↗</a></section><section><h2>" +
        t("What the borrower saved", "借用者省下了什么") +
        "</h2><p>" +
        t(
          "B reused the column layout, existing altar position and plaster material. Token use and compensation were not measured in this case.",
          "B 沿用了既有柱网、佛坛定位和朱赭色材质，可以直接做台身收边。这次没有采集 Token 对照，也没有付款记录。",
        ) +
        "</p>" +
        guidance +
        "</section></div>" +
        '<footer class="desk-foot"><a class="desk-primary" href="' +
        here("inbox") +
        '">' +
        t("Open my creator desk", "打开我的看板") +
        ' →</a><a href="' +
        at("/creators/#record") +
        '">' +
        t("Follow a Blender adoption", "看一次 Blender 采用") +
        " ↗</a></footer>";
    } catch {
      fail();
    }
    return;
  }
  let tools;
  try {
    tools = await engine(at);
  } catch {
    status(
      t(
        "Could not load the verification rules. Reload to try again.",
        "核验规则未能加载，请刷新重试。",
      ),
    );
    return;
  }
  if (key === "inbox") {
    body.innerHTML =
      '<header class="desk-intro"><h2>' +
      t("Replies to your work", "写给你作品的回信") +
      "</h2><p>" +
      t(
        "Open a link from a borrower, or import their signed reply. Accepted replies stay in this browser. Keep the files to use them on another device.",
        "打开借用者发来的链接，或导入对方的签名回信。收下的回信保存在这个浏览器，留好文件就能换设备查看。",
      ) +
      '</p><label class="desk-file">' +
      t("Open a reply file", "打开回信文件") +
      '<input type="file" id="open-reply" accept=".json,application/json"></label> <button class="desk-link" id="invite">' +
      t("Copy an invitation to reply", "复制回信邀请") +
      '</button><input id="invite-url" aria-label="' +
      t("Reply form link", "回信入口") +
      '" readonly hidden></header><section id="incoming"></section><section id="received"></section>' +
      guidance;
    $("#invite").onclick = async () => {
      const link = new URL(here("write"), location.origin).href;
      try {
        await navigator.clipboard.writeText(link);
        status(
          t(
            "Invitation copied. Send it to the person who used your work.",
            "邀请已复制，可发给使用你作品的人。",
          ),
        );
      } catch {
        const field = $("#invite-url");
        field.hidden = false;
        field.value = link;
        field.select();
      }
    };
    let revision = 0;
    async function refresh() {
      const current = ++revision;
      try {
        const items = await inbox(),
          good = [];
        let bad = 0;
        for (const note of items) {
          try {
            good.push(await tools.verify(note));
          } catch {
            bad++;
          }
        }
        if (current !== revision) return;
        good.sort((a, b) =>
          b.note.body.createdAt.localeCompare(a.note.body.createdAt),
        );
        const previousFilter = $("#work-filter")?.value || "";
        const groups = [
          ...new Set(
            good.map((x) =>
              JSON.stringify([
                x.note.body.work.creator,
                x.note.body.work.asset,
              ]),
            ),
          ),
        ];
        const selected = groups.includes(previousFilter) ? previousFilter : "";
        const forWork = good.filter(
          (x) =>
            !selected ||
            JSON.stringify([
              x.note.body.work.creator,
              x.note.body.work.asset,
            ]) === selected,
        );
        const works = new Set(
          forWork
            .filter((x) => x.note.body.work.kind !== "preview")
            .map((x) =>
              JSON.stringify([
                x.note.body.work.source,
                x.note.body.work.output,
              ]),
            ),
        );
        const filter =
          groups.length > 1
            ? '<label class="work-filter">' +
              t("Filter by work", "按作品查看") +
              ' <select id="work-filter"><option value="">' +
              t("All works", "全部作品") +
              "</option>" +
              groups
                .map((group) => {
                  const item = good.find(
                    (x) =>
                      JSON.stringify([
                        x.note.body.work.creator,
                        x.note.body.work.asset,
                      ]) === group,
                  ).note.body.work;
                  return (
                    '<option value="' +
                    escape(group) +
                    '" ' +
                    (selected === group ? "selected" : "") +
                    ">" +
                    escape(item.creator + " · " + item.title) +
                    "</option>"
                  );
                })
                .join("") +
              "</select></label>"
            : "";
        $("#received").innerHTML =
          filter +
          '<div class="case-facts"><div><b>' +
          forWork.length +
          "</b><span>" +
          t("signed replies", "封签名回信") +
          "</span></div><div><b>" +
          works.size +
          "</b><span>" +
          t("distinct derived results reported", "件回信提及的接续成果") +
          "</span></div><div><b>" +
          forWork.filter((x) => x.note.body.comparison).length +
          "</b><span>" +
          t("usage comparisons returned", "份用量对照") +
          "</span></div></div>" +
          (forWork.length
            ? '<button id="export-report" class="desk-link">' +
              t("Download contribution summary", "导出贡献摘要") +
              " ↓</button>" +
              forWork
                .map(
                  (item, i) =>
                    '<div class="saved-reply">' +
                    noteCard(item) +
                    '<button class="desk-link" data-return="' +
                    i +
                    '">' +
                    t("Keep signed original", "保存签名原件") +
                    " ↓</button></div>",
                )
                .join("")
            : '<div class="desk-empty"><h3>' +
              t(
                "Your first reply goes here.",
                "收到的第一封回信会出现在这里。",
              ) +
              "</h3><p>" +
              t(
                "After handing over a work, send the reply form to the person using it. They can tell you what they made and which part helped.",
                "交付作品后，把回信入口发给使用者。对方可以告诉你做出了什么、哪一部分最有帮助。",
              ) +
              '</p><a href="' +
              here("write") +
              '">' +
              t("Open the reply form", "填写一封回信") +
              " →</a></div>");
        if ($("#work-filter")) $("#work-filter").onchange = refresh;
        for (const btn of body.querySelectorAll("[data-return]"))
          btn.onclick = () =>
            download(forWork[Number(btn.dataset.return)].note);
        if ($("#export-report"))
          $("#export-report").onclick = () => {
            const lines = [
              t(
                "ReCite · Creator contribution summary",
                "ReCite · 创作者贡献摘要",
              ),
              t("Signed replies", "签名回信") +
                " " +
                forWork.length +
                " · " +
                t(
                  "Distinct derived results reported",
                  "回信提及的独立接续成果",
                ) +
                " " +
                works.size,
              "",
            ];
            for (const { note, id } of forWork) {
              const b = note.body,
                w = b.work;
              lines.push(
                w.title + " · " + w.creator + " · " + w.licence,
                b.by + " · " + b.createdAt.slice(0, 10) + " · " + b.outcome,
                b.message,
              );
              if (b.resultUrl) lines.push(b.resultUrl);
              lines.push(
                t("Source", "原作") + " " + w.source,
                t("Result", "成果") + " " + w.output,
              );
              if (w.kind === "preview")
                lines.push(t("Public preview feedback", "公开试玩反馈"));
              if (b.comparison)
                lines.push(
                  t(
                    "Borrower-reported tokens (from scratch → with reuse)",
                    "借用者自报 Token（从头做 → 采用作品）",
                  ) +
                    " · " +
                    b.comparison.model +
                    " · " +
                    b.comparison.baseline +
                    " → " +
                    b.comparison.reuse,
                );
              lines.push(
                t("Signed reply fingerprint", "签名回信指纹") + " " + id,
                "",
              );
            }
            downloadFile(
              new Blob([lines.join("\n")], {
                type: "text/plain;charset=utf-8",
              }),
              "ReCite-creator-summary.txt",
            );
          };
        if (bad)
          status(
            t(
              "Some stored replies failed verification.",
              "部分已存回信未通过签名核验。",
            ),
          );
      } catch {
        storeFail();
      }
    }
    async function review(note) {
      const checked = await tools.verify(note);
      $("#incoming").innerHTML =
        "<h2>" +
        t("Review before saving", "先看回信，再收进看板") +
        "</h2>" +
        noteCard(checked) +
        '<div class="desk-actions"><button class="desk-primary" id="keep">' +
        t("Save to my desk", "收进我的看板") +
        '</button><button class="desk-link" id="save-note">' +
        t("Download a copy", "下载留存") +
        "</button></div>";
      $("#save-note").onclick = () => download(note);
      $("#keep").onclick = async () => {
        try {
          const added = await receive(checked);
          try {
            localStorage.setItem("recite-has-inbox", "yes");
          } catch {}
          $("#incoming").replaceChildren();
          if (isLink) history.replaceState(null, "", here("inbox"));
          await refresh();
          status(
            added
              ? t("Reply saved.", "已收进看板。")
              : t("This reply is already on your desk.", "这封回信已经收录。"),
          );
        } catch {
          storeFail();
        }
      };
    }
    $("#open-reply").onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      $("#incoming").replaceChildren();
      try {
        await review(await replyFile(f));
        status("");
      } catch {
        fail();
      }
    };
    await refresh();
    if (isLink) {
      try {
        const fragment = location.hash.slice(7);
        if (fragment.length > 24000) throw Error("size");
        await review(
          JSON.parse(
            new TextDecoder("utf-8", { fatal: true }).decode(bytes(fragment)),
          ),
        );
      } catch {
        fail();
      }
    }
    return;
  }
  await compose({
    body,
    $,
    t,
    here,
    json,
    tools,
    status,
    fail,
    noteCard,
    previous,
  });
}

async function compose({
  body,
  $,
  t,
  here,
  json,
  tools,
  status,
  fail,
  noteCard,
  previous,
}) {
  body.innerHTML =
    '<header class="desk-intro"><h2>' +
    t(
      "Tell the maker what their work made possible.",
      "告诉作者，他的作品帮你做成了什么。",
    ) +
    "</h2><p>" +
    t(
      "Sign a reply, then send the link or file directly to the creator. They choose whether to keep it.",
      "签好回信，把链接或文件直接发给作者。对方打开后，就能收进自己的看板。",
    ) +
    "</p></header>" +
    '<form id="reply-form" class="desk-form"><fieldset><legend>' +
    t("Which work?", "你用的是哪件作品？") +
    '</legend><label class="desk-radio"><input type="radio" name="mode" value="files" checked>' +
    t("I used a work in my project", "我在项目中采用了作品") +
    '</label><label class="desk-radio"><input type="radio" name="mode" value="preview">' +
    t("I tried the public Orbital Echo demo", "我试玩了公开动效「星环回响」") +
    '</label><div id="choose-records"><label class="desk-file">' +
    t("Choose use records", "选择项目回执") +
    '<input type="file" id="use-files" accept=".json,application/json" multiple></label><small>' +
    t(
      "For motion, choose receipt.json in recite-outputs. For Blender, select handoff.json, adoption.json and provenance.json from the credit export together.",
      "动效选 recite-outputs 里的 receipt.json。建筑选署名导出目录中的 handoff.json、adoption.json、provenance.json 三个文件。",
    ) +
    '</small></div><p id="source-info" aria-live="polite"></p></fieldset>' +
    "<label>" +
    t("Name or alias", "你的署名或代号") +
    '<input name="by" maxlength="60" required autocomplete="off"></label><label><span id="outcome-label"></span><input name="outcome" maxlength="160" required></label><label id="url-label">' +
    t("Public result link (optional)", "成果展示链接（选填）") +
    '<input name="resultUrl" type="url" maxlength="1000" placeholder="https://"></label><label>' +
    t("What would you like the maker to know?", "你最想告诉作者什么？") +
    '<textarea name="message" rows="3" maxlength="600" required placeholder="' +
    t(
      "Which part did you keep? What did it let you focus on?",
      "哪部分直接用上了？让你能把精力花在哪里？",
    ) +
    '"></textarea></label>' +
    '<fieldset id="usage-fields"><label class="desk-radio"><input type="checkbox" id="has-usage">' +
    t("Include a measured token comparison", "附上实际记录的 Token 对照") +
    '</label><div id="usage" hidden><p>' +
    t(
      "Use completed runs of the same task and model. Count input and output tokens the same way in both. These figures will be labelled borrower-reported.",
      "请使用同一任务、同一模型两次运行的用量，按相同口径加总输入和输出。看板会标明这是借用者自报。",
    ) +
    "</p><label>" +
    t("Model and version", "模型及版本") +
    '<input name="model" maxlength="80"></label><div class="counts"><label>' +
    t("From scratch", "从头完成") +
    '<input name="baseline" type="number" min="0" max="1000000000" step="1"></label><label>' +
    t("Using the work", "采用作品") +
    '<input name="reuse" type="number" min="0" max="1000000000" step="1"></label></div></div></fieldset>' +
    '<button type="submit" id="sign" class="desk-primary" disabled>' +
    t("Sign my reply", "签名生成回信") +
    " →</button><small>" +
    t(
      "Anyone you send the reply to can read its contents. Your model and conversation stay out of the reply.",
      "拿到回信的人可以阅读其中的文字。回信只包含上面的信息和作品指纹。",
    ) +
    '</small></form><section id="sent"></section>';
  let work = null,
    sequence = 0;
  const form = $("#reply-form");
  function compare() {
    const on = $("#has-usage").checked && work?.kind !== "preview";
    $("#usage").hidden = !on;
    for (const field of ["model", "baseline", "reuse"]) {
      form.elements[field].disabled = !on;
      form.elements[field].required = on;
    }
  }
  $("#has-usage").onchange = compare;
  async function choose() {
    const ticket = ++sequence,
      preview = form.elements.mode.value === "preview";
    $("#outcome-label").textContent = preview
      ? t("What did you try?", "你试玩了什么效果？")
      : t("What did you make with it?", "你用这件作品做出了什么？");
    work = null;
    $("#sign").disabled = true;
    $("#choose-records").hidden = preview;
    $("#usage-fields").hidden = preview;
    $("#source-info").textContent = "";
    status("");
    compare();
    try {
      let selected;
      if (preview) {
        const data = await json("/studio/records.json");
        const result = data.outputs.find((x) => x.target === "game");
        const { record, ...raw } = result;
        selected = { ...(await tools.fromRecords([raw])), kind: "preview" };
      } else {
        const files = Array.from($("#use-files").files);
        if (!files.length) return;
        if (files.length !== 1 && files.length !== 3) throw Error("files");
        selected = await tools.fromRecords(
          await Promise.all(files.map(replyFile)),
        );
      }
      if (ticket !== sequence) return;
      work = selected;
      $("#source-info").textContent =
        work.creator +
        " · " +
        work.title +
        " · " +
        short(work.source) +
        (preview ? t(" · feedback on a preview", " · 试玩反馈") : "");
      $("#sign").disabled = false;
      compare();
    } catch {
      if (ticket === sequence) fail();
    }
  }
  for (const control of form.elements.mode) control.onchange = choose;
  $("#use-files").onchange = choose;
  function displaySigned(note, checked) {
    form.hidden = true;
    form.signedReply = checked;
    const url = new URL(here("inbox"), location.origin);
    url.hash =
      "reply=" + base64(new TextEncoder().encode(JSON.stringify(note)));
    $("#sent").innerHTML =
      "<h2>" +
      t("Your reply is ready to send.", "回信签好了，可以发给作者。") +
      "</h2>" +
      noteCard(checked) +
      '<div class="desk-actions"><button class="desk-primary" id="copy-reply">' +
      t("Copy reply link", "复制回信链接") +
      '</button><button class="desk-link" id="download-reply">' +
      t("Download reply file", "下载回信文件") +
      '</button><a href="' +
      here("write") +
      '">' +
      t("Write another", "再写一封") +
      '</a></div><input id="share-url" aria-label="' +
      t("Reply link", "回信链接") +
      '" readonly hidden>';
    $("#download-reply").onclick = () => download(note);
    $("#copy-reply").onclick = async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        status(
          t(
            "Link copied. Send it to the creator.",
            "链接已复制，可以发给作者。",
          ),
        );
      } catch {
        const input = $("#share-url");
        input.hidden = false;
        input.value = url.href;
        input.focus();
        input.select();
        status(t("Copy the selected link.", "请复制选中的链接。"));
      }
    };
    status("");
    $("#sent").scrollIntoView({ block: "start" });
  }
  if (params().get("sample") === "game") form.elements.mode.value = "preview";
  if (previous) {
    if (previous.signedReply) {
      displaySigned(previous.signedReply.note, previous.signedReply);
      return;
    }
    for (const name of [
      "by",
      "outcome",
      "resultUrl",
      "message",
      "model",
      "baseline",
      "reuse",
      "mode",
    ])
      form.elements[name].value = previous.elements[name].value;
    $("#has-usage").checked = previous.querySelector("#has-usage").checked;
    $("#use-files").files = previous.querySelector("#use-files").files;
  }
  await choose();
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!work || $("#sign").disabled) return;
    const val = (name) => form.elements[name].value.trim();
    const b = {
      format: "recite-creator-reply/v1",
      createdAt: new Date().toISOString(),
      by: val("by"),
      outcome: val("outcome"),
      message: val("message"),
      work,
    };
    if (val("resultUrl")) {
      try {
        const result = new URL(val("resultUrl"));
        if (result.protocol !== "https:" || result.username || result.password)
          throw Error("url");
        b.resultUrl = result.href;
      } catch {
        status(
          t(
            "Use a public HTTPS link without sign-in credentials.",
            "请填写可分享的 HTTPS 链接。",
          ),
        );
        return;
      }
    }
    if (!$("#usage").hidden)
      b.comparison = {
        model: val("model"),
        baseline: Number(val("baseline")),
        reuse: Number(val("reuse")),
      };
    if (
      !b.by ||
      !b.outcome ||
      !b.message ||
      (b.comparison && !b.comparison.model)
    ) {
      status(t("Fill in each required field.", "请填写每一项必填内容。"));
      return;
    }
    $("#sign").disabled = true;
    try {
      const note = await tools.sign(b, await deviceKey()),
        checked = await tools.verify(note);
      displaySigned(note, checked);
    } catch {
      status(
        t(
          "Could not sign here. Allow local browser storage and open the site over HTTPS to try again.",
          "未能签名。请允许本地浏览器存储，并使用 HTTPS 打开网站后重试。",
        ),
      );
      $("#sign").disabled = false;
    }
  };
}
