import { PointView } from "./point-view.js";

const mount = document.querySelector("meta[name=recite-mount]")?.content || "";
const isStatic = !!document.querySelector("meta[name=recite-static]");
const $ = (id) => document.getElementById(id);
const at = (path) => mount + path;
const api = (path) => at(path + (isStatic ? ".json" : ""));
const imageOf = (work) => at(work.previewUrl + (isStatic ? ".jpg" : ""));
const release =
  "https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.3.0";
const github = "https://github.com/renyuxin6666-tech/digbuild-recite";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let cn = false;
try {
  cn = localStorage.getItem("recite-language") === "zh";
} catch {}
const t = (en, zh) => (cn ? zh : en);
const worksInfo = {
  "yingxian-pagoda": ["Yingxian Pagoda", "Shanxi, China", "中国 · 山西", 0.46],
  "villa-savoye": ["Villa Savoye", "Poissy, France", "法国 · 普瓦西", -0.62],
  ronchamp: ["Notre-Dame du Haut", "Ronchamp, France", "法国 · 朗香", 0.67],
  "huayan-mahavira": ["Huayan Temple", "Datong, China", "中国 · 大同", -0.61],
  fallingwater: [
    "Fallingwater",
    "Pennsylvania, USA",
    "美国 · 宾夕法尼亚",
    -0.55,
  ],
  nakagin: ["Nakagin Capsule Tower", "Tokyo, Japan", "日本 · 东京", 0.57],
  "barcelona-1929": [
    "Barcelona Pavilion",
    "Barcelona, Spain",
    "西班牙 · 巴塞罗那",
    0.58,
  ],
  "bank-of-china": [
    "Bank of China Tower",
    "Hong Kong, China",
    "中国 · 香港",
    0.69,
  ],
  "bauhaus-dessau": ["Bauhaus Dessau", "Dessau, Germany", "德国 · 德绍", -0.58],
  "farnsworth-house": [
    "Farnsworth House",
    "Illinois, USA",
    "美国 · 伊利诺伊",
    0.52,
  ],
  "church-of-the-light": [
    "Church of the Light",
    "Ibaraki, Japan",
    "日本 · 茨木",
    0.7,
  ],
  "forbidden-city": [
    "Forbidden City · 1420",
    "Beijing, China",
    "中国 · 北京",
    0.22,
  ],
  "qian-residence": ["Qian Residence", "China", "中国", -0.64],
};
let layers = {};
let works = [],
  studies = {},
  current,
  viewer,
  mode = "orbit",
  request,
  loss = false,
  ready = false,
  generation = 0,
  sheetOpener;
const title = (work) => (cn ? work.displayTitle : worksInfo[work.assetId][0]);
const region = (work) => worksInfo[work.assetId][cn ? 2 : 1];
const path = () =>
  location.pathname.slice(mount.length).replace(/\/+$/, "") || "/";
async function data(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}
function nav() {
  document.documentElement.lang = cn ? "zh-CN" : "en";
  $("explore-link").textContent = t("Explore", "探索");
  $("studio-link").textContent = t("Film", "首映");
  $("studio-link").href = at("/studio/" + t("en.html",""));
  $("creators-link").textContent = t("Creators", "创作者");
  $("research-link").textContent = t("Research", "研究");
  $("install-link").textContent = t("Get plugin ↗", "获取插件 ↗");
  $("language").textContent = t("中文", "EN");
  for (const [id, active] of [
    ["creators-link", path() === "/creators"],
    ["research-link", path() === "/research"],
    ["explore-link", path() === "/" || path().startsWith("/work/")],
    ["install-link", path() === "/install"],
  ]) {
    if (active) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
}
function openSheet() {
  const w = current;
  sheetOpener = document.activeElement;
  const en = worksInfo[w.assetId][0];
  const subjects = {
    "yingxian-pagoda": ["a timber column", "一根木柱"],
    "huayan-mahavira": ["a column under the eaves", "檐下的一根柱子"],
    "villa-savoye": ["one of the pilotis", "一根底层架空柱"],
    "barcelona-1929": ["a pavilion column", "展馆的一根柱子"],
    nakagin: ["a capsule window", "一扇胶囊窗"],
    "farnsworth-house": ["a terrace step", "一段平台台阶"],
    "church-of-the-light": ["an entrance wall", "入口处的一面墙"],
    ronchamp: ["a window in the south wall", "南墙上的一扇窗"],
    "bauhaus-dessau": ["a workshop window frame", "工坊立面的一个窗框"],
    fallingwater: ["a terrace railing", "露台的一段栏杆"],
    "forbidden-city": ["a hall along the central axis", "中轴线上的一座殿宇"],
    "qian-residence": ["a stair component", "楼梯的一个构件"],
    "bank-of-china": ["a facade brace", "立面上的一根斜撑"],
  };
  let subject = t(...subjects[w.assetId]);
  const anchor = viewer?.anchor;
  if (anchor && mode !== "render") {
    const pct = Math.max(
      0,
      Math.min(
        100,
        Math.round((anchor[1] / studies[w.assetId].halfHeight + 1) * 50),
      ),
    );
    const coords = anchor.map((n) => n.toFixed(3)).join(", ");
    subject = t(
      "the part I marked at about " + pct + "% of the preview height",
      "我在预览中标出的构件，约位于建筑高度的 " + pct + "% 处",
    );
    subject +=
      " " +
      t(
        "(normalized preview coordinates, Y up: ",
        "（预览归一化坐标，Y 轴向上，",
      ) +
      coords +
      t("; use as a visual clue only)", "，请作为视觉线索定位）");
  }
  const prompt = t(
    "Use ReCite to open the handoff for " +
      en +
      " and check my local Blender file. Help me locate " +
      subject +
      ". Show candidate object names so I can choose one and specify how far to move it. Save a new copy, reopen it, then show the original creator, source version and the local adoption record I can give back to the creator.",
    "用 ReCite 读取《" +
      w.displayTitle +
      "》的交接单，核对我本地的 Blender 文件。帮我找到" +
      subject +
      "。先列出候选物体名称，由我选定对象和移动距离，再另存副本、重新打开检查，并列出能交还给原作者的署名、来源版本和本地采用记录。",
  );
  $("sheet-content").innerHTML =
    '<div class="micro">Codex × ReCite</div><h2>' +
    escape(title(w)) +
    "</h2><p>" +
    t(
      "Start from this version in your own project. You will need the plugin and an authorised copy of the Blender file.",
      "从这个版本继续做。请先安装插件，并准备一份获准使用的 Blender 源文件。",
    ) +
    '</p><p class="suggestion" id="prompt"></p><div class="sheet-links"><button class="cta" id="copy"></button><a id="handoff" download="' +
    w.assetId +
    '-handoff.json">' +
    t("Download handoff", "下载交接单") +
    ' ↓</a></div><p class="small">' +
    t("Model credit", "模型署名") +
    " · " +
    escape(w.creatorLabel) +
    " · " +
    escape(w.licence) +
    "<br>" +
    t("Version", "版本") +
    " · " +
    escape(w.card?.version || w.versions[0].version) +
    ' · <a href="' +
    at("/install/") +
    '">' +
    t("Install plugin", "安装插件") +
    ' ↗</a></p><span id="copy-status" role="status"></span>';
  const handoffLink = new URL(
    api("/api/works/" + w.assetId + "/handoff"),
    location.origin,
  ).href;
  const source = w.card?.selectedAsset;
  const version = w.card?.version || w.versions[0].version;
  const reference =
    w.assetId + " / " + version + " · " + w.creatorLabel + " · " + w.licence;
  const handoffPrompt = prompt + "\n\n" + reference + "\n" + handoffLink;
  $("prompt").textContent = prompt;
  const facts = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = t("Work record", "作品记录");
  facts.append(summary);
  const note = document.createElement("p");
  note.textContent = w.note;
  facts.append(note);
  if (source) {
    const identity = document.createElement("code");
    identity.textContent =
      source.name + " · " + source.bytes + " bytes · SHA-256 " + source.sha256;
    facts.append(identity);
  }
  $("sheet-content").append(facts);
  $("copy").textContent = t("Copy for Codex", "复制给 Codex");
  $("handoff").href = api("/api/works/" + w.assetId + "/handoff");
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(handoffPrompt);
      $("copy-status").textContent = t(
        "Copied. Paste into your Codex project.",
        "已复制，可粘贴到你的 Codex 项目。",
      );
    } catch {
      $("prompt").textContent = handoffPrompt;
      const r = document.createRange();
      r.selectNodeContents($("prompt"));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      $("copy-status").textContent = t(
        "Text selected. Use your device’s copy command.",
        "已选中文字，请使用设备的复制命令。",
      );
    }
  };
  $("close-sheet").ariaLabel = t("Close", "关闭");
  $("sheet").showModal();
}
$("close-sheet").onclick = () => $("sheet").close();
$("sheet").addEventListener("click", (e) => {
  if (e.target === $("sheet")) $("sheet").close();
});
$("sheet").addEventListener("close", () => sheetOpener?.focus());

function renderRail() {
  const term = $("search").value.toLowerCase().trim();
  const filtered = works.filter((w) =>
    [
      w.displayTitle,
      w.directoryTitle,
      ...worksInfo[w.assetId].slice(0, 3),
      ...(w.card?.aliases || []),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  $("count").textContent = String(filtered.length).padStart(2, "0");
  const previous = $("rail").scrollLeft;
  $("rail").innerHTML = filtered.length
    ? filtered
        .map(
          (w) =>
            '<a class="tile" data-id="' +
            w.assetId +
            '" href="' +
            at("/work/" + w.assetId + "/") +
            '" ' +
            (w === current ? 'aria-current="true"' : "") +
            '><span class="thumb"><img loading="lazy" alt="" src="' +
            imageOf(w) +
            '"></span><strong>' +
            escape(title(w)) +
            "</strong><small>" +
            escape(region(w)) +
            "</small></a>",
        )
        .join("")
    : '<p class="empty">' +
      t("No matching buildings.", "没有找到匹配的建筑。") +
      "</p>";
  $("rail").scrollLeft = previous;
}
async function setLayer(next) {
  const id = current.assetId,
    ticket = generation,
    study = studies[id];
  const grains = next === "points",
    layer = grains ? "points" : "surface";
  const requested = ++layerRequest;
  try {
    if (!layers[layer]) {
      const response = await fetch(
        at("/studies/" + (grains ? study.file : study.surface)),
        { signal: request.signal },
      );
      if (!response.ok) throw new Error("Unavailable layer");
      const bytes = await response.arrayBuffer();
      if (ticket !== generation) return;
      layers[layer] = bytes;
    }
    if (ticket !== generation || requested !== layerRequest || loss) return;
    if (next !== "render" && grains !== viewer.grains) {
      const { yaw, tilt, zoom } = viewer;
      viewer.load(layers[layer], study, worksInfo[id][3], grains);
      Object.assign(viewer, { yaw, tilt, zoom });
    }
    $("notice").hidden = true;
    showMode(next);
  } catch (error) {
    if (
      ticket === generation &&
      requested === layerRequest &&
      error.name !== "AbortError"
    ) {
      $("notice").textContent = t(
        "This view could not be loaded.",
        "这种视图暂时无法载入。",
      );
      $("notice").hidden = false;
    }
  }
}
let layerRequest = 0;
function showMode(next) {
  mode = next;
  $("continue").firstChild.textContent =
    next !== "render" && viewer?.anchor
      ? t("Use this detail in Codex ", "把这处交给 Codex ")
      : t("Continue in Codex ", "用 Codex 接着做 ");
  const photo = mode === "render";
  $("cover").hidden = !photo;
  $("scene").hidden = photo || !ready;
  $("viewtools").hidden = photo || !ready;
  $("section-tool").hidden = mode !== "section" || !ready;
  for (const b of document.querySelectorAll("[data-mode]")) {
    b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    b.disabled = b.dataset.mode !== "render" && !ready;
  }
  if (ready)
    viewer.section(mode === "section" ? Number($("slice").value) / 100 : 1);
  if (!photo && ready) viewer.draw();
}
function fallback() {
  ready = false;
  showMode("render");
  $("notice").hidden = false;
  $("notice").textContent = t(
    "3D unavailable. Showing the model render.",
    "三维预览暂不可用，已显示模型渲染图。",
  );
}
async function select(w, push = false) {
  if (!w) return;
  const ticket = ++generation;
  layers = {};
  request?.abort();
  request = new AbortController();
  current = w;
  if (viewer) viewer.anchor = null;
  $("continue").firstChild.textContent = t(
    "Continue in Codex ",
    "用 Codex 接着做 ",
  );
  if (push && path() !== "/work/" + w.assetId)
    history.pushState(null, "", at("/work/" + w.assetId + "/"));
  $("region").textContent = region(w);
  $("title").textContent = title(w);
  $("native").textContent = cn ? worksInfo[w.assetId][0] : w.displayTitle;
  $("cover").src = imageOf(w);
  $("cover").alt = t("Model render of ", "模型渲染图 · ") + title(w);
  $("scene").ariaLabel = t(
    "Rotate " + title(w) + " with arrow keys, zoom with + or −.",
    "使用方向键旋转" + title(w) + "，使用加减键缩放。",
  );
  const huayan = w.assetId === "huayan-mahavira";
  $("credit").href = at(huayan ? "/cases/huayan/" + t("en.html", "") : "/creators/#record");
  $("credit").textContent = t("Model by ", "模型作者 · ") + w.creatorLabel + " · " + w.licence
    + (huayan ? t(" · Field case ↗", " · 双人接续 ↗") : "");
  $("notice").hidden = true;
  $("slice").value = 68;
  ready = false;
  showMode("render");
  renderRail();
  document.title = title(w) + " — ReCite";
  if (!viewer || loss) {
    fallback();
    return;
  }
  $("notice").textContent = t("Loading 3D…", "正在载入三维预览…");
  $("notice").hidden = false;
  try {
    const study = studies[w.assetId];
    const response = await fetch(at("/studies/" + study.surface), {
      signal: request.signal,
    });
    if (!response.ok) throw new Error("Unavailable");
    const bytes = await response.arrayBuffer();
    if (ticket !== generation || loss) return;
    $("notice").hidden = true;
    layers.surface = bytes;
    viewer.load(bytes, study, worksInfo[w.assetId][3]);
    ready = true;
    showMode("orbit");
  } catch (error) {
    if (ticket === generation && error.name !== "AbortError") fallback();
  }
}
function buildExplore() {
  $("app").innerHTML =
    '<section class="stage"><div class="viewing"><img id="cover" hidden><canvas tabindex="0" id="scene" hidden></canvas></div><div class="modebar" aria-label="' +
    t("View mode", "显示方式") +
    '"><button data-mode="orbit">' +
    t("Model", "模型") +
    '</button><button data-mode="points">' +
    t("Points", "点云") +
    '</button><button data-mode="section">' +
    t("Section", "剖切") +
    '</button><button data-mode="render">' +
    t("Render", "渲染图") +
    '</button></div><label id="section-tool" class="section-tool" hidden>' +
    t("Cut height", "剖切高度") +
    ' <input id="slice" type="range" min="2" max="100" value="68"></label><div class="caption"><div id="region" class="region"></div><h1 id="title"></h1><span id="native" class="native"></span><p class="hero-purpose">' +
    t(
      "Start with this model. Keep its maker in the credits.",
      "用已有模型接着做，让原作者在新版本里有据可查。",
    ) +
    '</p><button class="action" id="continue">' +
    t("Continue in Codex", "用 Codex 接着做") +
    ' <span aria-hidden="true">↗</span></button></div><div class="stage-meta"><i>●</i><a id="credit" href="' +
    at("/creators/#record") +
    '"></a></div><div id="viewtools" class="viewtools"><span class="hint">' +
    t("Click a detail · Drag to orbit", "点选构件 · 拖动旋转") +
    '</span><button id="zoomout" aria-label="' +
    t("Zoom out", "缩小") +
    '">−</button><button id="zoomin" aria-label="' +
    t("Zoom in", "放大") +
    '">+</button><button id="topview" title="' +
    t("Top view", "俯视") +
    '" aria-label="' +
    t("Top view", "俯视") +
    '">⊤</button><button id="reset" aria-label="' +
    t("Reset view", "复位") +
    '">↺</button></div><span id="notice" class="notice" role="status" hidden></span></section><section class="catalog"><div class="catalog-head"><h2>' +
    t("The collection", "建筑收藏") +
    '</h2><span id="count" class="count"></span><label class="search-label"><span aria-hidden="true">⌕</span><input type="search" id="search" placeholder="' +
    t("Find a building", "查找建筑") +
    '" aria-label="' +
    t("Find a building", "查找建筑") +
    '"></label><div class="railnav"><button id="prev" aria-label="' +
    t("Scroll collection left", "向前浏览") +
    '">←</button><button id="next" aria-label="' +
    t("Scroll collection right", "向后浏览") +
    '">→</button></div></div><div id="rail" class="rail"></div></section><section class="credit-intro"><div><h2>' +
    t(
      "Who gets credit for the next version?",
      "下一个版本里，还有原作者的名字吗？",
    ) +
    "</h2><p>" +
    t(
      "Your agent can start with someone else’s model. ReCite keeps the creator and source version in the record when an edit succeeds.",
      "你的 Agent 可以借用别人做好的模型。一次修改成功后，ReCite 把原作者和实际采用的版本留在这次工作的记录里。",
    ) +
    '</p></div><a href="' +
    at("/cases/huayan/" + t("en.html", "")) +
    '">' +
    t("Follow the Huayan handoff", "看华严寺双人接续") +
    " →</a></section>";
  try {
    viewer = new PointView(
      $("scene"),
      () => {
        loss = true;
        fallback();
      },
      (hit) => {
        $("continue").firstChild.textContent = hit
          ? t("Use this detail in Codex ", "把这处交给 Codex ")
          : t("Continue in Codex ", "用 Codex 接着做 ");
      },
    );
  } catch {
    viewer = null;
  }
  $("continue").onclick = openSheet;
  for (const b of document.querySelectorAll("[data-mode]"))
    b.onclick = () => setLayer(b.dataset.mode);
  $("slice").oninput = (e) => viewer?.section(Number(e.target.value) / 100);
  $("reset").onclick = () => {
    viewer?.reset();
    setLayer("orbit");
  };
  $("zoomin").onclick = () => viewer?.magnify(1.22);
  $("zoomout").onclick = () => viewer?.magnify(1 / 1.22);
  $("topview").onclick = () => viewer?.plan();
  $("search").oninput = renderRail;
  for (const [id, n] of [
    ["prev", -1],
    ["next", 1],
  ])
    $(id).onclick = () =>
      $("rail").scrollBy({
        left: n * $("rail").clientWidth * 0.78,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  $("rail").onclick = (e) => {
    const a = e.target.closest("[data-id]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select(
      works.find((w) => w.assetId === a.dataset.id),
      true,
    );
  };
}
function reader(research) {
  document.title =
    (research ? t("Research", "研究") : t("Get the plugin", "获取插件")) +
    " — ReCite";
  $("app").innerHTML =
    '<article class="reading"><div class="micro">DIGBUILD / ReCite</div>' +
    (research
      ? "<h1>" +
        t("Research", "研究") +
        "</h1><p>" +
        t(
          "A creator hands over a model, and a second person delivers a revision made in Codex. Can the recipient tell whose work the revision used and which version it came from? A component library or a parametric workflow can pass through the same hands. ReCite starts with a Blender model so the handoff, edit and source credit can be inspected together.",
          "创作者交出模型，另一个人用 Codex 改好后交付。收到成品的人，还能查到它采用了谁做的哪一版吗？一套构件库、一段参数化流程，也会在多个项目之间传递。ReCite 先从 Blender 模型做起，让人能核对一次真实的交付、修改和署名。",
        ) +
        "</p><section><h2>" +
        t("A change you can check", "可以复查的一次修改") +
        "</h2><p>" +
        t(
          "In a local Blender test, an agent moved a door in a synthetic scene. A separate process reopened the result and checked the door and a reference object. The source file retained its original digest.",
          "在本地 Blender 测试中，Agent 移动了合成场景中的一扇门。另一个进程重新打开结果，检查门与参照物的位置，并核对源文件摘要。",
        ) +
        "</p></section><section><h2>" +
        t("The public collection", "公开建筑收藏") +
        "</h2><p>" +
        t(
          "The 3D studies are reduced surfaces and point samples of the architectural models, shown with an interpretive material palette. The handoff identifies the editable source version and its declared author. An agent checks the local file before attempting an edit. Each model needs its own task check.",
          "三维预览来自建筑模型的简化表面和采样点，使用展览配色。交接单标明可编辑源文件的版本和声明作者。Agent 先核对本地文件，再针对选定模型和任务检查能否修改。",
        ) +
        '</p><a href="' +
        github +
        '">' +
        t("Code and reproduction instructions", "代码与复现说明") +
        " ↗</a></section>"
      : "<h1>" +
        t("Work with ReCite", "用 ReCite 接着做") +
        "</h1><p>" +
        t(
          "Ask Codex to find a game effect, reuse it in a web component, or continue a building you already have.",
          "告诉 Codex 要做什么。你可以从粒子动效开始，把它用在游戏和网页里，也可以接续手头的建筑模型。",
        ) +
        '</p><a class="cta" href="' +
        release +
        '">' +
        t("Get the Codex plugin", "下载 Codex 插件") +
        " ↗</a><section><h2>" +
        t("Set up", "安装与配置") +
        "</h2><ol><li>" +
        t(
          "Install Node.js 20 or later. Download and extract recite-codex-preview.zip from release v0.3.0.",
          "安装 Node.js 20 或更新版本，从 v0.3.0 下载并解压 recite-codex-preview.zip。",
        ) +
        "</li><li>" +
        t("From the extracted directory, run", "在解压目录运行") +
        "<pre><code>codex plugin marketplace add .\ncodex plugin add recite@digbuild-recite-public</code></pre></li><li>" +
        t(
          "Set RECITE_PROJECT_ROOT for local outputs. Set RECITE_BLENDER_PATH as well for building edits. Open a fresh project chat.",
          "为插件设置 RECITE_PROJECT_ROOT 后，在选定项目中打开新的 Codex 对话。编辑建筑时再设置 RECITE_BLENDER_PATH。",
        ) +
        ' <a href="' +
        github +
        '/blob/main/guides/install.md">' +
        t("Configuration examples", "查看配置示例") +
        " ↗</a></li></ol></section><section><h2>" +
        t("Try the motion or building workflow", "试一次动效或建筑接续") +
        "</h2><p>" +
        t(
          "Ask Codex to find an orbital particle portal and generate both the game and web outputs. For a building, choose a work and copy its prompt. Put the authorised Blender file in your project. Ask your agent to check the handoff, make one supported move and reopen the saved copy.",
          "告诉 Codex「找一个粒子传送门，同时生成游戏和网页两个版本」。想改建筑，可以在收藏中选一件作品，复制任务。将获准使用的 Blender 文件放进项目，让 Agent 核对交接单、移动一个支持的构件，再重新打开保存的副本。",
        ) +
        '</p><a href="' +
        at("/") +
        '">' +
        t("Explore the collection", "探索建筑收藏") +
        " →</a></section>") +
    "</article>";
}
async function boot() {
  nav();
  if (path() === "/creators") {
    document.title = t("Creator credit", "创作者署名") + " — ReCite";
    const { showCreatorGuide } = await import("./creator-guide.js");
    await showCreatorGuide({ element: $("app"), t, at, github });
    return;
  }
  if (path() === "/research" || path() === "/install") {
    reader(path() === "/research");
    return;
  }
  [works, studies] = await Promise.all([
    data(api("/api/discover")).then((x) => x.works),
    data(at("/studies/index.json")),
  ]);
  works = Object.keys(worksInfo)
    .map((id) => works.find((w) => w.assetId === id))
    .filter(Boolean);
  buildExplore();
  const selected = path().startsWith("/work/")
    ? works.find((w) => w.assetId === path().slice(6))
    : works[0];
  if (!selected) throw new Error("Unknown work");
  await select(selected);
}
$("language").onclick = () => {
  cn = !cn;
  try {
    localStorage.setItem("recite-language", cn ? "zh" : "en");
  } catch {}
  nav();
  if (current) {
    const query = $("search").value;
    const offset = $("rail").scrollLeft;
    const oldMode = mode;
    const oldView = ready
      ? {
          yaw: viewer.yaw,
          tilt: viewer.tilt,
          zoom: viewer.zoom,
          anchor: viewer.anchor,
          cut: $("slice").value,
        }
      : null;
    viewer?.dispose();
    loss = false;
    buildExplore();
    $("search").value = query;
    select(current).then(() => {
      if (oldView && ready) {
        Object.assign(viewer, {
          yaw: oldView.yaw,
          tilt: oldView.tilt,
          zoom: oldView.zoom,
          anchor: oldView.anchor,
        });
        $("slice").value = oldView.cut;
        setLayer(oldMode);
      }
      $("rail").scrollLeft = offset;
    });
  } else if (path() === "/creators") {
    void boot();
  } else reader(path() === "/research");
};
window.addEventListener("popstate", () => {
  const selected =
    works.find((w) => "/work/" + w.assetId === path()) || works[0];
  if (selected) select(selected);
  nav();
});
boot().catch(() => {
  $("app").innerHTML =
    '<div class="reading"><p>' +
    t("This work could not be loaded.", "暂时无法载入这件作品。") +
    '</p><a href="' +
    at("/") +
    '">' +
    t("Return to the collection", "返回建筑收藏") +
    " →</a></div>";
});
