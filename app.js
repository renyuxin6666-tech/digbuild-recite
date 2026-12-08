const app = document.querySelector('#app');
const mount = document.querySelector('meta[name="recite-mount"]')?.content || '';
const route = pathname => mount + pathname;
const staticSite = document.querySelector('meta[name="recite-static"]') !== null;
const state = { session: null, community: null, health: null };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function clear(node) { node.replaceChildren(); }

async function api(pathname, options = {}) {
  const response = await fetch(route(staticSite ? pathname + '.json' : pathname), {
    method: options.method || 'GET',
    headers: options.body ? { 'content-type': 'application/json' } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(body.message || '请求失败'), { status: response.status, body });
  return body;
}

function go(href) {
  history.pushState({}, '', href);
  render();
}

function shortId(id) {
  if (!id) return '';
  return id.length > 22 ? `${id.slice(0, 14)}…${id.slice(-4)}` : id;
}

async function refresh() {
  state.health = await api('/api/health');
  if (state.health.showcase) {
    document.querySelector('#ledger-foot').textContent = '作品展示与本地交接';
    document.querySelector('.foot span').textContent = 'DIGBUILD · ReCite';
    document.querySelector('.who').hidden = true;
    for (const link of document.querySelectorAll('[data-demo-only]')) link.hidden = true;
    return;
  }
  document.querySelector('#ledger-foot').textContent = `账本适配器：${state.health.ledgerBackend}（不是 Fabric）`;
  try { state.session = await api('/api/session'); } catch { state.session = null; }
  state.community = await api('/api/community');
  document.querySelector('#community-chip').textContent = state.community.displayName ? `社区：${state.community.displayName}` : '社区：未设置';
  document.querySelector('#credit-chip').textContent = state.session ? `署名：${shortId(state.session.creatorId)}` : '署名：未配对';
  document.querySelector('#home-link').hidden = !state.session;
  document.querySelector('#logout').hidden = !state.session;
  if (state.session) document.querySelector('#home-link').href = `/creator/${encodeURIComponent(state.session.creatorId)}`;
}

function shell(kicker, title, lede) {
  clear(app);
  const hero = el('section', 'module gray');
  const copy = el('div', 'center');
  if (kicker) copy.append(el('p', 'kicker', kicker));
  copy.append(el('h1', 'display', title));
  if (lede) copy.append(el('p', 'sub', lede));
  hero.append(copy);
  app.append(hero);
  return hero;
}

function feature(work, tone) {
  const section = el('section', `module feature ${tone}`);
  const copy = el('div', 'center');
  copy.append(el('h2', 'display', work.displayTitle));
  copy.append(el('p', 'sub', work.note));
  const more = el('a', 'more', '了解更多');
  more.href = route('/work/' + encodeURIComponent(work.assetId) + (staticSite ? '/' : ''));
  copy.append(more);
  const fine = work.portfolio
    ? (work.previewKind === 'official-jpeg' ? '官方渲染封面 · 不是模型文件 · 不是引用' : '生成的封面预览，不是官方渲染，也不是模型文件 · 不是引用')
    : `精选 · 不是引用 · 喜欢 ${work.likes} · 不是引用`;
  copy.append(el('p', 'fine', fine));
  section.append(copy, cover(work));
  return section;
}

function cover(work) {
  const image = el('img');
  image.src = route(work.previewUrl + (staticSite ? (work.previewKind === 'official-jpeg' ? '.jpg' : '.svg') : ''));
  image.loading = 'lazy';
  image.alt = `${work.displayTitle} 的封面预览，不是模型文件`;
  return image;
}

function socialPills(work) {
  const pills = el('div', 'pills');
  pills.append(el('span', 'pill', work.licence));
  if (work.featured) pills.append(el('span', 'pill blue', '精选 · 不是引用'));
  pills.append(el('span', 'pill', `喜欢 ${work.likes} · 不是引用`));
  return pills;
}

async function renderDiscover() {
  shell('', '发现建筑作品', '浏览 AI 建筑重建，查找可接续的版本。');
  const { works } = await api('/api/discover');
  const list = el('div');
  const filters = el('div', 'filters center');
  const search = el('input');
  search.type = 'search';
  search.placeholder = '搜索作品或建筑名';
  search.setAttribute('aria-label', '搜索作品或建筑名');
  const category = el('select');
  category.setAttribute('aria-label', '作品类型');
  for (const [value, label] of [['all', '全部作品'], ['portfolio', '建筑重建'], ['fixture', '协议演示']]) {
    if (value !== 'all' && !works.some(work => work[value])) continue;
    const option = el('option', '', label);
    option.value = value;
    category.append(option);
  }
  const count = el('p', 'fine');
  count.setAttribute('role', 'status');
  function update() {
    const query = search.value.trim().toLowerCase();
    const matches = works.filter(work =>
      (category.value === 'all' || work[category.value]) &&
      [work.displayTitle, work.directoryTitle, ...(work.card?.aliases || [])].some(value => value?.toLowerCase().includes(query)));
    count.textContent = matches.length + ' 件作品';
    list.replaceChildren(...matches.map((work, index) => feature(work, index % 2 ? 'gray' : 'white')));
    if (!matches.length) list.append(el('p', 'center muted', '没有找到匹配的作品。'));
  }
  search.addEventListener('input', update);
  category.addEventListener('change', update);
  filters.append(search, category, count);
  app.append(filters, list);
  update();
}

function handoffPanel(work, handoff) {
  const section = el('section', 'module gray');
  const content = el('div', 'side');
  section.append(content);
  content.append(el('h2', '', '在 Codex 中登记来源'));
  if (!handoff) {
    content.append(el('p', 'muted', '该作品提供预览。登记来源需要作者提供所选版本的本地文件。'));
    return section;
  }
  const card = work.card;
  content.append(el('p', '', card.version + ' · ' + card.licence));
  if (card.fit?.intended?.length) content.append(el('p', '', '适用范围 · ' + card.fit.intended.join('、')));
  content.append(el('p', 'muted', '确认你已获授权并持有该版本，再用 ReCite 登记项目里的文件。登记会核对文件名、SHA-256 和字节数。接续资格由运行器另行检查。'));
  const install = el('a', 'more', '查看插件安装说明');
  install.href = route(staticSite ? '/install/' : '/install');
  const download = el('a', 'more', '保存交接 JSON');
  download.href = route('/api/works/' + encodeURIComponent(work.assetId) + (staticSite ? '/handoff.json' : '/handoff?target=codex'));
  download.download = work.assetId + '-handoff.json';
  const actions = el('div', 'handoff-actions');
  actions.append(install, download);
  content.append(actions);
  const details = el('details');
  details.append(el('summary', '', '文件与交接详情'));
  if (card.selectedAsset.pathInDelivery) details.append(el('p', 'muted', '原交付相对路径 · ' + card.selectedAsset.pathInDelivery));
  if (card.fit?.notFor?.length) details.append(el('p', 'muted', '使用限制 · ' + card.fit.notFor.join('、')));
  if (card.sources?.length) details.append(el('p', 'muted', '来源 · ' + card.sources.join('；')));
  details.append(el('pre', '', JSON.stringify(handoff, null, 2)));
  content.append(details);
  return section;
}

function renderInstall() {
  shell('', '安装 ReCite', '使用 Codex 桌面应用或命令行。需要 Node.js 20 或更新版本。');
  const content = el('div', 'side install');
  const download = el('a', 'more', '获取 GitHub 安装包');
  download.href = 'https://github.com/renyuxin6666-tech/digbuild-recite/releases/tag/v0.2.1';
  const steps = el('ol');
  for (const step of [
    '下载并解压 recite-codex-preview.zip。想先体验的话，也可以在 Codex 的插件目录安装后搜索展示作品。',
    '在终端进入解压目录，运行 codex plugin marketplace add .。',
    '在 Codex 桌面的插件目录选择 DIGBUILD · ReCite 预览并安装，然后打开新的项目对话。',
    '按安装包说明为项目配置模型目录，再将交接 JSON 和本地 .blend 的相对路径交给 ReCite。',
  ]) steps.append(el('li', '', step));
  content.append(download, steps, el('p', 'muted', '插件可公开下载。接续所需的源模型由作者单独授权与交付。'));
  app.append(content);
}

async function renderWork(assetId) {
  const data = await api(`/api/works/${encodeURIComponent(assetId)}`);
  const work = data.work;
  clear(app);
  const stage = el('section', 'module white feature');
  stage.append(cover(work));
  const copy = el('div', 'center');
  const fine = work.portfolio
    ? (work.previewKind === 'official-jpeg' ? '官方渲染封面 · 不是模型文件 · 不是引用' : '生成的封面预览，不是官方渲染，也不是模型文件 · 不是引用')
    : `精选 · 不是引用 · 喜欢 ${data.social.likes} · 不是引用`;
  copy.append(el('p', 'fine', fine));
  copy.append(el('h1', 'display', work.displayTitle));
  copy.append(el('p', 'sub', work.note));
  const like = el('button', 'quiet-btn', '喜欢');
  like.type = 'button';
  like.addEventListener('click', async () => {
    try {
      await api(`/api/works/${encodeURIComponent(assetId)}/like`, { method: 'POST', body: {} });
      render();
    } catch (error) { alert(error.message); }
  });
  if (!state.health.showcase) copy.append(like);
  const fold = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '目录与摘要';
  fold.append(summary);
  fold.append(el('p', 'muted', `目录标题 ${work.directoryTitle || '尚未公告'} · 许可 ${work.licence}`));
  fold.append(el('p', 'muted', `署名 ${work.creatorId}`));
  fold.append(el('p', 'muted', work.manifestDigest || '公告之后才会有摘要。'));
  fold.append(el('p', 'muted', work.digestKind === 'public-note' ? '这条摘要覆盖公开说明和预览，不是模型文件。' : '摘要来自目录里的公开描述，本站不保存模型。'));
  if (data.directoryEntry) fold.append(el('p', 'muted', `目录成员 ${data.directoryEntry.memberCount}，${data.directoryEntry.totalBytes} 字节。没有文件内容。`));
  copy.append(fold);
  stage.append(copy);
  app.append(stage, handoffPanel(work, data.handoff));

  const talk = el('section', 'module gray');
  const talkInner = el('div', 'talk');
  talkInner.append(el('h2', '', '讨论'));
  talkInner.append(el('p', 'muted', '社区昵称不是署名密钥。讨论不会被记成引用。'));
  talk.append(talkInner);
  if (!state.health.showcase) app.append(talk);
  const thread = talkInner;
  for (const post of data.discussion) {
    const item = el('article', 'post');
    item.append(el('div', 'avatar', post.communityName.slice(0, 1)));
    const body = el('div');
    const who = post.version ? `${post.communityName} · ${post.version}` : post.communityName;
    body.append(el('strong', '', who));
    body.append(el('p', '', post.text));
    item.append(body);
    thread.append(item);
  }
  const form = el('form', 'composer');
  const name = el('input');
  name.maxLength = 40;
  name.placeholder = '社区昵称';
  name.value = state.community?.displayName || '';
  const text = el('textarea');
  text.maxLength = 500;
  text.placeholder = '接着说。不要贴模型。';
  const version = el('select');
  version.setAttribute('aria-label', '讨论关联版本');
  for (const value of [''].concat(work.versions.map(entry => entry.version))) {
    const option = el('option', '', value || '整个作品');
    option.value = value;
    version.append(option);
  }
  version.value = work.versions[0]?.version || '';
  if (!data.discussion.length) thread.append(el('p', 'muted', '你可以围绕该版本提出第一个问题。'));
  const line = el('div', 'row');
  line.append(name, version);
  form.append(line, text);
  const send = el('button', 'button large', '发送');
  send.type = 'submit';
  form.append(send);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      if (!state.community.displayName || state.community.displayName !== name.value.trim()) {
        await api('/api/community', { method: 'POST', body: { displayName: name.value.trim() } });
      }
      await api(`/api/works/${encodeURIComponent(assetId)}/discussion`, { method: 'POST', body: { text: text.value, version: version.value } });
      render();
    } catch (error) { alert(error.message); }
  });
  thread.append(form);

  const versions = el('section', 'module white');
  const side = el('div', 'side');
  side.append(el('h2', '', '来源与版本'));
  if (work.fixture) side.append(el('p', 'muted', '以下记录来自协议演示。'));
  for (const version of work.versions) {
    const row = el('div', 'version');
    row.append(el('strong', '', version.version));
    row.append(el('p', 'muted', version.label));
    side.append(row);
  }
  versions.append(side);
  app.append(versions);


}

function label(text, field) {
  const node = el('label', '', text);
  node.append(field);
  return node;
}

async function renderPublish() {
  shell('发布', '四个字段', '标题、许可、封面、一句说明。没有封面时，用一张生成的建筑海报代替。未配对署名密钥，不会写入目录。');
  const form = el('form', 'stack');
  const title = el('input');
  title.required = true;
  title.maxLength = 80;
  title.placeholder = '例如 北院檐口';
  const licence = document.createElement('select');
  for (const item of ['CC-BY-4.0', 'CC0-1.0', 'CC-BY-SA-4.0', 'MIT']) {
    const option = document.createElement('option');
    option.value = item;
    option.textContent = item;
    licence.append(option);
  }
  const note = el('textarea');
  note.required = true;
  note.maxLength = 280;
  note.placeholder = '这一版公开说明。不要粘贴模型。';
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
  file.hidden = true;
  const pick = el('button', 'button quiet', '选择封面');
  pick.type = 'button';
  const chosen = el('span', 'muted', '不选则用生成海报，不是模型渲染');
  pick.addEventListener('click', () => file.click());
  file.addEventListener('change', () => { chosen.textContent = file.files[0] ? file.files[0].name : '还没有选择预览'; });
  const cover = el('div', 'pills');
  cover.append(pick, chosen, file);
  form.append(label('标题', title), label('许可', licence), label('封面预览', cover), label('版本说明', note));
  const button = el('button', 'button large', state.session ? '公告这一版' : '先配对署名密钥');
  button.type = 'submit';
  form.append(button);
  form.append(el('p', 'muted', state.session
    ? '目录里只有标题、许可和摘要。封面另外保存，不是模型托管。'
    : '未配对时不会写入目录。社区昵称不能完成这一步。'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.session) { go('/pair'); return; }
    const chosenFile = file.files && file.files[0];
    if (chosenFile && chosenFile.size > 200 * 1024) { alert('预览需要小于 200 KiB。'); return; }
    let binary = '';
    if (chosenFile) {
      const bytes = new Uint8Array(await chosenFile.arrayBuffer());
      for (const byte of bytes) binary += String.fromCharCode(byte);
    }
    try {
      const result = await api('/api/publish', {
        method: 'POST',
        body: {
          title: title.value, licence: licence.value, note: note.value,
          ...(chosenFile ? { previewType: chosenFile.type || 'application/octet-stream', previewBase64: btoa(binary) } : {}),
        },
      });
      go(`/work/${encodeURIComponent(result.assetId)}`);
    } catch (error) { alert(error.message); }
  });
  const sheet = el('section', 'module white');
  const hold = el('div', 'narrow');
  hold.append(form);
  sheet.append(hold);
  app.append(sheet);
}

async function renderCreator(creatorId) {
  const id = creatorId || state.session?.creatorId;
  if (!id) {
    shell('主页', '创作者', '配对署名密钥后，社交信号和账本引用并排出现，并且分开标注。');
    app.append(el('p', 'empty', '还没有署名身份。社区昵称不会出现在引用栏里。'));
    return;
  }
  const data = await api(`/api/creators/${encodeURIComponent(id)}/home`);
  shell('创作者', data.displayName || '未设置显示名', '左边是社交信号，右边是账本规则 v2 的只读投影。喜欢、精选和下载都不是引用。');
  app.append(el('p', 'center fine', `署名身份 ${shortId(data.creatorId)}。显示名不参与归属。`));
  const split = el('div', 'split');
  const social = el('section', 'column');
  social.append(el('h2', '', '社交信号'));
  social.append(el('p', 'muted', data.social.label));
  social.append(el('p', 'stat', String(data.social.likes)));
  social.append(el('p', 'muted', `喜欢 · 讨论 ${data.social.discussions} · 精选 ${data.social.featured}`));
  social.append(el('p', 'muted', '演示数字，不进入账本，也不能加成引用。'));
  const ledger = el('section', 'column');
  ledger.append(el('h2', '', '账本引用'));
  ledger.append(el('p', 'muted', data.ledgerProjection.rule));
  ledger.append(el('p', 'stat', String(data.ledgerProjection.effectiveCitations.length)));
  ledger.append(el('p', 'muted', '有效引用'));
  ledger.append(el('p', 'muted', `已记录、未计为引用 ${data.ledgerProjection.recordedNotCounted.length}`));
  ledger.append(el('p', 'muted', `我公告的版本 ${data.ledgerProjection.versionsPublished.length} · 我发出的授权 ${data.ledgerProjection.grantsIssued.length} · 我收到的授权 ${data.ledgerProjection.grantsReceived.length}`));
  ledger.append(el('p', 'muted', '同一工作单元里，同一个来源版本最多一次有效引用。本地 effectiveReferenceCount 不在这里。'));
  for (const row of data.ledgerProjection.effectiveCitations) {
    ledger.append(el('p', '', `${row.sourceTitle || row.sourceAssetId} · 有效引用 · ${row.attempts} 次尝试只计 1`));
  }
  for (const row of data.ledgerProjection.recordedNotCounted) {
    ledger.append(el('p', 'muted', `${row.sourceTitle || row.sourceAssetId} · 已记录，未计为引用`));
  }
  split.append(social, ledger);
  app.append(split);
  const limits = el('section', 'talk');
  limits.append(el('h2', '', '这版还没有的能力'));
  for (const line of [
    '通用受控运行器：没有。',
    '构件级来源：没有。受控运行器只覆盖一个模型上的一次修改。真实使用测试用的是精简凭据（来源版本、结果版本、被修改的构件、检查报告），没有读取构件。',
    'IFC 探针目录：没有。',
    '这里只显示和当前账本对得上的记录。缓存若不一致，以账本为准。',
    '本地插件的 effectiveReferenceCount 属于 recite-local-v0.1，不是账本规则 v2，不在这一栏。',
    '下载不是贡献，也不显示。没有通证奖励。',
    '没有 Fabric 联盟链、Agent Card 或 A2A 任务。当前账本适配器是内存演示。',
  ]) limits.append(el('p', 'muted', line));
  app.append(limits);
}

async function renderPair() {
  shell('署名', '用密钥签名，不用密码', '网站发一次挑战，插件用清单上的 Ed25519 密钥签名。显示名不是归属。组织节点密钥也不是创作者密钥。');
  const fixtures = el('div', 'split');
  if (state.health.demo) {
    const data = await api('/api/demo/fixtures');
    for (const fixture of data.fixtures) {
      const pad = el('article', 'column');
      pad.append(el('h2', '', fixture.label));
      pad.append(el('p', 'muted', fixture.creatorId));
      pad.append(el('p', 'muted', '私钥留在演示进程里，不会发到页面。'));
      const button = el('button', 'button large', `以 ${fixture.label} 的密钥签名`);
      button.type = 'button';
      button.addEventListener('click', async () => {
        await api('/api/demo/pair', { method: 'POST', body: { creatorId: fixture.creatorId } });
        await refresh();
        go(`/creator/${encodeURIComponent(fixture.creatorId)}`);
      });
      pad.append(button);
      fixtures.append(pad);
    }
  }
  app.append(fixtures);
  app.append(el('p', 'muted', '插件路径：recite_console_configure，然后 recite_console_pair。公告仍然要先在本机批准。'));
}

async function renderDirectory() {
  shell('目录', '公开元数据', '只有标题、许可、谓词和摘要。目录拒绝文件字节。缓存和账本不一致时，以账本为准。');
  const data = await api('/api/directory');
  app.append(el('p', 'muted', `${data.entries.length} 条。模型字节：无。`));
  const grid = el('div', 'split');
  for (const entry of data.entries) {
    const pad = el('article', 'column');
    pad.append(el('h2', '', entry.title));
    pad.append(el('p', 'muted', `${entry.assetId} @ ${entry.version}`));
    pad.append(el('p', 'muted', entry.creatorId));
    pad.append(el('p', 'muted', entry.manifestDigest));
    pad.append(el('p', 'muted', `成员 ${entry.memberCount}。无文件字节。`));
    const link = el('a', '', '打开作品页');
    link.href = `/work/${encodeURIComponent(entry.assetId)}`;
    pad.append(link);
    grid.append(pad);
  }
  app.append(grid);
}

function renderWorkbench() {
  shell('工作台', '接续发生在你的电脑上', '发现页负责看和谈。改模型仍然走本机插件，这个网站不接收模型文件。');
  const column = el('section', 'narrow');
  const steps = [
    '我的作品：只登记你选中的项目文件。登记不会上传。',
    '继续创作：当前只有一种受控修改，移动一个对象的位置。',
    '来源与记录：本地验证、账本和公开发布是三件不同的事。',
    '讨论里的固定版本说明可以交给 recite_register_handoff。它要核对文件哈希和大小，而且没有网站签名。',
    '通过之后，再用署名密钥公告新版本。来源关系在账本投影里单独计算。',
    '本地的 effectiveReferenceCount 属于 recite-local-v0.1，不是这里的引用。',
  ];
  for (const step of steps) column.append(el('p', 'version', step));
  column.append(el('p', 'muted', '启动本地控制台：node packages/recite-client/src/console.mjs --project-root <项目> --blender <Blender>。没有打包安装器，也没有 A2A 任务。'));
  app.append(column);
}

async function render() {
  const path = location.pathname.slice(mount.length).replace(/\/$/, '') || '/';
  try {
    await refresh();
    if (path === '/' ) await renderDiscover();
    else if (path.startsWith('/work/')) await renderWork(decodeURIComponent(path.slice('/work/'.length)));
    else if (path === '/install') renderInstall();
    else if (state.health.showcase) await renderDiscover();
    else if (path === '/publish') await renderPublish();
    else if (path === '/creator') await renderCreator();
    else if (path.startsWith('/creator/')) await renderCreator(decodeURIComponent(path.slice('/creator/'.length)));
    else if (path === '/pair') await renderPair();
    else if (path === '/directory') await renderDirectory();
    else if (path === '/workbench') renderWorkbench();
    else await renderDiscover();
  } catch (error) {
    clear(app);
    app.append(el('p', 'empty', error.message));
  }
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || link.hasAttribute('download') || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  go(link.getAttribute('href'));
});
document.querySelector('#logout').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST', body: {} });
  go('/pair');
});
window.addEventListener('popstate', render);
render();
