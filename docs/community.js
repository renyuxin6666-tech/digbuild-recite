import { canonical, hash } from "./creator-reply.mjs";

const pages = location.origin === "https://renyuxin6666-tech.github.io";
const accountOrigin = pages ? "https://digbuild.press" : location.origin;
const mount = document.querySelector("meta[name=recite-mount]")?.content || "";
const community = accountOrigin + mount + "/api/community/";
const isStatic = !!document.querySelector("meta[name=recite-static]");
const local = (path) => mount + path;
const enc = encodeURIComponent;
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
function link(text, url, cls) {
  const node = el("a", text, cls);
  node.href = url;
  return node;
}
export async function api(route, body) {
  const r = await fetch(community + route, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: pages ? "omit" : "same-origin",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(body ? 18000 : 6000),
  });
  if (!r.ok) {
    let code = "unavailable";
    try {
      code = (await r.json()).error || code;
    } catch {}
    throw Object.assign(new Error(code), { status: r.status });
  }
  return r.json();
}
const accountUrl = (view, lang, asset) => {
  const url = new URL(accountOrigin + local("/creators/"));
  url.searchParams.set("view", view);
  url.searchParams.set("lang", lang);
  if (asset) url.searchParams.set("asset", asset);
  if (view === "inbox" && location.hash.startsWith("#reply="))
    url.hash = location.hash;
  return url.href;
};
export function profileUrl(id, lang) {
  return local("/creators/?profile=" + enc(id) + "&lang=" + lang);
}
export function profileForWork(asset, lang) {
  return local("/creators/?authorOf=" + enc(asset) + "&lang=" + lang);
}
let registryPromise;
export function registry() {
  return (registryPromise ||= Promise.all(
    ["/creator-profiles.json", "/api/discover" + (isStatic ? ".json" : "")].map(
      async (path) => {
        const r = await fetch(local(path));
        if (!r.ok) throw Error("catalog");
        return r.json();
      },
    ),
  )
    .then(([data, catalog]) => ({
      profiles: data.profiles,
      works: catalog.works,
    }))
    .catch((e) => {
      registryPromise = null;
      throw e;
    }));
}
let archive;
export function verifiedCitation() {
  return (archive ||= Promise.all(
    ["author", "return"].map(async (n) => {
      const r = await fetch(local("/cases/huayan/evidence/" + n + ".json"));
      if (!r.ok) throw Error("archive");
      return r.json();
    }),
  )
    .then(async ([a, b]) => {
      if (
        (await hash(canonical(a))) !==
          "3b7805037ddfd46efbc051cb08e800634dbabd8fb0923e6f67ee1cfecdeabf2a" ||
        (await hash(canonical(b))) !==
          "9d8101abf0b294e92367c9e43550c47cd3bce4acc74fcc9ddeed860f62dfac77" ||
        a.referenceId !== b.referenceId ||
        a.resultModelSHA256 !== b.aOpenedModelSHA256Recomputed ||
        a.matchingReferences !== b.uniqueExactReferences ||
        a.developmentLedger.validationCode !== "VALID"
      )
        throw Error("archive");
      return a.matchingReferences;
    })
    .catch((e) => {
      archive = null;
      throw e;
    }));
}

export async function showProfile(
  host,
  t,
  { id, work, privateView = false } = {},
) {
  const { profiles, works } = await registry();
  const p = id
    ? profiles.find((v) => v.id === id)
    : profiles.find((v) => v.works.includes(work));
  if (!p) {
    host.replaceChildren(
      el("p", t("Creator not found.", "未找到这位创作者。")),
    );
    return;
  }
  const set = works.filter((w) => p.works.includes(w.assetId));
  let citations = 0;
  if (p.works.includes("huayan-mahavira")) {
    try {
      citations = await verifiedCitation();
    } catch {
      citations = null;
    }
  }
  const heading = el("header", undefined, "profile-head");
  heading.append(
    el("h2", privateView ? t("My assets", "我的资产") : t(p.nameEn, p.name)),
  );
  const data = el("p", undefined, "profile-metrics");
  data.append(
    el("b", String(set.length)),
    t(" works", " 件作品"),
    "　",
    el("b", citations === null ? "—" : String(citations)),
    t(" recorded citations", " 次引用"),
  );
  heading.append(data);
  const grid = el("div", undefined, "profile-grid");
  for (const w of set) {
    const url = privateView
      ? "/creators/?view=desk&asset=" +
        enc(w.assetId) +
        "&lang=" +
        t("en", "zh")
      : "/work/" + enc(w.assetId) + "/?lang=" + t("en", "zh");
    const card = link("", local(url), "profile-card");
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = local(w.previewUrl + (isStatic ? ".jpg" : ""));
    const count = w.assetId === "huayan-mahavira" ? citations : 0;
    card.append(
      img,
      el("strong", t(w.directoryTitle, w.displayTitle)),
      el(
        "small",
        count === null
          ? t("Citation count unavailable", "引用数暂不可用")
          : String(count) + t(" citations", " 次引用"),
      ),
    );
    grid.append(card);
  }
  host.replaceChildren(heading, grid);
}
const friendly = (e, t) =>
  e.message === "rate"
    ? t("Please try again later.", "操作较频繁，请稍后再试。")
    : e.message === "code"
      ? t("Code invalid or expired.", "验证码有误或已过期。")
      : e.message === "alias"
        ? t(
            "Use a public name without an email address.",
            "请使用公开署名，勿填邮箱。",
          )
        : e.message === "email"
          ? t("Enter a valid email address.", "请填写有效邮箱。")
          : t(
              "Service unavailable. Please try again later.",
              "服务暂不可用，请稍后重试。",
            );
export async function requireAccount(host, t, view = "desk", asset) {
  const lang = t("en", "zh");
  if (!pages) {
    try {
      return await api("me");
    } catch (e) {
      if (e.status === 403) {
        host.textContent = t("Access denied.", "无法访问此账号。");
        return null;
      }
    }
  }
  const box = el("section", undefined, "account-gate");
  box.append(
    el(
      "h2",
      view === "comments"
        ? t("Comment on this work", "为这件作品写评论")
        : t("My creator desk", "我的创作者面板"),
    ),
  );
  host.replaceChildren(box);
  const hint = el("p", t("Checking email sign-in…", "正在检查邮箱登录…"));
  box.append(hint);
  let ready = false;
  try {
    ready = (await api("status")).available === true;
  } catch {}
  if (!ready) {
    hint.textContent = t(
      "Email sign-in will open when mail delivery is ready.",
      "邮箱验证服务就绪后开放登录。",
    );
    box.append(
      link(
        t("Browse the public case →", "查看公开案例 →"),
        local("/creators/?view=sample&lang=" + lang),
      ),
    );
    return null;
  }
  if (pages) {
    hint.textContent = t(
      "Sign in with your email to continue.",
      "使用邮箱登录后继续。",
    );
    box.append(
      link(
        t("Email sign-in", "邮箱登录"),
        accountUrl(view, lang, asset),
        "desk-primary",
      ),
    );
    return null;
  }
  hint.textContent = t(
    "Use the one-time code sent to your email.",
    "用发送到邮箱的一次性验证码登录。",
  );
  const form = el("form", undefined, "desk-form"),
    label = el("label", t("Email address", "邮箱地址")),
    input = el("input");
  input.type = "email";
  input.required = true;
  input.maxLength = 254;
  input.autocomplete = "email";
  label.append(input);
  const submit = el("button", t("Send code", "发送验证码"), "desk-primary");
  submit.type = "submit";
  const feedback = el("p");
  feedback.setAttribute("role", "status");
  form.append(label, submit, feedback);
  box.append(form);
  let challenge, email;
  form.onsubmit = async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      if (!challenge) {
        email = input.value.trim();
        ({ challenge } = await api("request", { email }));
        label.firstChild.textContent = t("Verification code", "验证码");
        input.type = "text";
        input.inputMode = "numeric";
        input.pattern = "[0-9]{8}";
        input.maxLength = 8;
        input.autocomplete = "one-time-code";
        input.value = "";
        submit.textContent = t("Sign in", "登录");
        feedback.textContent = t("Code sent to ", "验证码已发送至 ") + email;
        const again = el(
          "button",
          t("Use another email or resend", "换邮箱或重新发送"),
          "desk-link",
        );
        again.type = "button";
        again.onclick = () => location.reload();
        form.append(again);
        input.focus();
      } else {
        await api("verify", { challenge, code: input.value.trim() });
        location.reload();
      }
    } catch (err) {
      feedback.textContent = friendly(err, t);
    } finally {
      submit.disabled = false;
    }
  };
  return null;
}
export function sessionBar(host, me, t) {
  const bar = el("div", undefined, "session-bar");
  bar.append(el("small", me.email));
  const logout = el("button", t("Sign out", "退出登录"), "desk-link");
  logout.onclick = async () => {
    try {
      await api("logout", {});
      location.replace(local("/creators/?lang=" + t("en", "zh")));
    } catch {
      logout.textContent = t("Retry sign out", "重试退出");
    }
  };
  bar.append(logout);
  host.prepend(bar);
}

export async function showComments(host, asset, t, { compose = false } = {}) {
  const lang = t("en", "zh"),
    panel = el("section", undefined, "asset-comments");
  const head = el("div", undefined, "comments-head"),
    heading = el("h2", t("Comments", "作品评论"));
  head.append(heading);
  panel.append(head);
  host.replaceChildren(panel);
  const list = el("div"),
    msg = el("p", t("Loading…", "正在读取…"));
  msg.setAttribute("role", "status");
  panel.append(list, msg);
  let total = 0,
    next = null;
  async function read(more = false) {
    const data = await api(
      "comments?asset=" + enc(asset) + (more && next ? "&before=" + next : ""),
    );
    if (!more) list.replaceChildren();
    total = data.total;
    next = data.next;
    heading.textContent = t("Comments", "作品评论") + " · " + total;
    for (const c of data.items) {
      const item = el("article");
      item.append(
        el("strong", c.alias + (c.isCreator ? t(" · Creator", " · 作者") : "")),
        el("time", new Date(c.stamp * 1000).toISOString().slice(0, 10)),
        el("p", c.text),
      );
      if (c.canRemove) {
        const remove = el(
          "button",
          t("Remove comment", "移除评论"),
          "desk-link",
        );
        remove.onclick = async () => {
          if (
            !window.confirm(
              t("Remove this public comment?", "移除这条公开评论？"),
            )
          )
            return;
          try {
            await api("remove-comment", { id: String(c.id) });
            await read();
            more.hidden = !next;
          } catch (error) {
            msg.textContent = friendly(error, t);
          }
        };
        item.append(remove);
      }
      list.append(item);
    }
    msg.textContent = total
      ? ""
      : t("No public comments yet.", "还没有公开评论。");
  }
  try {
    await read();
  } catch {
    try {
      const r = await fetch(
        local("/api/works/" + enc(asset) + (isStatic ? ".json" : "")),
      );
      if (!r.ok) throw Error("archive");
      const { discussion } = await r.json();
      if (!Array.isArray(discussion)) throw Error("archive");
      heading.textContent =
        t("Archived comments", "已公开评论") + " · " + discussion.length;
      for (const c of discussion) {
        const item = el("article");
        item.append(el("strong", c.communityName), el("p", c.text));
        list.append(item);
      }
      msg.textContent = t(
        "New comments will open with email sign-in.",
        "邮箱登录开放后可以发表评论。",
      );
    } catch {
      msg.textContent = t("Comments unavailable.", "暂时无法读取评论。");
    }
    return;
  }
  const more = el(
    "button",
    t("Show older comments", "更早的评论"),
    "desk-link",
  );
  more.hidden = !next;
  more.onclick = async () => {
    more.disabled = true;
    try {
      await read(true);
      more.hidden = !next;
    } catch (e) {
      msg.textContent = friendly(e, t);
    } finally {
      more.disabled = false;
    }
  };
  panel.append(more);
  if (!compose) {
    head.append(
      link(
        t("Write a comment", "写评论"),
        accountUrl("comments", lang, asset),
        "desk-link",
      ),
    );
    return;
  }
  const gate = el("div");
  panel.append(gate);
  const me = await requireAccount(gate, t, "comments", asset);
  if (!me) return;
  const form = el("form", undefined, "desk-form"),
    aliasLabel = el("label", t("Public name", "公开署名")),
    alias = el("input"),
    bodyLabel = el("label", t("Your comment", "评论内容")),
    body = el("textarea");
  alias.maxLength = 40;
  alias.required = true;
  alias.autocomplete = "off";
  body.rows = 3;
  body.maxLength = 1000;
  body.required = true;
  aliasLabel.append(alias);
  bodyLabel.append(body);
  const send = el("button", t("Post publicly", "发布公开评论"), "desk-primary");
  send.type = "submit";
  form.append(aliasLabel, bodyLabel, send);
  gate.replaceChildren(form);
  sessionBar(gate, me, t);
  form.onsubmit = async (e) => {
    e.preventDefault();
    send.disabled = true;
    try {
      await api("comment?asset=" + enc(asset), {
        alias: alias.value,
        text: body.value,
      });
      body.value = "";
      await read();
      more.hidden = !next;
    } catch (err) {
      msg.textContent = friendly(err, t);
    } finally {
      send.disabled = false;
    }
  };
}
