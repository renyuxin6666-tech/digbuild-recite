'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const state = { assets: [], records: [], status: null, check: null, unit: null, busy: false, view: 'works' };
const unitLabels = { acquired: '副本已复验', executing: '正在执行', accepted: '本地采用已验证', rejected: '未通过验证', interrupted: '执行中断' };
const reasonLabels = {
  unsupported_requirement: '这项要求尚不能由当前探测验证', unsupported: '当前尚不支持验证这项条件',
  evidence_missing: '缺少可信探测证据', no_evidence: '缺少可信探测证据', missing_evidence: '缺少可信探测证据',
  object_not_found: '没有找到指定对象', missing_object: '没有找到指定对象',
  environment_changed: '运行环境已变化，需要重新检查', source_changed: '来源文件已变化，需要重新检查',
  no_trusted_evidence: '尚无适用的可信证据', budget_exhausted: '探测预算已用完',
  no_applicable_evidence: '尚无适用于当前模型与环境的证据', claim_only: '只有声明，还没有可信检查结果',
  scope_mismatch: '证据与当前模型或环境不匹配', conflicting_evidence: '检查结果存在冲突',
  probe_fails: '实际探测未通过', probe_holds: '实际探测已通过', support_incomplete: '条件依赖信息不完整',
  inconclusive: '探测尚不能确认这项条件',
};
const predicateLabels = {
  importable: '文件可由当前 Blender 打开', object_editable: '目标对象支持这项修改',
  native_controller_present: '所需的原生控制器存在', dependency_closure_complete: '必要依赖完整',
  units_verified: '模型单位可确认', license_permits: '声明的许可允许继续',
  env_compatible: '当前运行环境兼容', checkpoint_matches: '模型状态与检查点一致',
  ifc_entity_present: '指定 IFC 实体存在', storey_parametric: '楼层具备所需参数',
};
function unitLabel(unit) {
  if (unit.state === 'accepted' && unit.adoption?.state !== 'accepted') return '采用状态待核对';
  return unitLabels[unit.state] || unit.state || '状态未知';
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function empty(node) { node.replaceChildren(); }
function pill(text, type = 'subtle') { return el('span', `pill ${type}`, text); }
function formatBytes(bytes) {
  if (!Number.isFinite(Number(bytes))) return '大小未知';
  const value = Number(bytes);
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  if (value >= 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${value} B`;
}
function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { hour12: false });
}
function announce(message, isError = false) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.classList.toggle('error', isError);
  notice.hidden = !message;
}
function evidenceDetails(data, label = '查看证据与详细记录') {
  const details = el('details', 'evidence');
  details.append(el('summary', '', label), el('pre', '', JSON.stringify(data, null, 2)));
  return details;
}
function makeButton(text, callback, className = 'button secondary small') {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
}

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error('本地运行器没有返回有效数据，请检查它是否正在运行。'); }
  if (!response.ok || payload?.error) {
    const error = payload?.error;
    const message = typeof error === 'string' ? error : error?.message;
    const code = typeof error === 'object' ? error?.code : null;
    throw new Error([message || '操作未完成', code].filter(Boolean).join(' · '));
  }
  return payload;
}
function callTool(name, args) {
  return request('/api/tool', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Recite-Request': '1' }, body: JSON.stringify({ name, arguments: args }) });
}

function switchView(view) {
  if (!['works', 'continue', 'records'].includes(view)) view = 'works';
  state.view = view;
  for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== `view-${view}`;
  for (const button of document.querySelectorAll('[data-view]')) {
    const current = button.dataset.view === view;
    button.classList.toggle('active', current);
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
}
function showRegister() {
  switchView('works');
  $('#register-panel').hidden = false;
  $('#asset-file').focus();
}
function selectAsset(assetId) {
  $('#task-asset').value = assetId;
  clearCheck();
  switchView('continue');
  $('#object-name').focus();
}
function resumeUnit(unit) {
  state.check = null;
  state.unit = unit;
  $('#task-asset').value = unit.assetId;
  $('#object-name').value = unit.operation.objectName;
  ['#location-x', '#location-y', '#location-z'].forEach((selector, index) => { $(selector).value = unit.operation.location[index]; });
  $('#additional-requirements').value = '';
  switchView('continue');
  renderProgress();
}
function clearCheck() {
  state.check = null;
  state.unit = null;
  renderProgress();
}

function renderStatus() {
  const status = state.status;
  if (!status) return;
  $('#project-root').textContent = status.projectRoot || '项目目录未配置';
  $('#connection-dot').className = `status-dot ${status.runtime?.available ? 'online' : 'warning'}`;
  $('#connection-status').textContent = status.runtime?.available ? '本地运行器已就绪' : '运行器已连接 · Blender 未就绪';
  $('#footer-state').textContent = status.ledgerStatus === 'not_configured' ? '仅本地 · 未接入账本 · 未公开' : '本地工作台 · 账本状态见记录';
}

function renderAssets() {
  const grid = $('#assets-grid');
  empty(grid);
  $('#assets-count').textContent = state.assets.length;
  $('#works-summary').textContent = `${state.assets.length} 个本地作品`;
  $('#assets-empty').hidden = state.assets.length > 0;
  grid.hidden = state.assets.length === 0;
  const previous = $('#task-asset').value;
  empty($('#task-asset'));
  const initial = el('option', '', state.assets.length ? '请选择来源作品' : '请先登记一个作品');
  initial.value = '';
  $('#task-asset').append(initial);
  for (const asset of state.assets) {
    const option = el('option', '', asset.title || asset.assetId);
    option.value = asset.assetId;
    $('#task-asset').append(option);
    const card = el('article', 'asset-card');
    const cover = el('div', 'asset-cover');
    const emblem = el('div', 'file-emblem');
    emblem.setAttribute('aria-hidden', 'true');
    emblem.append(el('span', '', '◇'), el('small', '', 'BLENDER FILE'));
    cover.append(emblem, pill('本地登记 · 未公开'));
    const body = el('div', 'asset-body');
    const title = el('h3', '', asset.title || '未命名作品');
    const author = el('p', 'asset-author', `来自 ${asset.creator || '未填写创作者'}`);
    const metadata = el('div', 'asset-meta');
    const license = el('span', 'asset-license', asset.license || '未声明许可');
    license.title = '作者许可声明，尚未独立核验';
    metadata.append(license, el('span', '', formatBytes(asset.bytes)));
    const actions = el('div', 'asset-action');
    actions.append(el('small', '', '原文件保留'), makeButton('继续这个作品 ↗', () => selectAsset(asset.assetId), 'button text'));
    body.append(title, author, metadata, actions);
    card.append(cover, body);
    grid.append(card);
  }
  if (state.assets.some(asset => asset.assetId === previous)) $('#task-asset').value = previous;
  else if (state.assets.length === 1) $('#task-asset').value = state.assets[0].assetId;
}

function recordStatusPills(unit) {
  const row = el('div', 'status-row');
  const local = unit.localStatus === 'local_verified' ? '本地结果已验证' : unit.localStatus === 'staged_verified' ? '副本已复验' : '结果未验证';
  row.append(pill(local, ['local_verified', 'staged_verified'].includes(unit.localStatus) ? 'positive' : 'unknown'));
  row.append(pill(unit.ledgerStatus === 'not_configured' ? '未接入账本' : `账本：${unit.ledgerStatus || '状态未知'}`));
  row.append(pill('仅本地 · 未公开'));
  return row;
}
function renderRecords() {
  const list = $('#records-list');
  empty(list);
  $('#records-count').textContent = state.records.length;
  $('#records-empty').hidden = state.records.length > 0;
  for (const unit of [...state.records].reverse()) {
    const asset = unit.sourceAsset || state.assets.find(item => item.assetId === unit.assetId && item.version === unit.sourceVersion);
    const card = el('article', 'record-card');
    const header = el('div', 'record-header');
    header.append(el('h3', '', asset?.title || unit.assetId || '接续记录'), pill(unitLabel(unit), unit.state === 'accepted' && unit.adoption?.state === 'accepted' ? 'positive' : ['rejected', 'interrupted'].includes(unit.state) ? 'negative' : 'subtle'));
    card.append(header, el('p', 'record-subtitle', [unit.unitId, formatDate(unit.createdAt || unit.startedAt)].filter(Boolean).join(' · ')));
    const source = el('div', 'record-source');
    source.append(el('span', '', `来源：${asset?.creator || '记录中未提供作者'}`), el('code', '', unit.sourceVersion || '版本信息未提供'));
    if (asset?.webSource) source.append(el('span', '', `来源版本：${asset.webSource.handoff.source.identity}（任务单声明，文件已匹配）`));
    card.append(source, recordStatusPills(unit));
    if (unit.outputFile) card.append(el('p', 'record-output', `结果文件：${unit.outputFile}`));
    if (unit.error) card.append(el('p', 'record-output', `未完成原因：${typeof unit.error === 'object' ? JSON.stringify(unit.error) : unit.error}`));
    const actions = el('div', 'record-actions');
    const accepted = unit.state === 'accepted' && unit.adoption?.state === 'accepted';
    actions.append(el('span', 'muted', accepted ? `本地有效引用 ${Number(unit.effectiveReferenceCount) || 0}` : '尚未形成已验证采用'));
    if (unit.state === 'acquired' && unit.operation?.kind === 'set_object_location' && Array.isArray(unit.operation.location)) {
      actions.append(makeButton('继续这次修改 ↗', () => resumeUnit(unit)));
    }
    actions.append(makeButton('刷新记录', () => runAction('正在读取记录…', async () => {
      const current = await callTool('recite_get_record', { unitId: unit.unitId });
      upsertRecord(current);
      if (state.unit?.unitId === current.unitId) { state.unit = current; renderProgress(); }
      renderRecords();
      announce('记录已更新。');
    }), 'button text'));
    card.append(actions, evidenceDetails(unit));
    list.append(card);
  }
}
function upsertRecord(unit) {
  const index = state.records.findIndex(item => item.unitId === unit.unitId);
  if (index < 0) state.records.push(unit);
  else state.records[index] = unit;
}

function conditionFor(check, judgment) {
  const requirements = Array.isArray(check.requirements) ? check.requirements : check.requirements?.conditions || check.requirements?.requirements || [];
  return requirements.find(condition => condition.conditionKey === judgment.conditionKey || condition.key === judgment.conditionKey);
}
function conditionLabel(check, judgment, index) {
  const item = conditionFor(check, judgment);
  const name = item?.label || item?.description || item?.predicate || item?.kind;
  if (typeof name === 'string' && name) return predicateLabels[name] || name;
  return judgment.reason === 'unsupported_requirement' ? '额外要求：当前尚不能验证' : `${judgment.hard === false ? '参考条件' : '必要条件'} ${index + 1}`;
}
function setStep(activeIndex) {
  [...document.querySelectorAll('#steps li')].forEach((item, index) => {
    item.classList.toggle('done', index < activeIndex);
    item.classList.toggle('current', index === activeIndex);
    if (index === activeIndex) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}
function isEligible(check) {
  if (check?.verdict !== 'eligible' || !check.checkId) return false;
  const judgments = check.judgmentSet?.judgments;
  if (!Array.isArray(judgments)) return false;
  const hard = judgments.filter(item => item.hard !== false);
  return hard.length > 0 && hard.every(item => item.value === 'TRUE');
}
function renderProgress() {
  const content = $('#progress-content');
  empty(content);
  const badge = $('#verdict-badge');
  badge.className = 'pill subtle';
  $('#next-action').hidden = true;
  $('#acquire-button').hidden = true;
  $('#execute-button').hidden = true;
  setStep(0);
  if (state.unit) {
    const unit = state.unit;
    const accepted = unit.state === 'accepted' && unit.adoption?.state === 'accepted';
    badge.textContent = unitLabel(unit);
    badge.className = `pill ${accepted ? 'positive' : ['rejected', 'interrupted'].includes(unit.state) ? 'negative' : 'subtle'}`;
    $('#progress-subtitle').textContent = '每一步的状态都来自本地运行记录。';
    const heading = accepted ? '修改已完成，本地结果已验证。' : unit.state === 'acquired' ? '独立副本已完成本地复验。' : unit.state === 'executing' ? '正在执行并检查结果。' : '这次接续尚未完成。';
    content.append(el('h3', 'result-heading', heading));
    content.append(el('p', 'result-copy', accepted ? '来源与实际使用已记录。公开发布与账本确认仍需各自完成。' : unit.state === 'acquired' ? '下一步将执行已检查的修改，并重新打开结果进行验证。' : '请查看下方记录中的原因；没有通过验证的结果不会形成已验证采用。'));
    if (unit.operation?.kind === 'set_object_location' && Array.isArray(unit.operation.location)) {
      content.append(el('p', 'task-hint', `本次固定修改：将「${unit.operation.objectName}」移至 ${unit.operation.location.join(' / ')}（X / Y / Z）。`));
    }
    if (unit.outputFile || unit.workingFile) content.append(el('div', 'result-path', `${unit.outputFile ? '结果' : '工作副本'}：${unit.outputFile || unit.workingFile}`));
    content.append(recordStatusPills(unit));
    if (accepted) content.append(el('p', 'task-hint', `本次本地有效引用：${Number(unit.effectiveReferenceCount) || 0}。下载和失败尝试不计为采用。`));
    if (unit.error) content.append(el('p', 'task-hint', `原因：${typeof unit.error === 'object' ? JSON.stringify(unit.error) : unit.error}`));
    content.append(evidenceDetails(unit));
    setStep(accepted ? 3 : unit.state === 'acquired' ? 2 : 3);
    if (unit.state === 'acquired') {
      $('#next-action').hidden = false;
      $('#execute-button').hidden = false;
    }
    return;
  }
  const check = state.check;
  if (!check) {
    badge.textContent = '尚未检查';
    $('#progress-subtitle').textContent = '开始前，先确认模型能完成这项修改。';
    const waiting = el('div', 'waiting-state');
    waiting.append(el('span', '', '↗'), el('p', '', '选择一个作品，写下具体修改。条件和结果会显示在这里。'));
    content.append(waiting);
    return;
  }
  const eligible = isEligible(check);
  badge.textContent = eligible ? '条件已通过' : check.verdict === 'rejected' ? '条件未通过' : '仍有未知条件';
  badge.className = `pill ${eligible ? 'positive' : check.verdict === 'rejected' ? 'negative' : 'unknown'}`;
  $('#progress-subtitle').textContent = eligible ? '已完成这项任务的条件检查。可以获取独立副本。' : '尚不能自动继续。未知条件会保留，不会视为通过。';
  const list = el('ul', 'condition-list');
  for (const [index, judgment] of (check.judgmentSet?.judgments || []).entries()) {
    const value = ['TRUE', 'FALSE', 'UNKNOWN'].includes(judgment.value) ? judgment.value : 'UNKNOWN';
    const item = el('li');
    const copy = el('div', 'condition-copy');
    copy.append(el('strong', '', conditionLabel(check, judgment, index)));
    const reason = conditionFor(check, judgment)?.predicate === 'license_permits'
      ? (value === 'TRUE' ? '许可声明符合当前规则；权利归属尚未独立核验' : '许可声明尚不满足当前规则；权利归属尚未独立核验')
      : reasonLabels[judgment.reason] || judgment.reason;
    if (reason) copy.append(el('small', '', reason));
    item.append(el('span', `condition-icon ${value.toLowerCase()}`, value === 'TRUE' ? '✓' : value === 'FALSE' ? '×' : '?'), copy, pill(value === 'TRUE' ? '已通过' : value === 'FALSE' ? '未通过' : '未知', value === 'TRUE' ? 'positive' : value === 'FALSE' ? 'negative' : 'unknown'));
    list.append(item);
  }
  content.append(list);
  if (!list.childElementCount) content.append(el('p', 'task-hint', '尚未返回可识别的条件证据，请查看详细记录。'));
  content.append(evidenceDetails(check, '查看条件、探测与证据'));
  if (eligible) {
    setStep(1);
    $('#next-action').hidden = false;
    $('#acquire-button').hidden = false;
  }
}

async function refresh() {
  const [status, assets, records] = await Promise.all([request('/api/status'), request('/api/assets'), request('/api/records')]);
  state.status = status;
  state.assets = Array.isArray(assets) ? assets : Array.isArray(assets.assets) ? assets.assets : [];
  state.records = Array.isArray(records) ? records : Array.isArray(records.records) ? records.records : [];
  $('#connection-error').hidden = true;
  renderStatus();
  renderAssets();
  renderRecords();
  if (state.unit) {
    state.unit = state.records.find(unit => unit.unitId === state.unit.unitId) || state.unit;
    renderProgress();
  }
}
function setBusy(busy) {
  state.busy = busy;
  $('#register-form fieldset').disabled = busy;
  $('#task-form fieldset').disabled = busy;
  $('#refresh').disabled = busy;
  $('#acquire-button').disabled = busy;
  $('#execute-button').disabled = busy;
  $('#task-progress').setAttribute('aria-busy', String(busy));
}
async function runAction(message, operation) {
  if (state.busy) return;
  setBusy(true);
  announce(message);
  try { await operation(); }
  catch (error) {
    announce(error.message || '操作未完成，请检查本地运行器。', true);
    if (state.unit?.unitId) {
      try {
        const current = await callTool('recite_get_record', { unitId: state.unit.unitId });
        state.unit = current;
        upsertRecord(current);
        renderProgress();
        renderRecords();
      } catch { /* Preserve the last received state; the visible error remains authoritative. */ }
    }
  } finally { setBusy(false); }
}

for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => switchView(button.dataset.view));
$('#show-register').addEventListener('click', showRegister);
$('#empty-register').addEventListener('click', showRegister);
$('#close-register').addEventListener('click', () => { $('#register-panel').hidden = true; });
$('#start-continuing').addEventListener('click', () => switchView('continue'));
$('#refresh').addEventListener('click', () => runAction('正在刷新本地状态…', async () => { await refresh(); announce('本地状态已更新。'); }));
window.addEventListener('hashchange', () => switchView(location.hash.slice(1)));
$('#task-form').addEventListener('input', () => { if (!state.busy) clearCheck(); });
$('#task-form').addEventListener('change', () => { if (!state.busy) clearCheck(); });
$('#register-form').addEventListener('submit', event => {
  event.preventDefault();
  const args = { file: $('#asset-file').value.trim(), title: $('#asset-title').value.trim(), creator: $('#asset-creator').value.trim(), license: $('#asset-license').value.trim() };
  if (Object.values(args).some(value => !value)) { announce('请填写文件路径、作品名称、创作者与许可。', true); return; }
  if (!args.file.toLowerCase().endsWith('.blend')) { announce('第一版需要项目内的 .blend 文件。', true); return; }
  runAction('正在登记本地作品…', async () => {
    await callTool('recite_register_asset', args);
    await refresh();
    $('#register-form').reset();
    $('#register-panel').hidden = true;
    announce('作品已登记到本地。文件未上传，作品未公开。');
  });
});
$('#task-form').addEventListener('submit', event => {
  event.preventDefault();
  const assetId = $('#task-asset').value;
  const objectName = $('#object-name').value.trim();
  const locationValues = ['#location-x', '#location-y', '#location-z'].map(selector => Number($(selector).value));
  if (!assetId || !objectName || locationValues.some(value => !Number.isFinite(value))) { announce('请选择作品，并填写对象名称与有效坐标。', true); return; }
  const args = { assetId, operation: { kind: 'set_object_location', objectName, location: locationValues }, additionalRequirements: $('#additional-requirements').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean), budgetSeconds: 60 };
  runAction('正在检查模型与修改条件…', async () => {
    state.unit = null;
    state.check = null;
    renderProgress();
    state.check = await callTool('recite_check_task', args);
    renderProgress();
    announce(isEligible(state.check) ? '必要条件已通过，可以获取独立副本。' : '条件检查已完成；仍有未知或未通过的条件，尚不能自动继续。');
  });
});
$('#acquire-button').addEventListener('click', () => {
  if (!isEligible(state.check)) { announce('请先完成必要条件检查。', true); return; }
  runAction('正在获取并复验独立副本…', async () => {
    state.unit = await callTool('recite_acquire', { checkId: state.check.checkId });
    upsertRecord(state.unit);
    renderProgress();
    renderRecords();
    announce(state.unit.state === 'acquired' ? '独立副本已完成本地复验，可以执行这次修改。' : '获取状态已更新，请查看记录。');
  });
});
$('#execute-button').addEventListener('click', () => {
  if (state.unit?.state !== 'acquired') { announce('需要先取得已复验的工作副本。', true); return; }
  runAction('正在执行修改并重新打开结果验证…', async () => {
    state.unit = await callTool('recite_execute', { unitId: state.unit.unitId });
    upsertRecord(state.unit);
    renderProgress();
    renderRecords();
    announce(state.unit.state === 'accepted' && state.unit.adoption?.state === 'accepted' ? '修改通过了本地验证，来源与采用记录已保存。' : '执行结束，但尚未形成已验证采用。请查看具体记录。', state.unit.state !== 'accepted');
  });
});

switchView(location.hash.slice(1));
refresh().catch(error => {
  $('#connection-dot').className = 'status-dot offline';
  $('#connection-status').textContent = '本地运行器连接失败';
  $('#connection-error').hidden = false;
  $('#connection-error').textContent = error.message || '无法读取本地状态。确认运行器已启动后，点击右上角刷新。';
  $('#works-summary').textContent = '尚未载入作品';
  $('#project-root').textContent = '未连接';
});
