import {
  api as communityApi,
  profileUrl,
  registry,
  requireAccount,
  sessionBar,
  showComments,
  showProfile,
  verifiedCitation,
} from "./community.js";
import { showAltarDetail } from "./altar-detail.js";
import { createValidator } from "./board-validator.mjs";
import { base64, bytes, replyTools, deviceKey } from "./creator-reply.mjs";

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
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
  const profile = params().get("profile"),
    authorOf = params().get("authorOf");
  const view = isLink
    ? "inbox"
    : profile || authorOf
      ? "profile"
      : params().get("view") || "desk";
  const key = [
    "desk",
    "sample",
    "profile",
    "write",
    "inbox",
    "comments",
  ].includes(view)
    ? view
    : "desk";
  document.title = t("Creator desk", "创作者看板") + " · ReCite";
  root.innerHTML =
    '<article class="creator-desk"><header class="desk-bar"><h1>' +
    t("Creator desk", "创作者看板") +
    '</h1><nav aria-label="' +
    t("Creator views", "看板视图") +
    '">' +
    [
      ["desk", t("My desk", "我的面板")],
      ["sample", t("Public case", "公开案例")],
      ["write", t("Write a reply", "写回信")],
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
        "Could not access your inbox. Sign in again or retry.",
        "暂时无法访问收件箱，请重新登录或稍后重试。",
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
  if (key === "profile") {
    try {
      await showProfile(body, t, { id: profile, work: authorOf });
    } catch {
      status(t("Could not load this profile.", "暂时无法打开作者主页。"));
    }
    return;
  }
  if (key === "comments") {
    const asset = params().get("asset");
    try {
      const work = (await registry()).works.find((w) => w.assetId === asset);
      if (!work) throw Error("asset");
      const title = document.createElement("h2");
      title.textContent = t(work.directoryTitle, work.displayTitle);
      body.append(title);
      const comments = document.createElement("div");
      body.append(comments);
      await showComments(comments, asset, t, { compose: true });
    } catch {
      status(t("Work unavailable.", "作品暂不可用。"));
    }
    return;
  }
  let me;
  if (key === "desk" || key === "inbox") {
    me = await requireAccount(body, t, key, params().get("asset"));
    if (!me) return;
    if (key === "desk" && params().has("asset")) {
      const asset = params().get("asset");
      try {
        await communityApi("asset?asset=" + encodeURIComponent(asset));
        const work = (await registry()).works.find((w) => w.assetId === asset);
        const count =
          asset === "huayan-mahavira" ? await verifiedCitation() : 0;
        body.innerHTML =
          '<a class="desk-link" href="' +
          here("desk") +
          '">← ' +
          t("My assets", "我的资产") +
          '</a><header class="profile-head"><h2>' +
          escape(t(work.directoryTitle, work.displayTitle)) +
          '</h2><div class="cite-count"><b>' +
          count +
          "</b> " +
          t("recorded citations", "次引用") +
          '</div></header><div id="own-comments"></div>';
        sessionBar(body, me, t);
        await showComments($("#own-comments"), asset, t);
      } catch {
        status(
          t(
            "This asset is unavailable in your account.",
            "当前账号无法管理这件作品。",
          ),
        );
      }
      return;
    }
    if (key === "desk") {
      body.innerHTML =
        '<div class="desk-actions"><a class="desk-primary" href="' +
        here("inbox") +
        '">' +
        t("My inbox", "我的收件箱") +
        "</a></div>";
      sessionBar(body, me, t);
      if (!me.profiles.length) {
        const empty = document.createElement("div");
        empty.className = "desk-empty";
        empty.textContent = t(
          "No assets linked to this account yet.",
          "这个账号还没有绑定资产。",
        );
        body.append(empty);
      }
      for (const id of me.profiles) {
        const block = document.createElement("section");
        body.append(block);
        await showProfile(block, t, { id, privateView: true });
      }
      return;
    }
  }
  if (key === "sample") {
    try {
      const citations = await verifiedCitation();
      const preview = at(
        "/previews/huayan-mahavira" +
          (document.querySelector("meta[name=recite-static]") ? ".jpg" : ""),
      );
      const caseUrl = at("/cases/huayan/" + t("en.html", ""));
      body.innerHTML = `
        <section class="featured-work" aria-labelledby="work-title">
          <div class="work-cover">
            <img src="${preview}" width="1600" height="1000" alt="${t("The tiled roof and red facade of the hall", "大殿的灰瓦屋面与朱红殿门")}">
            <div class="work-credit">
              <h2 id="work-title">${t("Mahavira Hall, Huayan Monastery", "华严寺大雄宝殿")}</h2>
              <p><a href="${profileUrl("ren-yuxin", lang)}">${t("Model by Yuxin Ren", "原作 · 任宇新")} ↗</a></p>
            </div>
          </div>
          <a class="cite-count" href="${caseUrl}#edit"><b>${citations}</b> ${t("recorded citation", "次引用")}</a>
          <div class="return-row">
            <div class="return-copy"><h3>${t("Collaborator B returned a new version", "接手者 B 交回了新版本")}</h3>
            <p>${t("Kept the hall and reshaped the sides of the altar.", "沿用大殿模型，把佛坛的直边改成了分层边缘。")}</p></div>
            <button type="button" class="detail-toggle" aria-controls="altar-detail" aria-expanded="false"></button>
          </div>
          <section id="altar-detail" aria-label="${t("Altar edge comparison", "佛坛边缘对比")}" hidden>
            <div class="altar-pair"></div>
            <a class="full-case" href="${caseUrl}#edit">${t("Full case and records", "完整案例与回执")} <span aria-hidden="true">↗</span></a>
          </section>
        </section><div id="case-comments"></div>`;
      void showComments($("#case-comments"), "huayan-mahavira", t);
      const toggle = $(".detail-toggle");
      const panel = $("#altar-detail");
      let drawing;
      function label() {
        const name = panel.hidden
          ? t("Compare altar", "对比佛坛")
          : t("Close comparison", "收起对比");
        toggle.textContent = name;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
      }
      label();
      toggle.onclick = async () => {
        panel.hidden = !panel.hidden;
        label();
        if (panel.hidden || drawing) return;
        drawing = showAltarDetail($(".altar-pair"), json, t);
        try {
          await drawing;
        } catch {
          drawing = null;
          $(".altar-pair").textContent = t(
            "Comparison unavailable. Open the full case below.",
            "对比图暂时无法加载，可打开下方完整案例。",
          );
        }
      };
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
    body.innerHTML = `<header class="inbox-head"><div><h2>${t("Received replies", "收到的回信")}</h2>
      <p>${t("Private to your account", "仅当前账号可见")}</p></div>
      <div class="desk-actions"><label class="desk-file">${t("Import reply", "导入回信")}<input type="file" id="open-reply" accept=".json,application/json"></label>
      <button class="desk-primary" id="invite">${t("Invite a reply", "邀请回信")}</button></div>
      <input id="invite-url" aria-label="${t("Invitation link", "回信邀请链接")}" readonly hidden></header>
      <section id="incoming"></section><section id="received"></section>`;
    sessionBar(body, me, t);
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
        const { items } = await communityApi("replies"),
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
          (forWork.length
            ? '<div class="case-facts"><div><b>' +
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
              "</span></div></div>"
            : "") +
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
                .join("") +
              guidance
            : `<div class="desk-empty"><span class="empty-envelope" aria-hidden="true"></span>
                <h3>${t("No replies yet", "还没有回信")}</h3>
                <p>${t("Invite someone who used your work to show you what they made.", "邀请用过你作品的人，看看他们做出了什么。")}</p></div>`);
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
        t("New reply", "新回信") +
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
          const { added } = await communityApi("replies", {
            note: checked.note,
          });
          $("#incoming").replaceChildren();
          if (isLink) history.replaceState(null, "", here("inbox"));
          await refresh();
          status(
            added
              ? t("Reply saved.", "已收进看板。")
              : t("This reply is already on your desk.", "这封回信已经收录。"),
          );
        } catch (e) {
          if (e.status === 403)
            status(
              t(
                "This receipt is for a work outside your account.",
                "这封回信属于其他作品，无法收进当前账号。",
              ),
            );
          else storeFail();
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
    t("A reply to the creator", "给作者的回信") +
    "</h2></header>" +
    '<form id="reply-form" class="desk-form"><fieldset><legend>' +
    t("Which work?", "你用的是哪件作品？") +
    '</legend><label class="desk-radio"><input type="radio" name="mode" value="files" checked>' +
    t("I used a work in my project", "我在项目中采用了作品") +
    '</label><label class="desk-radio"><input type="radio" name="mode" value="preview">' +
    t("I tried the public Orbital Echo demo", "我试玩了公开动效「星环回响」") +
    '</label><div id="choose-records"><label class="desk-file">' +
    t("Choose use records", "选择项目回执") +
    '<input type="file" id="use-files" accept=".json,application/json" multiple></label><details class="file-help"><summary>' +
    t("Which files?", "选哪些文件？") +
    "</summary><small>" +
    t(
      "For motion, choose receipt.json in recite-outputs. For Blender, select handoff.json, adoption.json and provenance.json from the credit export together.",
      "动效选 recite-outputs 里的 receipt.json。建筑选署名导出目录中的 handoff.json、adoption.json、provenance.json 三个文件。",
    ) +
    '</small></details></div><p id="source-info" aria-live="polite"></p></fieldset>' +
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
    t("Create reply", "生成回信") +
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
      $("#source-info").textContent = work.creator + " · " + work.title;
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
