/* ============================================================
 * novel-story-tool 前端逻辑
 * 原生 JS，无构建步骤。所有 AI 请求都走后端接口。
 * ============================================================ */

/* ------------------------------ 基础工具 ------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** 作品篇幅：值 → 中文标签，与后端 store.js 保持一致 */
const LENGTH_LABELS = { long: '长篇', medium: '中篇', short: '短篇' };
const LENGTH_OPTIONS = [
  ['long', '长篇'],
  ['medium', '中篇'],
  ['short', '短篇']
];

function lengthLabel(type) {
  return LENGTH_LABELS[type] || LENGTH_LABELS.long;
}

/** 生成篇幅下拉框，selected 为当前值 */
function lengthSelectHtml(id, selected) {
  const current = LENGTH_LABELS[selected] ? selected : 'long';
  return `<select class="select" id="${id}">
    ${LENGTH_OPTIONS.map(([v, label]) => `<option value="${v}" ${v === current ? 'selected' : ''}>${label}</option>`).join('')}
  </select>`;
}

/** HTML 转义，防止用户内容破坏结构 */
function h(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(message, type = '') {
  const wrap = $('#toastWrap');
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  wrap.appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transition = 'opacity .25s';
    setTimeout(() => node.remove(), 260);
  }, 2600);
}

/**
 * 把浏览器层的网络异常翻译成中文可操作提示。
 * fetch 在服务未启动时会抛 "Failed to fetch"，直接展示给用户没有任何指导意义。
 */
function friendlyFetchError(err) {
  const msg = String((err && err.message) || err || '');
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|ERR_CONNECTION/i.test(msg)) {
    return new Error('无法连接到本地服务，请确认后端已启动（在项目目录运行 npm start 或 node server.js）');
  }
  return err instanceof Error ? err : new Error(msg || '请求失败');
}

/** 统一请求封装 */
async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw friendlyFetchError(e);
  }
  let json;
  try {
    json = await res.json();
  } catch (e) {
    throw new Error('服务端返回异常，请检查后端是否运行');
  }
  if (!json.ok) throw new Error(json.message || '请求失败');
  return json.data;
}

/** 打开弹窗，返回 { root, close } */
function openModal({ title, body, footer = '', wide = false }) {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}">
      <div class="modal-head">
        <h3>${h(title)}</h3>
        <button class="modal-close" data-close>×</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  $('#modalRoot').appendChild(mask);
  const close = () => mask.remove();
  mask.addEventListener('click', (e) => {
    if (e.target === mask || e.target.hasAttribute('data-close')) close();
  });
  return { root: mask, close };
}

/** 确认对话框 */
function confirmDialog(text, okLabel = '确认') {
  return new Promise((resolve) => {
    const { root, close } = openModal({
      title: '请确认',
      body: `<p style="margin:0;font-size:14px">${h(text)}</p>`,
      footer: `<button class="btn" data-no>取消</button><button class="btn btn-primary" data-yes>${h(okLabel)}</button>`
    });
    $('[data-no]', root).onclick = () => { close(); resolve(false); };
    $('[data-yes]', root).onclick = () => { close(); resolve(true); };
  });
}

/* ------------------------------ 全局状态 ------------------------------ */

const state = {
  projects: [],
  project: null,
  view: 'overview',
  selectedRelationId: null,
  charQuery: '',
  // 角色页按势力筛选：空字符串表示全部
  charFaction: '',
  // 从教程页返回时要恢复的项目 ID
  guideReturn: null,
  aiConfig: { ready: false, enabled: false, hasApiKey: false },
  streamEnabled: true
};

// 角色页的两种模式：list 显示卡片，bio 显示人物小传编辑器
const charBioState = { mode: 'list', charId: null, timer: null };

const VIEW_TITLES = {
  overview: '概览',
  characters: '角色',
  relations: '关系图',
  timeline: '时间线'
};
/* ------------------------------ 初始化 ------------------------------ */

async function init() {
  initTheme();
  bindGlobalEvents();
  await loadAiConfig();
  await loadProjects();
}

/* ------------------------------ 主题 ------------------------------ */

/** 应用主题：同步 html[data-theme] 与按钮文案，并记住用户选择 */
function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  const btn = $('#btnTheme');
  if (btn) btn.textContent = next === 'dark' ? '日间模式' : '夜间模式';
  try {
    localStorage.setItem('theme', next);
  } catch (e) {
    // 隐私模式下 localStorage 不可用，忽略即可
  }
}

/** 启动时读取上次的主题，默认白天 */
function initTheme() {
  let saved = 'light';
  try {
    saved = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
  } catch (e) {
    saved = 'light';
  }
  applyTheme(saved);
}

function toggleTheme() {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
}

async function loadAiConfig(retry = 2) {
  try {
    state.aiConfig = await api('/api/ai/config');
  } catch (e) {
    state.aiConfig = { ready: false, enabled: false, hasApiKey: false };
    // 桌面快捷方式可能在后端还没监听端口时就打开了浏览器，
    // 这里短暂重试，避免 AI 入口因为一次失败的请求被永久隐藏
    if (retry > 0) {
      setTimeout(() => loadAiConfig(retry - 1), 1500);
    }
  }
  updateAiVisibility();
}

/** 根据配置显示或隐藏所有 AI 入口 */
function updateAiVisibility() {
  const ready = Boolean(state.aiConfig.ready);
  $$('.btn-ai').forEach((b) => b.classList.toggle('hidden', !ready));
  $('#aiFab').classList.toggle('hidden', !ready);
  $('#fabTip').textContent = ready
    ? `AI 已就绪 · ${state.aiConfig.model_name || ''}`
    : 'AI 未配置，点击右上角「AI 设置」';
  if (!ready) $('#fabMenu').classList.add('hidden');
}

async function loadProjects(retry = 2) {
  try {
    state.projects = await api('/api/projects');
  } catch (e) {
    // 与 AI 配置同理：启动瞬间服务未就绪时先重试，仍失败再明确提示
    if (retry > 0) {
      setTimeout(() => loadProjects(retry - 1), 1500);
      return;
    }
    toast('无法连接本地服务，请确认后端已启动', 'error');
    return;
  }
  renderProjectList();
}

function bindGlobalEvents() {
  $('#btnNewProject').onclick = () => openProjectForm();
  $('#btnGuide').onclick = openGuide;
  $('#btnAssistant').onclick = () => (window.Assistant ? window.Assistant.toggle() : null);
  $('#btnTheme').onclick = toggleTheme;
  $('#btnAiSettings').onclick = openAiSettings;
  $('#btnBackProjects').onclick = () => {
    // 写作页可能还有未保存的正文，先落盘再离开
    if (state.view === 'writing' && window.WritingView) window.WritingView.flush();
    if (window.Assistant) window.Assistant.close();
    state.project = null;
    state.guideReturn = null;
    $('#viewGuide').classList.add('hidden');
    $('#navTabs').classList.remove('hidden');
    $('#viewProjects').classList.remove('hidden');
    $('#viewProject').classList.add('hidden');
    $('#topbarProject').textContent = '';
    loadProjects();
  };

  $$('#navTabs .nav-tab').forEach((btn) => {
    btn.onclick = () => {
      // 从顶部导航进入「角色」时回到卡片列表，小传入口留在页面内
      if (btn.dataset.view === 'characters') charBioState.mode = 'list';
      switchView(btn.dataset.view);
    };
  });

  // AI 工具箱
  $('#fabBtn').onclick = () => {
    if (!state.aiConfig.ready) return openAiSettings();
    $('#fabMenu').classList.toggle('hidden');
  };
  $('#fabMenu').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    $('#fabMenu').classList.add('hidden');
    handleGlobalAiAction(btn.dataset.action);
  });
}

/* ------------------------------ 项目列表 ------------------------------ */

function renderProjectList() {
  const grid = $('#projectGrid');
  if (!state.projects.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1">
      还没有作品，点击右上角「新建作品」开始<br/>
      <span style="font-size:12px">也可以直接用 AI 生成整体大纲，一键创建新项目</span>
      <div style="margin-top:14px"><button class="btn btn-sm" id="emptyGuide">查看使用教程与示例模板</button></div>
    </div>`;
    $('#emptyGuide').onclick = openGuide;
    return;
  }
  grid.innerHTML = state.projects
    .map(
      (p) => `
    <div class="project-card" data-id="${p.id}">
      <button class="btn btn-sm btn-danger del" data-del="${p.id}">删除</button>
      <h3>${h(p.name)} <span class="tag tag-length">${h(lengthLabel(p.lengthType))}</span></h3>
      <div class="meta">${h(p.genre || '未设置题材')} · 更新于 ${formatDate(p.updatedAt)}</div>
      <p class="summary">${h(p.summary || '暂无简介')}</p>
      <div class="card-foot">
        <span>角色 ${p.characterCount || 0} · ${p.chapterCount || 0} 章 · ${formatWords(p.wordCount)}</span>
        <span>打开 →</span>
      </div>
    </div>`
    )
    .join('');

  $$('.project-card', grid).forEach((card) => {
    card.onclick = (e) => {
      if (e.target.closest('[data-del]')) return;
      openProject(card.dataset.id);
    };
  });
  $$('[data-del]', grid).forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      if (!(await confirmDialog('删除后该作品的全部角色、关系与时间线都会被移除，且无法恢复。确定删除？', '删除'))) return;
      await api(`/api/projects/${btn.dataset.del}`, 'DELETE');
      toast('已删除', 'success');
      loadProjects();
    };
  });
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 字数展示：超过一万转成万字，避免项目卡片过长 */
function formatWords(n) {
  const num = Number(n) || 0;
  return num >= 10000 ? `${(num / 10000).toFixed(1)} 万字` : `${num} 字`;
}

/* ------------------------------ 大纲辅助 ------------------------------ */

/** 当前项目的全部大纲 */
function projectOutlines() {
  return state.project.outlines || [];
}

/** 默认剧情大纲：优先 type=plot，否则取第一本 */
function defaultPlotOutline() {
  const list = projectOutlines();
  return list.find((o) => o.type === 'plot') || list[0] || null;
}

/** 所有大纲节点扁平化，用于概览统计与 AI 上下文 */
function allOutlineNodes() {
  return projectOutlines().flatMap((o) => o.nodes || []);
}

/** 在所有大纲中定位节点，返回 { outline, node } */
function locateOutlineNode(nodeId) {
  for (const ol of projectOutlines()) {
    const node = (ol.nodes || []).find((n) => n.id === nodeId);
    if (node) return { outline: ol, node };
  }
  return null;
}

/** 批量写入大纲节点；未指定大纲时写入默认剧情大纲 */
async function addOutlineNodes(nodes, outlineId) {
  const p = state.project;
  const ol = outlineId
    ? projectOutlines().find((o) => o.id === outlineId)
    : defaultPlotOutline();
  if (!ol) throw new Error('请先在大纲页新建一本大纲');
  const created = await api(`/api/projects/${p.id}/outlines/${ol.id}/nodes/batch`, 'POST', { nodes });
  if (!Array.isArray(ol.nodes)) ol.nodes = [];
  ol.nodes.push(...created);
  return { outline: ol, created };
}

/** 更新某个大纲节点（自动定位所属大纲） */
async function updateOutlineNode(nodeId, patch) {
  const loc = locateOutlineNode(nodeId);
  if (!loc) throw new Error('节点已不存在，请刷新后重试');
  const updated = await api(
    `/api/projects/${state.project.id}/outlines/${loc.outline.id}/nodes/${nodeId}`,
    'PUT',
    patch
  );
  Object.assign(loc.node, updated);
  return updated;
}

/* ------------------------------ 新建项目 ------------------------------ */

function openProjectForm() {
  const { root, close } = openModal({
    title: '新建作品',
    body: `
      <div class="field"><label>作品名 *</label><input class="input" id="pName" placeholder="例如：长夜将明" /></div>
      <div class="field"><label>一句话梗概</label><textarea class="textarea" id="pSummary" style="min-height:70px" placeholder="例如：落魄剑客为复仇重返京城，却发现仇人是自己的血亲"></textarea></div>
      <div class="form-row">
        <div class="field"><label>题材</label><input class="input" id="pGenre" placeholder="玄幻 / 都市 / 悬疑…" /></div>
        <div class="field"><label>作品篇幅</label>${lengthSelectHtml('pLength', 'long')}</div>
      </div>
      <div class="field"><label>核心 CP</label><input class="input" id="pCouple" placeholder="例如：沈砚 × 苏晚" /></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="pCreate">创建</button>`
  });
  $('#pCreate', root).onclick = async () => {
    const name = $('#pName', root).value.trim();
    if (!name) return toast('请填写作品名', 'error');
    try {
      const project = await api('/api/projects', 'POST', {
        name,
        summary: $('#pSummary', root).value.trim(),
        genre: $('#pGenre', root).value.trim(),
        coreCouple: $('#pCouple', root).value.trim(),
        lengthType: $('#pLength', root).value
      });
      close();
      toast('作品已创建', 'success');
      await loadProjects();
      openProject(project.id);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/* ------------------------------ 项目详情 ------------------------------ */

async function openProject(id) {
  state.project = await api(`/api/projects/${id}`);
  state.selectedRelationId = null;
  // 角色搜索是项目内的临时状态，切换项目时清空
  state.charQuery = '';
  charBioState.mode = 'list';
  charBioState.charId = null;
  // 助手抽屉里的问答绑定上一本书，换项目时关掉
  if (window.Assistant) window.Assistant.close();
  state.view = 'overview';
  $('#viewProjects').classList.add('hidden');
  $('#viewProject').classList.remove('hidden');
  $('#topbarProject').textContent = state.project.name;
  switchView('overview');
}

async function refreshProject() {
  if (!state.project) return;
  // 写作页可能存在尚未落盘的正文，先保存再拉取服务端数据，避免覆盖用户输入
  if (state.view === 'writing' && window.WritingView) await window.WritingView.flushAsync();
  state.project = await api(`/api/projects/${state.project.id}`);
  $('#topbarProject').textContent = state.project.name;
  renderCurrentView();
}

function switchView(view) {
  // 离开写作页前先把未保存内容落盘，避免切换视图丢失正文
  if (state.view === 'writing' && window.WritingView) window.WritingView.flush();
  // 小传编辑器同样有 1 秒防抖，切走前先保存
  if (state.view === 'characters' && charBioState.timer) {
    clearTimeout(charBioState.timer);
    charBioState.timer = null;
    saveCharacterBio();
  }
  state.view = view;
  $$('#navTabs .nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  renderCurrentView();
}

function renderCurrentView() {
  // 视图渲染函数集中在 views.js，这里只负责切换显隐与分发
  const renderers = {
    overview: typeof renderOverview === 'function' ? renderOverview : null,
    outline: typeof renderOutline === 'function' ? renderOutline : null,
    writing: typeof renderWriting === 'function' ? renderWriting : null,
    characters: typeof renderCharacters === 'function' ? renderCharacters : null,
    relations: typeof renderRelations === 'function' ? renderRelations : null,
    world: typeof renderWorld === 'function' ? renderWorld : null,
    map: typeof renderMap === 'function' ? renderMap : null
  };
  Object.keys(renderers).forEach((v) => {
    const el = $('#tab' + v.charAt(0).toUpperCase() + v.slice(1));
    if (el) el.classList.toggle('hidden', state.view !== v);
  });
  if (!state.project) return;
  const fn = renderers[state.view];
  if (fn) fn();
  // 各视图渲染后重新应用 AI 可见性，避免新渲染的 AI 按钮在未配置时露出
  updateAiVisibility();
}

/* ------------------------------ 概览 ------------------------------ */

function renderOverview() {
  const p = state.project;
  $('#tabOverview').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">${h(p.name)}</h1>
        <p class="page-sub">创建于 ${formatDate(p.createdAt)} · 最近更新 ${formatDate(p.updatedAt)}</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ai" id="ovWorldview">AI 世界观扩写</button>
        <button class="btn btn-primary" id="ovSave">保存</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-title">基础信息</div>
      <div class="form-row">
        <div class="field"><label>作品名</label><input class="input" id="ovName" value="${h(p.name)}" /></div>
        <div class="field"><label>题材</label><input class="input" id="ovGenre" value="${h(p.genre)}" /></div>
      </div>
      <div class="form-row">
        <div class="field"><label>作品篇幅</label>${lengthSelectHtml('ovLength', p.lengthType)}</div>
        <div class="field"><label>核心 CP</label><input class="input" id="ovCouple" value="${h(p.coreCouple)}" /></div>
      </div>
      <div class="field"><label>一句话梗概</label><textarea class="textarea" id="ovSummary" style="min-height:70px">${h(p.summary)}</textarea></div>
    </div>

    <div class="panel">
      <div class="panel-title">
        <span>世界观设定</span>
        <span class="tag">AI 扩写会追加到这里</span>
      </div>
      <textarea class="textarea" id="ovWorldviewText" style="min-height:220px" placeholder="时代背景、势力分布、世界规则、禁忌……">${h(p.worldview)}</textarea>
    </div>

    <div class="panel">
      <div class="panel-title">
        <span>写作进度</span>
        <button class="btn btn-sm" id="ovGoWriting">去写作 · 分卷管理</button>
      </div>
      <div class="overview-stats">
        <span>分卷 <b>${(p.volumes || []).length}</b> 卷</span>
        <span>章节 <b>${(p.chapters || []).length}</b> 章</span>
        <span>角色 <b>${p.characters.length}</b> 个</span>
        <span>关系 <b>${p.relations.length}</b> 条</span>
        <span>剧情节点 <b>${allOutlineNodes().length}</b> 个</span>
        <span>正文 <b>${formatWords((p.chapters || []).reduce((s, c) => s + (c.wordCount || 0), 0))}</b></span>
      </div>
    </div>`;

  $('#ovGoWriting').onclick = () => switchView('writing');

  $('#ovSave').onclick = async () => {
    try {
      await api(`/api/projects/${p.id}`, 'PUT', {
        name: $('#ovName').value.trim() || p.name,
        genre: $('#ovGenre').value.trim(),
        lengthType: $('#ovLength').value,
        coreCouple: $('#ovCouple').value.trim(),
        summary: $('#ovSummary').value.trim(),
        worldview: $('#ovWorldviewText').value
      });
      toast('已保存', 'success');
      await refreshProject();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  $('#ovWorldview').onclick = () => {
    openAIPanel({
      title: '世界观扩写',
      scene: 'worldview_expand',
      inputLabel: '补充要求（可直接点下面的预设）',
      placeholder: '例如：这是一个修仙世界，注重门派政治与资源争夺',
      presets: ['补全时代背景与地理格局', '设计三大势力的矛盾', '补充世界规则与禁忌', '增加可被剧情利用的设定漏洞'],
      defaultInput: `${p.name}／${p.genre || '未定题材'}。现有设定：${(p.worldview || '暂无').slice(0, 600)}`,
      context: projectContext(),
      saveLabel: '保存到世界观',
      onSave: async (parsed) => {
        const text = (parsed.data && parsed.data.worldview) || parsed.content || '';
        await api(`/api/projects/${p.id}`, 'PUT', { worldview: text });
        toast('已保存到世界观', 'success');
        await refreshProject();
      }
    });
  };
}

/* ------------------------------ 角色 ------------------------------ */

function renderCharacters() {
  const p = state.project;
  // 小传模式走单独布局，避免把长文编辑器塞进卡片网格
  if (charBioState.mode === 'bio') {
    renderCharacterBio();
    return;
  }
  $('#tabCharacters').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">角色档案</h1>
        <p class="page-sub">AI 可补全人设、设计反差、批量生成配角团</p>
      </div>
      <div class="page-actions">
        <button class="btn" id="charBioNav">人物小传</button>
        <button class="btn btn-ai" id="charBatch">AI 生成配角团</button>
        <button class="btn btn-primary" id="charAdd">新增角色</button>
      </div>
    </div>
    <div class="char-toolbar">
      <input class="input char-search" id="charSearch" placeholder="搜索姓名、势力、定位、性格、背景、弧光…" value="${h(state.charQuery)}" />
      <select class="select char-faction-filter" id="charFaction"></select>
      <span class="char-search-count" id="charSearchCount"></span>
    </div>
    <div class="char-groups" id="charGrid"></div>`;

  const grid = $('#charGrid');
  renderCharFactionFilter();

  // 搜索时只重绘网格，输入框不重新生成，避免丢失焦点与光标位置
  const paint = () => {
    const list = filterCharacters(state.charQuery).filter(
      (c) => !state.charFaction || c.factionId === state.charFaction || (!c.factionId && c.faction === charFactionName(state.charFaction))
    );
    grid.innerHTML = characterGroupsHtml(list);
    $('#charSearchCount').textContent =
      state.charQuery.trim() || state.charFaction
        ? `筛选 ${list.length} / ${p.characters.length} 个 · ${characterGroupCount(list)} 个势力`
        : `共 ${p.characters.length} 个角色 · ${characterGroupCount(list)} 个势力`;
    bindCharacterCardEvents(grid);
    updateAiVisibility();
  };

  $('#charSearch').oninput = (e) => {
    state.charQuery = e.target.value;
    paint();
  };
  $('#charFaction').onchange = (e) => {
    state.charFaction = e.target.value;
    paint();
  };
  $('#charAdd').onclick = () => openCharacterForm();
  $('#charBatch').onclick = () => aiBatchCharacters();
  $('#charBioNav').onclick = () => openBioView();
  paint();
}

/** 势力筛选下拉：只列出真正有角色的势力，按层级路径排序 */
function renderCharFactionFilter() {
  const sel = $('#charFaction');
  if (!sel) return;
  const groups = characterFactionGroups(state.project.characters);
  const options = groups
    .filter((g) => g.id)
    .map((g) => `<option value="${g.id}" ${state.charFaction === g.id ? 'selected' : ''}>${h(g.path || g.name)}（${g.list.length}）</option>`)
    .join('');
  sel.innerHTML = `<option value="">全部势力</option>${options}`;
}

function charFactionName(id) {
  const hit = (state.project.world || []).find((w) => w.id === id);
  return hit ? hit.name : '';
}

/** 角色按直属势力分组，组内保持原顺序 */
function characterFactionGroups(list) {
  const map = new Map();
  list.forEach((c) => {
    const key = c.factionId || `name:${c.faction || ''}`;
    if (!map.has(key)) {
      map.set(key, {
        id: c.factionId || '',
        name: c.faction || '未归属',
        path: Array.isArray(c.factionPath) && c.factionPath.length ? c.factionPath.join(' > ') : c.faction || '未归属',
        list: []
      });
    }
    map.get(key).list.push(c);
  });
  return [...map.values()].sort((a, b) => {
    if (!a.id !== !b.id) return a.id ? -1 : 1;
    return String(a.path).localeCompare(String(b.path), 'zh');
  });
}

function characterGroupCount(list) {
  return characterFactionGroups(list).filter((g) => g.id).length;
}

/** 角色搜索：姓名、势力、定位、年龄、性别、性格、背景、弧光、外貌、口头禅、秘密、备注都参与匹配 */
function filterCharacters(query) {
  const q = String(query || '').trim().toLowerCase();
  const all = state.project.characters;
  if (!q) return all;
  return all.filter((c) => {
    const hay = [
      c.name,
      c.faction,
      Array.isArray(c.factionPath) ? c.factionPath.join(' ') : '',
      c.role,
      c.realm,
      c.age,
      c.gender,
      c.personality,
      c.background,
      c.arc,
      c.appearance,
      Array.isArray(c.quotes) ? c.quotes.join(' ') : '',
      c.secrets,
      c.bio,
      c.notes
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

/** 角色卡片按势力分组渲染，组头显示完整势力路径 */
function characterGroupsHtml(list) {
  if (!state.project.characters.length) {
    return `<div class="empty" style="grid-column:1/-1">还没有角色，先添加一个主角吧</div>`;
  }
  if (!list.length) {
    return `<div class="empty" style="grid-column:1/-1">没有匹配的角色，换个关键词或势力试试</div>`;
  }
  return characterFactionGroups(list)
    .map(
      (g) => `
      <section class="char-group">
        <div class="char-group-head">
          <div class="char-group-name">
            <h3>${h(g.name)}</h3>
            ${g.path && g.path !== g.name ? `<span class="char-group-path">${h(g.path)}</span>` : ''}
          </div>
          <em>${g.list.length} 人</em>
        </div>
        <div class="char-grid">${g.list.map(characterCardHtml).join('')}</div>
      </section>`
    )
    .join('');
}

function characterCardHtml(c) {
  const meta = [
    c.role || '',
    c.realm || '',
    c.age ? `${c.age}岁` : '',
    c.gender || ''
  ].filter(Boolean).join(' · ');
  return `
      <div class="char-card">
        <div class="char-head">
          <div class="avatar">${h((c.name || '?').slice(0, 1))}</div>
          <div>
            <div class="char-name">${h(c.name)}</div>
            <div class="char-role">${h(meta)}</div>
          </div>
        </div>
        ${c.faction ? `<div class="char-line char-faction-line"><b>势力：</b>${h(c.factionPath && c.factionPath.length ? c.factionPath.join(' > ') : c.faction)}</div>` : ''}
        <div class="char-line"><b>性格：</b>${h(c.personality || '未填写')}</div>
        <div class="char-line"><b>背景：</b>${h(truncate(c.background, 60))}</div>
        <div class="char-line"><b>弧光：</b>${h(truncate(c.arc, 60))}</div>
        ${c.bio ? `<div class="char-line char-bio-preview"><b>小传：</b>${h(truncate(c.bio, 60))}</div>` : ''}
        <div class="char-actions">
          <button class="btn btn-sm btn-ai" data-ai-expand="${c.id}">AI 扩写</button>
          <button class="btn btn-sm" data-detail="${c.id}">详情</button>
          <button class="btn btn-sm" data-bio="${c.id}">小传</button>
          <button class="btn btn-sm" data-edit="${c.id}">编辑</button>
          <button class="btn btn-sm btn-ghost" data-del="${c.id}">删除</button>
        </div>
      </div>`;
}

/** 卡片按钮事件：每次重绘网格后都要重新绑定 */
function bindCharacterCardEvents(root) {
  $$('[data-edit]', root).forEach((b) => {
    b.onclick = () => openCharacterForm(state.project.characters.find((c) => c.id === b.dataset.edit));
  });
  $$('[data-del]', root).forEach((b) => {
    b.onclick = async () => {
      if (!(await confirmDialog('删除该角色会同时删除与之相关的所有关系。确定删除？'))) return;
      await api(`/api/projects/${state.project.id}/characters/${b.dataset.del}`, 'DELETE');
      toast('已删除', 'success');
      refreshProject();
    };
  });
  $$('[data-ai-expand]', root).forEach((b) => {
    b.onclick = () => aiExpandCharacter(state.project.characters.find((c) => c.id === b.dataset.aiExpand));
  });
  $$('[data-detail]', root).forEach((b) => {
    b.onclick = () => openCharacterDetail(state.project.characters.find((c) => c.id === b.dataset.detail));
  });
  $$('[data-bio]', root).forEach((b) => {
    b.onclick = () => openBioView(b.dataset.bio);
  });
}

/** 进入人物小传模式：不带参数时沿用上次选中的角色 */
function openBioView(charId) {
  const p = state.project;
  if (!p || !p.characters.length) return toast('还没有角色，先添加角色再写小传', 'error');
  charBioState.mode = 'bio';
  if (charId) charBioState.charId = charId;
  if (state.view === 'characters') renderCharacters();
  else switchView('characters');
}

function currentBioChar() {
  return state.project.characters.find((c) => c.id === charBioState.charId) || null;
}

function setBioState(text) {
  const el = $('#bioSaveState');
  if (el) el.textContent = text;
}

/** 保存当前小传；切换角色、退出模式、切视图前都会调用 */
async function saveCharacterBio() {
  const el = $('#bioText');
  const c = currentBioChar();
  if (!el || !c) return;
  const text = el.value;
  if (charBioState.timer) {
    clearTimeout(charBioState.timer);
    charBioState.timer = null;
  }
  if ((c.bio || '') === text) {
    setBioState('已保存');
    return;
  }
  try {
    await api(`/api/projects/${state.project.id}/characters/${c.id}`, 'PUT', { bio: text });
    c.bio = text;
    setBioState('已保存');
  } catch (e) {
    setBioState('保存失败');
    toast(e.message, 'error');
  }
}

function renderCharacterBio() {
  const p = state.project;
  const list = p.characters;
  if (!list.length) {
    charBioState.mode = 'list';
    renderCharacters();
    return;
  }
  if (!charBioState.charId || !list.some((c) => c.id === charBioState.charId)) {
    charBioState.charId = list[0].id;
  }
  const cur = list.find((c) => c.id === charBioState.charId);
  const items = list
    .map(
      (c) => `
      <div class="char-bio-item ${c.id === cur.id ? 'active' : ''}" data-bio-char="${c.id}">
        <span class="name">${h(c.name)}</span>
        <span class="meta">${(c.bio || '').trim() ? '已写' : '未写'}</span>
      </div>`
    )
    .join('');

  $('#tabCharacters').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">人物小传</h1>
        <p class="page-sub">选中角色写完整小传，输入后 1 秒自动保存；角色详情、关系图与写作侧栏里都能随时查看</p>
      </div>
      <div class="page-actions">
        <button class="btn" id="bioBack">返回角色列表</button>
        <button class="btn btn-primary" id="bioSave">保存</button>
      </div>
    </div>
    <div class="char-bio-layout">
      <aside class="panel">
        <div class="panel-title">角色 <span class="hint">${list.length} 位</span></div>
        <div class="char-bio-list">${items}</div>
      </aside>
      <section class="panel char-bio-editor">
        <div class="panel-title">
          <span>${h(cur.name)}${cur.role ? ` · ${h(cur.role)}` : ''}</span>
          <span class="editor-meta" id="bioSaveState">已保存</span>
        </div>
        <textarea class="textarea bio-textarea" id="bioText" spellcheck="false"
          placeholder="从出身、经历写到性格成因、关键抉择与结局走向……">${h(cur.bio || '')}</textarea>
        <p class="hint" style="margin:10px 0 0">小传用于创作参考，不会自动写入正文。切走前会自动保存。</p>
      </section>
    </div>`;

  $('#bioBack').onclick = async () => {
    await saveCharacterBio();
    charBioState.mode = 'list';
    renderCharacters();
  };
  $('#bioSave').onclick = () => saveCharacterBio();
  $$('[data-bio-char]', $('#tabCharacters')).forEach((el) => {
    el.onclick = async () => {
      if (el.dataset.bioChar === charBioState.charId) return;
      await saveCharacterBio(); // 切换角色前先落盘，避免刚写的段落丢失
      charBioState.charId = el.dataset.bioChar;
      renderCharacterBio();
    };
  });
  $('#bioText').oninput = () => {
    setBioState('未保存');
    clearTimeout(charBioState.timer);
    charBioState.timer = setTimeout(saveCharacterBio, 1000);
  };
  updateAiVisibility();
}

function openCharacterForm(character) {
  const editing = Boolean(character);
  const c = character || {};
  const factionId = c.factionId || ((state.project.world || []).find((w) => w.name === c.faction) || {}).id || '';
  const { root, close } = openModal({
    title: editing ? '编辑角色' : '新增角色',
    body: `
      <div class="form-row">
        <div class="field"><label>姓名 *</label><input class="input" id="cName" value="${h(c.name || '')}" /></div>
        <div class="field"><label>定位</label>
          <select class="select" id="cRole">
            ${['主角', '女主', '反派', '重要配角', '配角', '龙套'].map((r) => `<option ${c.role === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="field"><label>年龄</label><input class="input" id="cAge" value="${h(c.age || '')}" /></div>
        <div class="field"><label>性别</label><input class="input" id="cGender" value="${h(c.gender || '')}" /></div>
        <div class="field"><label>境界</label><input class="input" id="cRealm" value="${h(c.realm || '')}" placeholder="例如：元婴" /></div>
      </div>
      <div class="field"><label>所属势力</label><select class="select" id="cFaction">${factionOptionsHtml(factionId)}</select></div>
      <div class="field"><label>性格</label><textarea class="textarea" id="cPersonality" style="min-height:60px">${h(c.personality || '')}</textarea></div>
      <div class="field"><label>成长背景</label><textarea class="textarea" id="cBackground" style="min-height:60px">${h(c.background || '')}</textarea></div>
      <div class="field"><label>人物弧光</label><textarea class="textarea" id="cArc" style="min-height:60px">${h(c.arc || '')}</textarea></div>
      <div class="field"><label>备注</label><textarea class="textarea" id="cNotes" style="min-height:60px">${h(c.notes || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="cSave">保存</button>`
  });

  $('#cSave', root).onclick = async () => {
    const name = $('#cName', root).value.trim();
    if (!name) return toast('请填写姓名', 'error');
    const body = {
      name,
      role: $('#cRole', root).value,
      age: $('#cAge', root).value.trim(),
      gender: $('#cGender', root).value.trim(),
      realm: $('#cRealm', root).value.trim(),
      personality: $('#cPersonality', root).value,
      background: $('#cBackground', root).value,
      arc: $('#cArc', root).value,
      notes: $('#cNotes', root).value,
      ...(() => {
        const fid = $('#cFaction', root).value;
        const entry = fid ? (state.project.world || []).find((w) => w.id === fid) : null;
        const path = worldPathNames(fid);
        return {
          factionId: fid,
          faction: entry ? entry.name : '',
          factionPath: path,
          tags: path
        };
      })()
    };
    try {
      if (editing) await api(`/api/projects/${state.project.id}/characters/${character.id}`, 'PUT', body);
      else await api(`/api/projects/${state.project.id}/characters`, 'POST', body);
      close();
      toast('已保存', 'success');
      refreshProject();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** 角色表单的势力下拉：按层级缩进，覆盖全部世界观条目 */
function factionOptionsHtml(selectedId) {
  const list = state.project.world || [];
  return (
    `<option value="">— 未归属 —</option>` +
    list
      .map(
        (w) =>
          `<option value="${w.id}" ${selectedId === w.id ? 'selected' : ''}>${'　'.repeat(
            Math.max(0, (w.level || 1) - 1)
          )}${h(w.name)}</option>`
      )
      .join('')
  );
}

/** 从条目沿 parentId 上溯，得到「大陆 > 宗门 > 分阁」形式的名字链 */
function worldPathNames(id) {
  const list = state.project.world || [];
  const byId = new Map(list.map((w) => [w.id, w]));
  const out = [];
  const seen = new Set();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.unshift(cur.name);
    let parent = cur.parentId ? byId.get(cur.parentId) : null;
    if (!parent && cur.parent) {
      // 旧数据只有名称时按层级找最近的同名上级
      parent = list.find((w) => w.name === cur.parent && (w.level || 0) < (cur.level || 0)) || null;
    }
    cur = parent;
  }
  return out;
}

/** 角色人设扩写 */
function aiExpandCharacter(character) {
  const p = state.project;
  openAIPanel({
    title: `AI 扩写 · ${character.name}`,
    scene: 'character_expand',
    inputLabel: '想让 AI 重点补全什么？（可点预设）',
    placeholder: '例如：补全他的童年创伤，以及这种创伤如何影响他对待感情',
    presets: ['补全人设背景', '设计人物弧光', '增加反差设定', '生成经典台词'],
    defaultInput: `角色名：${character.name}\n定位：${character.role || '未定'}\n现有性格：${character.personality || '暂无'}\n现有背景：${character.background || '暂无'}\n作品：${p.name}（${p.genre || '未定题材'}）`,
    context: projectContext(),
    saveLabel: '保存到角色档案',
    onSave: async (parsed) => {
      const d = parsed.data || {};
      const patch = {};
      ['personality', 'background', 'arc', 'appearance', 'secrets'].forEach((f) => {
        if (d[f]) patch[f] = d[f];
      });
      // 口头禅与补充信息拼进备注，保留可读性
      const extra = [];
      if (Array.isArray(d.quotes) && d.quotes.length) extra.push(`口头禅：${d.quotes.join(' / ')}`);
      if (d.notes) extra.push(d.notes);
      if (!Object.keys(patch).length && !extra.length) extra.push(parsed.content || '');
      if (extra.length) {
        patch.notes = [character.notes, ...extra].filter(Boolean).join('\n');
      }
      await api(`/api/projects/${p.id}/characters/${character.id}`, 'PUT', patch);
      toast('已保存到角色档案', 'success');
      await refreshProject();
    }
  });
}

/** 批量生成配角团 */
function aiBatchCharacters() {
  const p = state.project;
  const protagonist = p.characters.find((c) => c.role === '主角') || p.characters[0];
  openAIPanel({
    title: 'AI 生成配角团',
    scene: 'character_batch',
    inputLabel: '配角团需求',
    placeholder: '例如：需要一个亦正亦邪的师兄，一个嘴硬心软的医女，一个看似忠心的叛徒',
    presets: ['生成 3 个互补配角', '围绕主角生成对手阵营', '设计一个叛徒与一个忠仆', '生成感情线助攻团'],
    defaultInput: `主角：${protagonist ? protagonist.name + '（' + (protagonist.personality || '性格未定') + '）' : '尚未创建主角'}\n作品：${p.name}（${p.genre || '未定题材'}）`,
    context: projectContext(),
    saveLabel: '批量添加到角色列表',
    onSave: async (parsed) => {
      const list = (parsed.data && parsed.data.characters) || [];
      if (!list.length) throw new Error('AI 没有返回可用的角色数据');
      await api(`/api/projects/${p.id}/characters/batch`, 'POST', { characters: list });
      toast(`已添加 ${list.length} 个角色`, 'success');
      await refreshProject();
    }
  });
}

/* ------------------------------ 关系图 ------------------------------ */

let relationTreeExpanded = new Set(['root', 'unassigned']);
let relationTreeProjectId = '';

/** 势力树 + 角色叶子：关系图与世界观层级共用同一套上级关系 */
function relationTreeData() {
  const p = state.project;
  const list = p.world || [];
  const byId = new Map(list.map((w) => [w.id, w]));
  const parentIdOf = (w) => {
    if (w.parentId && byId.has(w.parentId)) return w.parentId;
    if (w.parent) {
      const hit = list.find((x) => x.name === w.parent && (x.level || 0) < (w.level || 0));
      if (hit && hit.id !== w.id) return hit.id;
    }
    return '';
  };
  const worldNodes = new Map();
  list.forEach((w) =>
    worldNodes.set(w.id, { id: 'w:' + w.id, name: w.name, type: 'faction', level: w.level || 1, children: [], parent: null })
  );
  const root = { id: 'root', name: p.name, type: 'root', children: [], parent: null };
  list.forEach((w) => {
    const node = worldNodes.get(w.id);
    const pid = parentIdOf(w);
    const parent = pid ? worldNodes.get(pid) : null;
    if (parent && parent !== node) {
      parent.children.push(node);
      node.parent = parent;
    } else {
      root.children.push(node);
      node.parent = root;
    }
  });

  const unassigned = { id: 'unassigned', name: '未归属', type: 'group', level: 99, children: [], parent: root };
  const nameMap = new Map();
  list.forEach((w) => {
    if (!nameMap.has(w.name)) nameMap.set(w.name, w);
  });
  (p.characters || []).forEach((c) => {
    const target =
      (c.factionId && worldNodes.get(c.factionId)) ||
      (c.faction && nameMap.has(c.faction) ? worldNodes.get(nameMap.get(c.faction).id) : null);
    const node = { id: 'c:' + c.id, cid: c.id, name: c.name, type: 'char', children: [], parent: target || unassigned };
    (target || unassigned).children.push(node);
  });
  if (unassigned.children.length) root.children.push(unassigned);

  // 每个分支下有多少角色，收起时用数字提示
  const count = (node) => {
    if (node._chars != null) return node._chars;
    node._chars = (node.type === 'char' ? 1 : 0) + node.children.reduce((s, c) => s + count(c), 0);
    return node._chars;
  };
  count(root);

  // 默认展开到大陆层，角色需要逐级点开
  if (relationTreeProjectId !== p.id) {
    relationTreeProjectId = p.id;
    relationTreeExpanded = new Set(['root', 'unassigned']);
    root.children.forEach((n) => {
      if (n.type === 'faction' && (n.level || 1) <= 1) relationTreeExpanded.add(n.id);
    });
  }
  return root;
}

let relationViewMode = 'network';
let relationNetworkCache = { key: '', data: null };
let relationGroupFilter = '';

/** 关系图两种模式：角色关系网络（默认）与势力层级思维导图 */
function renderRelations() {
  if (relationViewMode === 'network') renderRelationNetwork();
  else renderRelationHierarchy();
}

function relationModeSwitchHtml() {
  return `<div class="segmented" id="relModeSwitch">
    <button data-rel-mode="network" class="${relationViewMode === 'network' ? 'active' : ''}">关系网络</button>
    <button data-rel-mode="hierarchy" class="${relationViewMode === 'hierarchy' ? 'active' : ''}">势力层级</button>
  </div>`;
}

function bindRelationModeSwitch() {
  $$('[data-rel-mode]', $('#tabRelations')).forEach((btn) => {
    btn.onclick = () => {
      if (relationViewMode === btn.dataset.relMode) return;
      relationViewMode = btn.dataset.relMode;
      relationGroupFilter = '';
      renderRelations();
    };
  });
}

function renderRelationHierarchy() {
  const p = state.project;
  const chars = p.characters;
  // 关系图改成思维导图式：作品 → 大陆 → 势力层级 → 角色叶子
  const tree = relationTreeData();
  const ROW = 34;
  const BOX = 168;
  let leafIndex = 0;
  const visible = [];
  const walk = (node, depth) => {
    node.depth = depth;
    node.x = 20 + depth * 210;
    const open = node.id === 'root' || relationTreeExpanded.has(node.id);
    node.visibleKids = open ? node.children : [];
    if (!node.visibleKids.length) {
      node.y = 20 + leafIndex * ROW;
      leafIndex += 1;
    } else {
      node.visibleKids.forEach((k) => walk(k, depth + 1));
      node.y = (node.visibleKids[0].y + node.visibleKids[node.visibleKids.length - 1].y) / 2;
    }
    visible.push(node);
  };
  walk(tree, 0);

  const contentWidth = Math.max(900, ...visible.map((n) => n.x + BOX)) + 40;
  const visibleChar = new Map();
  visible.forEach((n) => {
    if (n.type === 'char') visibleChar.set(n.cid, n);
  });

  const links = [];
  visible.forEach((n) => {
    n.visibleKids.forEach((k) => {
      const x1 = n.x + BOX;
      const x2 = k.x;
      const c = Math.max(40, (x2 - x1) / 2);
      links.push(
        `<path class="rt-link" d="M ${x1} ${n.y} C ${x1 + c} ${n.y}, ${x2 - c} ${k.y}, ${x2} ${k.y}" />`
      );
    });
  });

  // 角色之间的关系用虚线单独连，避免和层级枝干混在一起
  const relationEdges = p.relations
    .filter((r) => visibleChar.has(r.from) && visibleChar.has(r.to))
    .map((r) => {
      const a = visibleChar.get(r.from);
      const b = visibleChar.get(r.to);
      const x1 = a.x + BOX;
      const x2 = b.x;
      const mx = (x1 + x2) / 2;
      return `<path class="rt-rel ${state.selectedRelationId === r.id ? 'active' : ''}" data-rel="${r.id}"
                d="M ${x1} ${a.y} C ${x1 + 70} ${a.y}, ${x2 - 70} ${b.y}, ${x2} ${b.y}" />
        <text class="edge-label" x="${mx}" y="${(a.y + b.y) / 2 - 6}" text-anchor="middle">${h(r.type || '')}</text>`;
    });

  const nodeHtml = visible
    .map((n) => {
      const isChar = n.type === 'char';
      const count = n._chars || 0;
      const open = n.id === 'root' || relationTreeExpanded.has(n.id);
      const caret = n.children.length ? (open ? '▾' : '▸') : '';
      const label = truncate(n.name, isChar ? 7 : 8);
      const w = n.type === 'root' ? BOX - 20 : BOX;
      return `<g class="rt-node ${n.type} ${isChar ? 'is-char' : ''}" transform="translate(${n.x},${n.y})"
            ${isChar ? `data-rt-char="${n.cid}"` : ''} ${n.type !== 'root' && !isChar ? `data-rt-toggle="${n.id}"` : ''}>
          <rect x="0" y="-15" width="${w}" height="30" rx="8" />
          ${caret ? `<text class="rt-caret" x="9" y="4">${caret}</text>` : ''}
          <text class="rt-label" x="${caret ? 24 : 12}" y="4">${h(label)}</text>
          ${!isChar && count ? `<text class="rt-count" x="${w - 8}" y="4" text-anchor="end">${count}</text>` : ''}
        </g>`;
    })
    .join('');

  const fitScale = Math.min(1, 820 / contentWidth);
  const svg = `
    <svg id="relSvg" viewBox="0 0 900 520" preserveAspectRatio="xMidYMid meet"
         data-scale="${fitScale.toFixed(3)}" data-tx="10" data-ty="10">
      <g id="relCanvas">
        ${links.join('')}
        ${nodeHtml}
        ${relationEdges.join('')}
      </g>
    </svg>
    <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 点击势力展开/收起 · 点击角色看详情 · 点击虚线编辑关系</div>`;

  const rel = p.relations.find((r) => r.id === state.selectedRelationId);
  const nameOf = (id) => (chars.find((c) => c.id === id) || {}).name || '未知';

  const detail = rel
    ? `<div class="panel" style="margin-top:14px">
        <div class="panel-title">
          <span>${h(nameOf(rel.from))} → ${h(nameOf(rel.to))} · ${h(rel.type)}</span>
          <button class="btn btn-sm" id="relEdit">编辑</button>
        </div>
        <p style="font-size:13px;color:#6b7280;margin:0 0 12px">${h(rel.description || '暂无关系描述')}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-ai" id="relCp">AI 设计感情线</button>
          <button class="btn btn-sm btn-ai" id="relAdvice">AI 关系合理化建议</button>
          <button class="btn btn-sm btn-ai" id="relTriangle">AI 多角恋拉扯</button>
        </div>
      </div>`
    : `<p class="hint" style="margin-top:10px">点击连线可直接编辑关系；在左侧列表选中后，可查看详情并调用 AI 设计感情线</p>`;

  $('#tabRelations').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">人物关系</h1>
        <p class="page-sub">按势力层级展开：点击势力看下级与角色，滚轮缩放、拖拽平移，点击角色看详情</p>
      </div>
      <div class="page-actions">
        ${relationModeSwitchHtml()}
        <button class="btn btn-sm btn-ai" id="relAi">AI 识别关系</button>
        <button class="btn btn-sm" id="relExpandAll">展开全部</button>
        <button class="btn btn-sm" id="relCollapseAll">收起全部</button>
        <button class="btn btn-primary" id="relAdd">新增关系</button>
      </div>
    </div>
    <div class="relation-layout">
      <div>
        <div class="graph-wrap">${chars.length ? svg : '<div class="empty" style="margin:20px">还没有角色，无法绘制关系图</div>'}</div>
        ${detail}
      </div>
      <div class="panel">
        <div class="panel-title">关系列表</div>
        <div class="rel-list">
          ${
            p.relations.length
              ? p.relations
                  .map(
                    (r) => `
              <div class="rel-item ${state.selectedRelationId === r.id ? 'active' : ''}" data-sel="${r.id}">
                <div class="rel-item-main">
                  <div class="pair">${h(nameOf(r.from))} → ${h(nameOf(r.to))}</div>
                  <div class="type">${h(r.type || '')}</div>
                </div>
                <button class="btn btn-sm btn-ghost rel-del" data-rel-edit="${r.id}">编辑</button>
                <button class="btn btn-sm btn-ghost rel-del" data-rel-del="${r.id}">删除</button>
              </div>`
                  )
                  .join('')
              : '<p class="hint">还没有关系记录</p>'
          }
        </div>
      </div>
    </div>`;

  $('#relAdd').onclick = () => openRelationForm();
  $('#relAi').onclick = () => aiDetectRelations();
  $('#relExpandAll').onclick = () => {
    const walkAll = (node) => {
      if (node.children.length) relationTreeExpanded.add(node.id);
      node.children.forEach(walkAll);
    };
    walkAll(relationTreeData());
    renderRelations();
  };
  $('#relCollapseAll').onclick = () => {
    relationTreeExpanded = new Set(['root', 'unassigned']);
    renderRelations();
  };
  $$('[data-sel]', $('#tabRelations')).forEach((el) => {
    el.onclick = () => {
      state.selectedRelationId = el.dataset.sel;
      renderRelations();
    };
  });
  $$('.rt-rel', $('#tabRelations')).forEach((el) => {
    el.onclick = () => {
      const target = state.project.relations.find((r) => r.id === el.dataset.rel);
      // 点击虚线直接打开编辑表单
      if (target) openRelationForm(target);
    };
  });
  $$('.rt-node.is-char', $('#tabRelations')).forEach((el) => {
    el.onclick = (ev) => {
      ev.stopPropagation();
      const c = state.project.characters.find((x) => x.id === el.dataset.rtChar);
      if (c) openCharacterDetail(c);
    };
  });
  $$('[data-rt-toggle]', $('#tabRelations')).forEach((el) => {
    el.onclick = (ev) => {
      ev.stopPropagation();
      const id = el.dataset.rtToggle;
      if (relationTreeExpanded.has(id)) relationTreeExpanded.delete(id);
      else relationTreeExpanded.add(id);
      renderRelations();
    };
  });
  $$('[data-rel-edit]', $('#tabRelations')).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const relItem = state.project.relations.find((r) => r.id === b.dataset.relEdit);
      if (relItem) openRelationForm(relItem);
    };
  });
  $$('[data-rel-del]', $('#tabRelations')).forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const relItem = state.project.relations.find((r) => r.id === b.dataset.relDel);
      if (!relItem) return;
      if (!(await confirmDialog('确定删除这条人物关系？', '删除'))) return;
      try {
        await api(`/api/projects/${state.project.id}/relations/${relItem.id}`, 'DELETE');
        state.project.relations = state.project.relations.filter((r) => r.id !== relItem.id);
        if (state.selectedRelationId === relItem.id) state.selectedRelationId = null;
        renderRelations();
        toast('已删除关系', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  if (rel) {
    $('#relEdit').onclick = () => openRelationForm(rel);
    $('#relCp').onclick = () => aiCpDesign(rel);
    $('#relAdvice').onclick = () => aiRelationAdvice(rel);
    $('#relTriangle').onclick = () => aiLoveTriangle(rel);
  }

  bindRelationGraph();
  bindRelationModeSwitch();
  updateAiVisibility();
}

let relationGraphDrag = null;

/* ------------------------------ 关系网络（力导向） ------------------------------ */

const REL_NETWORK_W = 1200;
const REL_NETWORK_H = 760;
const REL_GROUP_COLORS = [
  '#d64545', '#3f8f4f', '#3d6bd6', '#e08a2e', '#8e5bd1', '#2b9a9a',
  '#9a6b3f', '#c04f8a', '#6b8e23', '#555e7b', '#b05a2a', '#2f8fbf'
];

function relationGroupName(c) {
  const world = state.project.world || [];
  const byId = new Map(world.map((w) => [w.id, w]));
  let w = (c.factionId && byId.get(c.factionId)) || (c.faction ? world.find((x) => x.name === c.faction) : null);
  const seen = new Set();
  while (w && w.parentId && byId.get(w.parentId) && !seen.has(w.id)) {
    seen.add(w.id);
    w = byId.get(w.parentId);
  }
  return w ? w.name : (c.factionPath && c.factionPath[0]) || c.faction || '未归属';
}

/**
 * 角色关系网络：角色为节点，按一级势力分为不同颜色簇；
 * 没有关系数据时也能通过簇的引力看出阵营归属，有关系时叠加连线。
 */
function buildRelationNetworkData() {
  const p = state.project;
  const chars = p.characters || [];
  const relations = p.relations || [];
  const key = `${p.id}|${p.updatedAt || ''}|${chars.length}|${relations.length}`;
  if (relationNetworkCache.key === key && relationNetworkCache.data) return relationNetworkCache.data;

  const groupMap = new Map();
  chars.forEach((c) => {
    const name = relationGroupName(c);
    if (!groupMap.has(name)) groupMap.set(name, []);
    groupMap.get(name).push(c);
  });
  const groups = [...groupMap.entries()]
    .map(([name, list]) => ({ name, count: list.length, chars: list }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh'));
  groups.forEach((g, i) => (g.color = REL_GROUP_COLORS[i % REL_GROUP_COLORS.length]));

  const W = REL_NETWORK_W;
  const H = REL_NETWORK_H;
  const cx = W / 2;
  const cy = H / 2;
  const ring = Math.min(390, 140 + groups.length * 26);
  groups.forEach((g, i) => {
    const angle = (i / Math.max(1, groups.length)) * Math.PI * 2 - Math.PI / 2;
    g.cx = cx + Math.cos(angle) * ring * 1.3;
    g.cy = cy + Math.sin(angle) * ring * 0.62;
  });
  const groupByName = new Map(groups.map((g) => [g.name, g]));

  const nodes = chars.map((c, i) => {
    const group = groupByName.get(relationGroupName(c)) || groups[0];
    const angle = i * 2.399963;
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    const rad = 10 + 90 * (seed - Math.floor(seed));
    return {
      id: c.id,
      name: c.name,
      role: c.role || '',
      faction: c.faction || '',
      group: group ? group.name : '未归属',
      color: group ? group.color : '#888',
      x: (group ? group.cx : cx) + Math.cos(angle) * rad,
      y: (group ? group.cy : cy) + Math.sin(angle) * rad * 0.8,
      vx: 0,
      vy: 0,
      deg: 0,
      r: 4.5
    };
  });
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const edges = relations
    .map((r) => {
      const a = nodeById.get(r.from);
      const b = nodeById.get(r.to);
      if (!a || !b) return null;
      a.deg += 1;
      b.deg += 1;
      return { id: r.id, type: r.type || '', a, b };
    })
    .filter(Boolean);
  nodes.forEach((n) => (n.r = 5.2 + Math.min(4.5, n.deg * 1.2)));

  // 简化力导向：节点互斥 + 势力簇引力 + 轻微向心，迭代后固定下来
  const REP = 1500;
  const DAMP = 0.82;
  const TICKS = 280;
  for (let t = 0; t < TICKS; t++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 > 90000) continue;
        if (d2 < 1) {
          dx = (i - j) * 0.1 + 0.1;
          dy = 0.1;
          d2 = 1;
        }
        const d = Math.sqrt(d2);
        const f = REP / d2;
        fx += (dx / d) * f;
        fy += (dy / d) * f;
      }
      const g = groupByName.get(a.group);
      if (g) {
        fx += (g.cx - a.x) * 0.02;
        fy += (g.cy - a.y) * 0.02;
      }
      fx += (cx - a.x) * 0.0006;
      fy += (cy - a.y) * 0.0006;
      a.vx = (a.vx + fx) * DAMP;
      a.vy = (a.vy + fy) * DAMP;
      const speed = Math.hypot(a.vx, a.vy);
      if (speed > 16) {
        a.vx = (a.vx / speed) * 16;
        a.vy = (a.vy / speed) * 16;
      }
      a.x += a.vx;
      a.y += a.vy;
    }
  }

  // 按实际包围盒缩放到画布内
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const pad = 70;
  const fit = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const offsetX = (W - spanX * fit) / 2;
  const offsetY = (H - spanY * fit) / 2;
  nodes.forEach((n) => {
    n.x = offsetX + (n.x - minX) * fit;
    n.y = offsetY + (n.y - minY) * fit;
  });
  groups.forEach((g) => {
    const list = nodes.filter((n) => n.group === g.name);
    g.x = list.reduce((s, n) => s + n.x, 0) / Math.max(1, list.length);
    g.y = list.reduce((s, n) => s + n.y, 0) / Math.max(1, list.length);
  });

  const data = { nodes, edges, groups, nodeById, width: W, height: H };
  relationNetworkCache = { key, data };
  return data;
}

function renderRelationNetwork() {
  const p = state.project;
  const chars = p.characters || [];
  const nameOf = (id) => (chars.find((c) => c.id === id) || {}).name || '未知';

  if (!chars.length) {
    $('#tabRelations').innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">人物关系</h1>
          <p class="page-sub">按势力聚类的角色网络：颜色代表所属势力</p>
        </div>
        <div class="page-actions">
          ${relationModeSwitchHtml()}
          <button class="btn btn-primary" id="relAdd">新增关系</button>
        </div>
      </div>
      <div class="empty">还没有角色，无法绘制关系图</div>`;
    $('#relAdd').onclick = () => openRelationForm();
    bindRelationModeSwitch();
    return;
  }

  const data = buildRelationNetworkData();
  if (relationGroupFilter && !data.groups.some((g) => g.name === relationGroupFilter)) {
    relationGroupFilter = '';
  }
  const filter = relationGroupFilter;

  const groupLabels = data.groups
    .map(
      (g) =>
        `<text class="rn-group-label" x="${g.x}" y="${g.y}" fill="${g.color}" text-anchor="middle">${h(
          truncate(g.name, 12)
        )} · ${g.count}</text>`
    )
    .join('');

  const edgesHtml = data.edges
    .map((e) => {
      const dim = filter && e.a.group !== filter && e.b.group !== filter ? ' dim' : '';
      const active = state.selectedRelationId === e.id ? ' active' : '';
      return `<g class="rn-edge${dim}${active}" data-rn-rel="${e.id}">
        <line x1="${e.a.x}" y1="${e.a.y}" x2="${e.b.x}" y2="${e.b.y}" />
        ${e.type ? `<text x="${(e.a.x + e.b.x) / 2}" y="${(e.a.y + e.b.y) / 2 - 4}" text-anchor="middle">${h(e.type)}</text>` : ''}
        <title>${h(e.a.name)} → ${h(e.b.name)}${e.type ? ' · ' + h(e.type) : ''}</title>
      </g>`;
    })
    .join('');

  const nodesHtml = data.nodes
    .map((n) => {
      const dim = filter && n.group !== filter ? ' dim' : '';
      return `<g class="rn-node${dim}" data-rn-char="${n.id}" transform="translate(${n.x},${n.y})">
        <circle r="${n.r}" fill="${n.color}" />
        <text class="rn-label" x="${n.r + 3}" y="3">${h(truncate(n.name, 9))}</text>
        <title>${h(n.name)} · ${h(n.group)}${n.role ? ' · ' + h(n.role) : ''}</title>
      </g>`;
    })
    .join('');

  const legend = `<div class="rn-legend" id="rnLegend">
    <button class="rn-legend-item ${!filter ? 'active' : ''}" data-rn-group="">全部势力</button>
    ${data.groups
      .map(
        (g) =>
          `<button class="rn-legend-item ${filter === g.name ? 'active' : ''}" data-rn-group="${h(g.name)}">
            <i style="background:${g.color}"></i><span>${h(truncate(g.name, 10))}</span><em>${g.count}</em>
          </button>`
      )
      .join('')}
  </div>`;

  const svg = `<svg id="relSvg" viewBox="0 0 ${data.width} ${data.height}" preserveAspectRatio="xMidYMid meet"
      data-scale="1" data-tx="0" data-ty="0">
      <g id="relCanvas">
        <g class="rn-group-labels">${groupLabels}</g>
        <g class="rn-edges">${edgesHtml}</g>
        <g class="rn-nodes">${nodesHtml}</g>
      </g>
    </svg>
    <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 拖动节点调整位置 · 点击角色看详情 · 颜色代表势力</div>`;

  const rel = p.relations.find((r) => r.id === state.selectedRelationId);
  const detail = rel
    ? `<div class="panel" style="margin-top:14px">
        <div class="panel-title">
          <span>${h(nameOf(rel.from))} → ${h(nameOf(rel.to))} · ${h(rel.type)}</span>
          <button class="btn btn-sm" id="relEdit">编辑</button>
        </div>
        <p style="font-size:13px;color:#6b7280;margin:0 0 12px">${h(rel.description || '暂无关系描述')}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-ai" id="relCp">AI 设计感情线</button>
          <button class="btn btn-sm btn-ai" id="relAdvice">AI 关系合理化建议</button>
          <button class="btn btn-sm btn-ai" id="relTriangle">AI 多角恋拉扯</button>
        </div>
      </div>`
    : `<p class="hint" style="margin-top:10px">点击角色看详情；有关系时点击连线可编辑。左侧列表选中后可查看详情与 AI 建议</p>`;

  $('#tabRelations').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">人物关系</h1>
        <p class="page-sub">${chars.length} 个角色 · ${data.groups.length} 个势力群 · ${p.relations.length} 条关系；颜色代表所属势力</p>
      </div>
      <div class="page-actions">
        ${relationModeSwitchHtml()}
        <button class="btn btn-sm btn-ai" id="relAi">AI 识别关系</button>
        <button class="btn btn-sm" id="relRelayout">重新布局</button>
        <button class="btn btn-primary" id="relAdd">新增关系</button>
      </div>
    </div>
    <div class="rel-network-layout">
      <div class="graph-wrap rel-network-wrap">${svg}</div>
      ${legend}
      ${detail}
      <div class="panel" style="margin-top:14px">
        <div class="panel-title">关系列表</div>
        <div class="rel-list">
          ${
            p.relations.length
              ? p.relations
                  .map(
                    (r) => `
              <div class="rel-item ${state.selectedRelationId === r.id ? 'active' : ''}" data-sel="${r.id}">
                <div class="rel-item-main">
                  <div class="pair">${h(nameOf(r.from))} → ${h(nameOf(r.to))}</div>
                  <div class="type">${h(r.type || '')}</div>
                </div>
                <button class="btn btn-sm btn-ghost rel-del" data-rel-edit="${r.id}">编辑</button>
                <button class="btn btn-sm btn-ghost rel-del" data-rel-del="${r.id}">删除</button>
              </div>`
                  )
                  .join('')
              : '<p class="hint">还没有关系记录</p>'
          }
        </div>
      </div>
    </div>`;

  $('#relAdd').onclick = () => openRelationForm();
  $('#relAi').onclick = () => aiDetectRelations();
  $('#relRelayout').onclick = () => {
    relationNetworkCache = { key: '', data: null };
    renderRelationNetwork();
  };
  $$('[data-sel]', $('#tabRelations')).forEach((el) => {
    el.onclick = () => {
      state.selectedRelationId = el.dataset.sel;
      renderRelationNetwork();
    };
  });
  $$('[data-rel-edit]', $('#tabRelations')).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const item = state.project.relations.find((r) => r.id === b.dataset.relEdit);
      if (item) openRelationForm(item);
    };
  });
  $$('[data-rel-del]', $('#tabRelations')).forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const item = state.project.relations.find((r) => r.id === b.dataset.relDel);
      if (!item) return;
      if (!(await confirmDialog('确定删除这条人物关系？', '删除'))) return;
      try {
        await api(`/api/projects/${state.project.id}/relations/${item.id}`, 'DELETE');
        state.project.relations = state.project.relations.filter((r) => r.id !== item.id);
        if (state.selectedRelationId === item.id) state.selectedRelationId = null;
        renderRelationNetwork();
        toast('已删除关系', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
  $$('[data-rn-group]', $('#tabRelations')).forEach((btn) => {
    btn.onclick = () => {
      relationGroupFilter = btn.dataset.rnGroup;
      renderRelationNetwork();
    };
  });
  $$('.rn-node', $('#tabRelations')).forEach((el) => {
    el.onclick = (ev) => {
      ev.stopPropagation();
      const c = state.project.characters.find((x) => x.id === el.dataset.rnChar);
      if (c) openCharacterDetail(c);
    };
  });
  $$('.rn-edge', $('#tabRelations')).forEach((el) => {
    el.onclick = () => {
      const target = state.project.relations.find((r) => r.id === el.dataset.rnRel);
      if (target) openRelationForm(target);
    };
  });

  if (rel) {
    $('#relEdit').onclick = () => openRelationForm(rel);
    $('#relCp').onclick = () => aiCpDesign(rel);
    $('#relAdvice').onclick = () => aiRelationAdvice(rel);
    $('#relTriangle').onclick = () => aiLoveTriangle(rel);
  }

  bindRelationModeSwitch();
  bindRelationNetworkGraph(data);
  updateAiVisibility();
}

let relationNetworkDragHandler = null;
let relationNetworkUpHandler = null;

function bindRelationNetworkGraph(data) {
  const svg = $('#relSvg');
  const canvas = $('#relCanvas');
  if (!svg || !canvas) return;
  const W = data.width;
  const H = data.height;
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let panning = false;
  let dragNode = null;
  let dragEl = null;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  const apply = () => canvas.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`);
  apply();

  const toViewBox = (clientX, clientY) => {
    const rect = svg.getBoundingClientRect();
    const k = Math.min(rect.width / W, rect.height / H) || 1;
    return {
      x: (clientX - rect.left - (rect.width - W * k) / 2) / k,
      y: (clientY - rect.top - (rect.height - H * k) / 2) / k,
      k
    };
  };

  const updateEdges = () => {
    data.edges.forEach((e) => {
      const g = svg.querySelector(`.rn-edge[data-rn-rel="${e.id}"]`);
      if (!g) return;
      const line = g.querySelector('line');
      if (line) {
        line.setAttribute('x1', e.a.x);
        line.setAttribute('y1', e.a.y);
        line.setAttribute('x2', e.b.x);
        line.setAttribute('y2', e.b.y);
      }
      const text = g.querySelector('text');
      if (text) {
        text.setAttribute('x', (e.a.x + e.b.x) / 2);
        text.setAttribute('y', (e.a.y + e.b.y) / 2 - 4);
      }
    });
  };

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = toViewBox(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const next = Math.min(3, Math.max(0.3, scale * factor));
      tx = p.x - (p.x - tx) * (next / scale);
      ty = p.y - (p.y - ty) * (next / scale);
      scale = next;
      apply();
    },
    { passive: false }
  );

  svg.style.cursor = 'grab';
  svg.addEventListener('mousedown', (e) => {
    const node = e.target.closest('.rn-node');
    if (node) {
      dragNode = data.nodeById.get(node.dataset.rnChar);
      dragEl = node;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      svg.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }
    if (e.target.closest('.rn-edge')) return;
    panning = true;
    lastX = e.clientX;
    lastY = e.clientY;
    svg.style.cursor = 'grabbing';
  });

  if (relationNetworkDragHandler) window.removeEventListener('mousemove', relationNetworkDragHandler);
  relationNetworkDragHandler = (e) => {
    if (dragNode) {
      const p = toViewBox(e.clientX, e.clientY);
      dragNode.x = (p.x - tx) / scale;
      dragNode.y = (p.y - ty) / scale;
      if (dragEl) dragEl.setAttribute('transform', `translate(${dragNode.x},${dragNode.y})`);
      updateEdges();
      moved = true;
      return;
    }
    if (!panning) return;
    const p = toViewBox(lastX, lastY);
    tx += (e.clientX - lastX) / p.k;
    ty += (e.clientY - lastY) / p.k;
    lastX = e.clientX;
    lastY = e.clientY;
    apply();
  };
  window.addEventListener('mousemove', relationNetworkDragHandler);
  if (relationNetworkUpHandler) window.removeEventListener('mouseup', relationNetworkUpHandler);
  relationNetworkUpHandler = () => {
    if (!panning && !dragNode) return;
    panning = false;
    dragNode = null;
    dragEl = null;
    svg.style.cursor = 'grab';
  };
  window.addEventListener('mouseup', relationNetworkUpHandler);

  // 拖动结束时不要触发角色详情
  $$('.rn-node', svg).forEach((el) => {
    el.addEventListener(
      'click',
      (e) => {
        if (moved) {
          e.stopPropagation();
          moved = false;
        }
      },
      true
    );
  });
}

/** 关系图缩放与平移：与大纲导图同一套操作习惯，方便在层级大树上移动 */
function bindRelationGraph() {
  const svg = $('#relSvg');
  const canvas = $('#relCanvas');
  if (!svg || !canvas) return;
  const W = 900;
  const H = 520;
  let scale = Number(svg.dataset.scale) || 1;
  let tx = Number(svg.dataset.tx) || 0;
  let ty = Number(svg.dataset.ty) || 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const apply = () => canvas.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`);
  apply();

  // preserveAspectRatio=meet 会留白，换算鼠标坐标时要把偏移与缩放一起算进去
  const toViewBox = (clientX, clientY) => {
    const rect = svg.getBoundingClientRect();
    const k = Math.min(rect.width / W, rect.height / H) || 1;
    return {
      x: (clientX - rect.left - (rect.width - W * k) / 2) / k,
      y: (clientY - rect.top - (rect.height - H * k) / 2) / k,
      k
    };
  };

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = toViewBox(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const next = Math.min(2.5, Math.max(0.25, scale * factor));
      tx = p.x - (p.x - tx) * (next / scale);
      ty = p.y - (p.y - ty) * (next / scale);
      scale = next;
      apply();
    },
    { passive: false }
  );

  svg.style.cursor = 'grab';
  svg.addEventListener('mousedown', (e) => {
    // 节点与连线保留点击编辑，只有空白处才进入拖拽平移
    if (e.target.closest('.rt-node, .rt-rel, .edge-label, .rt-link')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    svg.style.cursor = 'grabbing';
  });

  if (relationGraphDrag) window.removeEventListener('mousemove', relationGraphDrag);
  relationGraphDrag = (e) => {
    if (!dragging) return;
    const p = toViewBox(lastX, lastY);
    tx += (e.clientX - lastX) / p.k;
    ty += (e.clientY - lastY) / p.k;
    lastX = e.clientX;
    lastY = e.clientY;
    apply();
  };
  window.addEventListener('mousemove', relationGraphDrag);
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    svg.style.cursor = 'grab';
  });
}

function openRelationForm(relation) {
  const p = state.project;
  if (p.characters.length < 2) return toast('至少需要两个角色才能建立关系', 'error');
  const editing = Boolean(relation);
  const r = relation || {};
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || '';
  // 角色多时下拉框很难找，改为手动输入姓名，并给出已有角色作为参照（不是选项）
  const names = p.characters.map((c) => c.name).filter(Boolean);
  const nameHint = names.length
    ? `已有角色：${names.slice(0, 14).map((n) => h(n)).join(' / ')}${
        names.length > 14 ? ` 等 ${names.length} 位` : ''
      }`
    : '';

  const { root, close } = openModal({
    title: editing ? '编辑关系' : '新增关系',
    body: `
      <div class="form-row">
        <div class="field"><label>从（角色姓名）</label><input class="input" id="rFrom" value="${h(
          nameOf(r.from)
        )}" placeholder="输入已有的角色姓名" autocomplete="off" /></div>
        <div class="field"><label>到（角色姓名）</label><input class="input" id="rTo" value="${h(
          nameOf(r.to)
        )}" placeholder="输入已有的角色姓名" autocomplete="off" /></div>
      </div>
      <p class="hint" style="margin:-4px 0 12px">${nameHint}</p>
      <div class="field"><label>关系类型</label>
        <input class="input" id="rType" value="${h(r.type || '')}" placeholder="恋人 / 师徒 / 宿敌 / 兄妹…" />
      </div>
      <div class="field"><label>关系描述</label><textarea class="textarea" id="rDesc" style="min-height:80px">${h(r.description || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="rSave">保存</button>`
  });

  $('#rSave', root).onclick = async () => {
    const fromName = $('#rFrom', root).value.trim();
    const toName = $('#rTo', root).value.trim();
    if (!fromName || !toName) return toast('请填写关系两端的角色姓名', 'error');
    // 只接受已存在的角色，姓名写错直接失败，避免生成指向空角色的关系
    const fromChar = p.characters.find((c) => c.name === fromName);
    if (!fromChar) return toast(`没有找到角色「${fromName}」，请先在「角色」页创建或检查姓名`, 'error');
    const toChar = p.characters.find((c) => c.name === toName);
    if (!toChar) return toast(`没有找到角色「${toName}」，请先在「角色」页创建或检查姓名`, 'error');
    if (fromChar.id === toChar.id) return toast('关系两端不能是同一个角色', 'error');

    const body = {
      from: fromChar.id,
      to: toChar.id,
      type: $('#rType', root).value.trim() || '朋友',
      description: $('#rDesc', root).value
    };
    try {
      if (editing) await api(`/api/projects/${p.id}/relations/${relation.id}`, 'PUT', body);
      else await api(`/api/projects/${p.id}/relations`, 'POST', body);
      close();
      toast('已保存', 'success');
      refreshProject();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** CP 感情线设计 */
function aiCpDesign(relation) {
  const p = state.project;
  const a = p.characters.find((c) => c.id === relation.from);
  const b = p.characters.find((c) => c.id === relation.to);
  const nameA = a ? a.name : '角色A';
  const nameB = b ? b.name : '角色B';

  openAIPanel({
    title: `AI 设计感情线 · ${nameA} × ${nameB}`,
    scene: 'cp_design',
    inputLabel: '感情线类型与偏好',
    placeholder: '例如：破镜重圆，中间有一次致命误会',
    presets: ['甜宠', '虐恋', '破镜重圆', '相爱相杀', '暗恋成真'],
    defaultInput: `${nameA} × ${nameB}，当前关系：${relation.type || '未定义'}。${relation.description || ''}`,
    context: {
      ...projectContext(),
      focusCharacters: [a, b].filter(Boolean).map((c) => ({
        name: c.name,
        role: c.role,
        personality: c.personality,
        background: c.background,
        arc: c.arc
      }))
    },
    saveLabel: '添加到剧情大纲',
    onSave: async (parsed) => {
      const stages = (parsed.data && parsed.data.stages) || [];
      if (!stages.length) throw new Error('AI 没有返回可用的感情节点');
      const base = (defaultPlotOutline()?.nodes || []).length;
      const nodes = stages.map((s, i) => ({
        title: s.title || `感情节点 ${i + 1}`,
        chapter: Number(s.chapter) || base + i + 1,
        summary: s.summary || '',
        detail: [s.detail, s.keyScene ? `高光场景：${s.keyScene}` : '', s.favorability ? `好感度：${s.favorability}` : '']
          .filter(Boolean)
          .join('\n'),
        characters: [relation.from, relation.to]
      }));
      await addOutlineNodes(nodes);
      toast(`已添加 ${nodes.length} 个感情节点到剧情大纲`, 'success');
      await refreshProject();
    }
  });
}

/** 关系合理化建议 */
function aiRelationAdvice(relation) {
  const p = state.project;
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || id;
  openAIPanel({
    title: 'AI 关系合理化建议',
    scene: 'relation_advice',
    inputLabel: '关注点',
    placeholder: '例如：这段师徒关系的转变是否太突兀',
    presets: ['检查这段关系是否符合人设', '设计更合理的矛盾冲突', '补充关系转变的过渡'],
    defaultInput: `${nameOf(relation.from)} → ${nameOf(relation.to)}：${relation.type}。${relation.description || '暂无描述'}`,
    context: projectContext(),
    canSave: false
  });
}

/** 多角恋拉扯 */
function aiLoveTriangle(relation) {
  const p = state.project;
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || id;
  openAIPanel({
    title: 'AI 多角恋拉扯设计',
    scene: 'love_triangle',
    inputLabel: '说明三角/多角关系',
    placeholder: '例如：A 与 B 是旧爱，C 是后来者，C 与 A 有利益绑定',
    presets: ['设计一场修罗场', '设计两次拉扯与一次摊牌', '让每个人物都显得有理'],
    defaultInput: `核心关系：${nameOf(relation.from)} → ${nameOf(relation.to)}（${relation.type}）。${relation.description || ''}`,
    context: projectContext(),
    saveLabel: '添加为剧情节点',
    onSave: async (parsed) => {
      const scenes = (parsed.data && parsed.data.scenes) || [];
      if (!scenes.length) throw new Error('AI 没有返回可用的桥段');
      const base = (defaultPlotOutline()?.nodes || []).length;
      const nodes = scenes.map((s, i) => ({
        title: s.title || `拉扯桥段 ${i + 1}`,
        chapter: base + i + 1,
        summary: s.summary || '',
        detail: s.detail || '',
        characters: [relation.from, relation.to]
      }));
      await addOutlineNodes(nodes);
      toast(`已添加 ${nodes.length} 个桥段`, 'success');
      await refreshProject();
    }
  });
}

/**
 * 关系识别专用上下文。
 * 角色可能有几百个、世界观上千条，直接套 projectContext() 会把上下文撑爆，
 * 所以这里只给每个角色保留姓名/定位/势力链等短字段，主要人物才附带性格与背景，
 * 剧情只取摘要，已有关系用于让模型避开重复。
 */
function relationDetectContext() {
  const p = state.project;
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || '';
  const nameSet = new Set(p.characters.map((c) => c.name));
  // 大纲节点里的 characters 可能存角色 ID，也可能直接写的姓名，两种都还原成姓名
  const toName = (v) => nameOf(v) || (nameSet.has(v) ? v : '');

  // 主要人物才带详细设定，其余只带身份与势力，控制整体体积
  const isMain = (c) =>
    /主角|主要|重要|男主|女主|反派|核心/.test(c.role || '') || (c.bio || '').trim().length > 0;
  const mainIds = new Set(p.characters.filter(isMain).slice(0, 60).map((c) => c.id));

  const storyNodes = [];
  outer: for (const ol of projectOutlines()) {
    if (!['master', 'plot', 'detail'].includes(ol.type)) continue;
    for (const n of [...(ol.nodes || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0))) {
      if (storyNodes.length >= 120) break outer;
      storyNodes.push({
        outline: ol.title,
        chapter: n.chapter,
        title: n.title,
        summary: truncate(n.summary || '', 120),
        characters: (n.characters || []).map(toName).filter(Boolean).slice(0, 8)
      });
    }
  }

  return {
    works: {
      name: p.name,
      genre: p.genre,
      coreCouple: p.coreCouple,
      summary: truncate(p.summary || '', 300)
    },
    characters: p.characters.map((c) => {
      const base = {
        name: c.name,
        role: c.role || '',
        realm: c.realm || '',
        faction: (c.factionPath || []).join(' > ') || c.faction || ''
      };
      if (mainIds.has(c.id)) {
        base.personality = truncate(c.personality || '', 90);
        base.background = truncate(c.background || '', 140);
        base.bio = truncate(c.bio || '', 160);
        base.arc = truncate(c.arc || '', 80);
      }
      return base;
    }),
    storyNodes,
    chapters: (p.chapters || [])
      .slice()
      .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
      .slice(0, 40)
      .map((c) => ({ chapter: c.chapter, title: c.title, summary: truncate(c.summary || '', 100) })),
    // 只带顶层势力名称，帮助模型理解阵营，不带几千条设定正文
    factionRoots: (p.world || [])
      .filter((w) => w.category === '势力' && !w.parentId)
      .slice(0, 40)
      .map((w) => w.name),
    existingRelations: p.relations.map((r) => ({
      from: nameOf(r.from) || r.from,
      to: nameOf(r.to) || r.to,
      type: r.type || ''
    }))
  };
}

/**
 * 把模型返回的关系候选映射成角色 ID。
 * 姓名对不上、两端相同、与已有关系重复的会被剔除或标注，避免落库到不存在的角色。
 */
function normalizeRelationCandidates(list) {
  const p = state.project;
  const byName = new Map(p.characters.map((c) => [c.name, c]));
  const existing = new Set(p.relations.map((r) => [r.from, r.to].sort().join('|')));
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((r) => {
    if (!r) return;
    const from = byName.get(String(r.from || '').trim());
    const to = byName.get(String(r.to || '').trim());
    if (!from || !to || from.id === to.id) return;
    const key = [from.id, to.id].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    const duplicate = existing.has(key);
    out.push({
      fromId: from.id,
      toId: to.id,
      fromName: from.name,
      toName: to.name,
      type: String(r.type || '关系').trim().slice(0, 10),
      description: String(r.description || '').trim(),
      evidence: String(r.evidence || '').trim(),
      strength: Math.max(0, Math.min(100, Number(r.strength) || 50)),
      duplicate,
      checked: !duplicate
    });
  });
  return out;
}

/** AI 自动识别人物关系：先展示候选清单，勾选确认后才批量落库 */
function aiDetectRelations() {
  const p = state.project;
  if (!p) return;
  if (!state.aiConfig.ready) return toast('AI 未配置，请先在「AI 设置」中填写接口信息', 'error');
  if (!(p.characters || []).length) return toast('还没有角色，无法识别关系', 'error');

  const { root, close } = openModal({
    title: 'AI 自动识别人物关系',
    wide: true,
    body: `
      <p class="hint" style="margin-top:0">AI 会综合角色卡、剧情大纲/章节摘要与所属势力，给出有依据的关系候选。结果需要你勾选确认后才会写入；与已有关系重复的候选会标注并默认不选。</p>
      <div class="field">
        <label>识别范围与偏好（可选）</label>
        <textarea class="textarea" id="relAiInput" rows="2" placeholder="例如：重点识别主线人物；忽略只有同势力但剧情没有交集的角色"></textarea>
      </div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <button class="btn btn-primary" id="relAiRun">开始识别</button>
        <span class="hint" style="margin:0" id="relAiStatus"></span>
      </div>
      <div id="relAiBody"><div class="empty" style="margin:0">尚未识别</div></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="relAiSave" disabled>写入选中</button>`
  });

  let candidates = [];
  const saveBtn = $('#relAiSave', root);

  const refreshSaveLabel = () => {
    const n = candidates.filter((c) => c.checked && !c.duplicate).length;
    saveBtn.disabled = !n;
    saveBtn.textContent = n ? `写入选中（${n}）` : '写入选中';
  };

  const renderCandidates = () => {
    const body = $('#relAiBody', root);
    if (!body) return;
    if (!candidates.length) {
      body.innerHTML = '<div class="empty" style="margin:0">没有识别到可用的关系候选</div>';
      saveBtn.disabled = true;
      return;
    }
    body.innerHTML = candidates
      .map(
        (c, i) => `
      <div class="rel-cand ${c.duplicate ? 'dup' : ''}">
        <input type="checkbox" data-cand="${i}" ${c.checked ? 'checked' : ''} ${c.duplicate ? 'disabled' : ''} />
        <div class="rel-cand-main">
          <div class="rel-cand-title">
            <span>${h(c.fromName)} → ${h(c.toName)}</span>
            <span class="rel-cand-tag">${h(c.type || '关系')}</span>
            <span class="rel-cand-tag">强度 ${c.strength}</span>
            ${c.duplicate ? '<span class="rel-cand-dup">已存在 · 跳过</span>' : ''}
          </div>
          ${c.description ? `<div class="rel-cand-desc">${h(c.description)}</div>` : ''}
          ${c.evidence ? `<div class="rel-cand-meta">依据：${h(c.evidence)}</div>` : ''}
        </div>
      </div>`
      )
      .join('');
    $$('[data-cand]', body).forEach((box) => {
      box.onchange = () => {
        const item = candidates[Number(box.dataset.cand)];
        if (item) item.checked = box.checked;
        refreshSaveLabel();
      };
    });
    refreshSaveLabel();
  };

  $('#relAiRun', root).onclick = async () => {
    const runBtn = $('#relAiRun', root);
    const status = $('#relAiStatus', root);
    runBtn.disabled = true;
    status.textContent = '识别中…（角色较多时可能需要一会儿）';
    $('#relAiBody', root).innerHTML = '<div class="empty" style="margin:0">正在分析角色与剧情…</div>';
    saveBtn.disabled = true;

    const input = $('#relAiInput', root).value.trim() || '请识别当前作品中已经明确存在或剧情强烈暗示的人物关系。';
    try {
      let data = await api('/api/ai/generate', 'POST', {
        scene: 'relation_detect',
        input,
        context: relationDetectContext()
      });
      // 输出被 max_tokens 截断时 JSON 不完整，放宽上限重跑一次
      if (!data.parsed && data.truncated) {
        try {
          const retry = await api('/api/ai/generate', 'POST', {
            scene: 'relation_detect',
            input,
            context: relationDetectContext(),
            options: { maxTokens: 16000 }
          });
          if (retry.parsed || String(retry.raw || '').length > String(data.raw || '').length) data = retry;
        } catch (e) {
          // 重试失败保留第一次结果
        }
      }
      const list = (data.parsed && data.parsed.data && data.parsed.data.relations) || [];
      candidates = normalizeRelationCandidates(list);
      const validCount = candidates.filter((c) => !c.duplicate).length;
      const dupCount = candidates.length - validCount;
      status.textContent = candidates.length
        ? `识别到 ${candidates.length} 条：可写入 ${validCount} 条${dupCount ? `，已有 ${dupCount} 条` : ''}`
        : '没有识别到可用的关系';
      renderCandidates();
    } catch (e) {
      status.textContent = '';
      const body = $('#relAiBody', root);
      if (body) body.innerHTML = `<div class="hint" style="color:var(--danger);margin:0">${h(e.message)}</div>`;
      toast(e.message, 'error');
    } finally {
      runBtn.disabled = false;
    }
  };

  saveBtn.onclick = async () => {
    const picked = candidates.filter((c) => c.checked && !c.duplicate);
    if (!picked.length) return;
    saveBtn.disabled = true;
    saveBtn.textContent = '写入中…';
    try {
      await api(`/api/projects/${p.id}/relations/batch`, 'POST', {
        relations: picked.map((c) => ({
          from: c.fromId,
          to: c.toId,
          type: c.type,
          description: c.description,
          strength: c.strength
        }))
      });
      close();
      toast(`已写入 ${picked.length} 条人物关系`, 'success');
      await refreshProject();
    } catch (e) {
      saveBtn.disabled = false;
      refreshSaveLabel();
      toast(e.message, 'error');
    }
  };
}

/* ------------------------------ 旧时间线视图（已由大纲模块取代，保留但不再挂载） ------------------------------ */

function renderLegacyTimeline() {
  const p = state.project;
  const nodes = [...p.timeline].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || '';

  $('#tabTimeline').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">剧情时间线</h1>
        <p class="page-sub">共 ${nodes.length} 个节点，AI 可扩写单章、续写节点、优化节奏</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ai" id="tlContinue">AI 续写节点</button>
        <button class="btn btn-ai" id="tlPolish">一键优化节奏</button>
        <button class="btn btn-primary" id="tlAdd">新增节点</button>
      </div>
    </div>
    <div class="timeline">
      ${
        nodes.length
          ? nodes
              .map(
                (n) => `
        <div class="tl-node">
          <div class="tl-card">
            <div class="tl-head">
              <span class="tl-chapter">第 ${n.chapter || '?'} 章</span>
              <span class="tl-title">${h(n.title)}</span>
              ${n.characters && n.characters.length ? n.characters.map((cid) => `<span class="tag">${h(nameOf(cid))}</span>`).join('') : ''}
            </div>
            ${n.summary ? `<div class="tl-summary">${h(n.summary)}</div>` : ''}
            ${n.detail ? `<div class="tl-detail">${h(n.detail)}</div>` : ''}
            ${n.foreshadowing ? `<div class="tl-foreshadow">伏笔：${h(n.foreshadowing)}</div>` : ''}
            <div class="tl-actions">
              <button class="btn btn-sm btn-ai" data-ai-node="${n.id}">AI 扩写</button>
              <button class="btn btn-sm btn-ai" data-ai-trope="${n.id}">AI 桥段</button>
              <button class="btn btn-sm btn-ai" data-ai-foreshadow="${n.id}">AI 伏笔</button>
              <button class="btn btn-sm" data-edit-node="${n.id}">编辑</button>
              <button class="btn btn-sm btn-ghost" data-del-node="${n.id}">删除</button>
            </div>
          </div>
        </div>`
              )
              .join('')
          : `<div class="empty">还没有剧情节点，点击「新增节点」或让 AI 续写</div>`
      }
    </div>`;

  $('#tlAdd').onclick = () => openNodeForm();
  $('#tlContinue').onclick = aiContinueTimeline;
  $('#tlPolish').onclick = aiPolishTimeline;

  $$('[data-edit-node]', $('#tabTimeline')).forEach((b) => {
    b.onclick = () => openNodeForm(p.timeline.find((n) => n.id === b.dataset.editNode));
  });
  $$('[data-del-node]', $('#tabTimeline')).forEach((b) => {
    b.onclick = async () => {
      if (!(await confirmDialog('确定删除该剧情节点？'))) return;
      await api(`/api/projects/${p.id}/timeline/${b.dataset.delNode}`, 'DELETE');
      toast('已删除', 'success');
      refreshProject();
    };
  });
  $$('[data-ai-node]', $('#tabTimeline')).forEach((b) => {
    b.onclick = () => aiExpandNode(p.timeline.find((n) => n.id === b.dataset.aiNode));
  });
  $$('[data-ai-trope]', $('#tabTimeline')).forEach((b) => {
    b.onclick = () => aiGenerateTrope(p.timeline.find((n) => n.id === b.dataset.aiTrope));
  });
  $$('[data-ai-foreshadow]', $('#tabTimeline')).forEach((b) => {
    b.onclick = () => aiForeshadow(p.timeline.find((n) => n.id === b.dataset.aiForeshadow));
  });
}

/**
 * 节点编辑表单
 * @param {object} outline 所属大纲；不传则写入默认剧情大纲
 * @param {object} node    已有节点表示编辑，否则为新增
 */
function openNodeForm(outline, node) {
  const p = state.project;
  const target = outline || defaultPlotOutline();
  if (!target) return toast('请先在大纲页新建一本大纲', 'error');
  const editing = Boolean(node);
  const n = node || {};
  const outlineNodes = target.nodes || [];
  const charOptions = p.characters
    .map(
      (c) =>
        `<label style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;font-size:13px">
          <input type="checkbox" value="${c.id}" ${(n.characters || []).includes(c.id) ? 'checked' : ''} /> ${h(c.name)}
        </label>`
    )
    .join('');

  const statusOptions = [
    ['planned', '计划中'],
    ['writing', '进行中'],
    ['done', '已完成']
  ];

  const { root, close } = openModal({
    title: editing ? `编辑节点 · ${target.title}` : `新增节点 · ${target.title}`,
    wide: true,
    body: `
      <div class="form-row">
        <div class="field" style="flex:2"><label>节点标题 *</label><input class="input" id="nTitle" value="${h(n.title || '')}" /></div>
        <div class="field"><label>章节号 / 序号</label><input class="input" id="nChapter" type="number" value="${n.chapter || outlineNodes.length + 1}" /></div>
        <div class="field"><label>状态</label>
          <select class="select" id="nStatus">
            ${statusOptions.map(([v, t]) => `<option value="${v}" ${(n.status || 'planned') === v ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label>节点概述</label><textarea class="textarea" id="nSummary" style="min-height:60px">${h(n.summary || '')}</textarea></div>
      <div class="field"><label>详细内容</label><textarea class="textarea" id="nDetail" style="min-height:150px">${h(n.detail || '')}</textarea></div>
      <div class="form-row">
        <div class="field"><label>地点</label><input class="input" id="nLocation" value="${h(n.location || '')}" /></div>
        <div class="field"><label>时间</label><input class="input" id="nTime" value="${h(n.time || '')}" /></div>
      </div>
      <div class="field"><label>伏笔</label><textarea class="textarea" id="nForeshadow" style="min-height:60px">${h(n.foreshadowing || '')}</textarea></div>
      <div class="field"><label>涉及角色</label><div id="nChars">${charOptions || '<span class="hint">暂无角色</span>'}</div></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="nSave">保存</button>`
  });

  $('#nSave', root).onclick = async () => {
    const title = $('#nTitle', root).value.trim();
    if (!title) return toast('请填写节点标题', 'error');
    const body = {
      title,
      chapter: Number($('#nChapter', root).value) || outlineNodes.length + 1,
      summary: $('#nSummary', root).value,
      detail: $('#nDetail', root).value,
      location: $('#nLocation', root).value,
      time: $('#nTime', root).value,
      foreshadowing: $('#nForeshadow', root).value,
      status: $('#nStatus', root).value,
      characters: $$('#nChars input:checked', root).map((i) => i.value)
    };
    try {
      if (editing) {
        await api(`/api/projects/${p.id}/outlines/${target.id}/nodes/${node.id}`, 'PUT', body);
      } else {
        await api(`/api/projects/${p.id}/outlines/${target.id}/nodes`, 'POST', body);
      }
      close();
      toast('已保存', 'success');
      refreshProject();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** 单章剧情扩写 */
function aiExpandNode(node) {
  const p = state.project;
  openAIPanel({
    title: `AI 扩写 · ${node.title}`,
    scene: 'chapter_expand',
    inputLabel: '扩写要求',
    placeholder: '例如：重点写两人的对峙，加入一段雨夜场景',
    presets: ['扩写剧情详情', '生成对话片段', '设计场景描写', '补足情绪转折'],
    defaultInput: `节点：${node.title}（第 ${node.chapter} 章）\n概述：${node.summary || '暂无'}\n现有内容：${node.detail || '暂无'}`,
    context: projectContext(),
    saveLabel: '保存到该节点',
    onSave: async (parsed) => {
      const d = parsed.data || {};
      const detail = d.detail || parsed.content || '';
      const patch = { detail };
      if (d.scene) patch.summary = node.summary || d.scene.slice(0, 80);
      await updateOutlineNode(node.id, patch);
      toast('已保存到节点详情', 'success');
      await refreshProject();
    }
  });
}

/** 桥段生成 */
function aiGenerateTrope(node, outline) {
  const p = state.project;
  openAIPanel({
    title: `AI 桥段 · ${node.title}`,
    scene: 'trope_generate',
    inputLabel: '桥段类型与要求',
    placeholder: '例如：在这一章安排一次决裂，原因是误以为对方背叛',
    presets: ['告白', '决裂', '重逢', '打脸'],
    defaultInput: `所在节点：${node.title}（第 ${node.chapter} 章）\n概述：${node.summary || '暂无'}`,
    context: projectContext(),
    saveLabel: '添加为剧情节点',
    onSave: async (parsed) => {
      const beats = (parsed.data && parsed.data.beats) || [];
      if (!beats.length) throw new Error('AI 没有返回可用的桥段');
      const nodes = beats.map((b, i) => ({
        title: b.title || `桥段 ${i + 1}`,
        chapter: (Number(node.chapter) || 1) + i + 1,
        summary: b.summary || '',
        detail: b.detail || ''
      }));
      await addOutlineNodes(nodes, outline ? outline.id : undefined);
      toast(`已添加 ${nodes.length} 个桥段节点`, 'success');
      await refreshProject();
    }
  });
}

/** 伏笔埋设 */
function aiForeshadow(node) {
  const p = state.project;
  openAIPanel({
    title: `AI 伏笔 · ${node.title}`,
    scene: 'foreshadow',
    inputLabel: '伏笔方向（可留空让 AI 自主设计）',
    placeholder: '例如：为后期主角身份反转做铺垫',
    presets: ['为身份反转埋线', '为感情线埋伏笔', '埋一个道具伏笔', '设计一个双关台词伏笔'],
    defaultInput: `节点：${node.title}（第 ${node.chapter} 章）\n概述：${node.summary || '暂无'}\n现有伏笔：${node.foreshadowing || '暂无'}`,
    context: projectContext(),
    saveLabel: '保存到该节点伏笔',
    onSave: async (parsed) => {
      const d = parsed.data || {};
      const text = d.foreshadowing || parsed.content || '';
      await updateOutlineNode(node.id, { foreshadowing: text });
      toast('已保存伏笔', 'success');
      await refreshProject();
    }
  });
}

/** 续写节点（写入指定大纲，默认剧情大纲） */
function aiContinueOutline(outline) {
  const target = outline || defaultPlotOutline();
  const p = state.project;
  if (!target || !(target.nodes || []).length) return toast('先创建至少一个节点，AI 才能续写', 'error');
  openAIPanel({
    title: 'AI 续写节点',
    scene: 'timeline_continue',
    inputLabel: '续写方向（可留空）',
    placeholder: '例如：接下来进入宗门大比，主角必须隐藏实力',
    presets: ['自然推进主线', '制造一次小高潮', '转入感情线', '埋下新反派线索'],
    defaultInput: '请基于现有大纲自然续写后续节点。',
    context: projectContext(),
    saveLabel: '批量插入大纲',
    onSave: async (parsed) => {
      const list = (parsed.data && parsed.data.nodes) || [];
      if (!list.length) throw new Error('AI 没有返回可用的节点');
      if (!(await confirmDialog(`将插入 ${list.length} 个新节点到《${target.title}》，是否继续？`, '插入'))) return;
      const base = (target.nodes || []).reduce((m, n) => Math.max(m, Number(n.chapter) || 0), 0);
      const nodes = list.map((n, i) => ({
        title: n.title || `续写节点 ${i + 1}`,
        chapter: Number(n.chapter) || base + i + 1,
        summary: n.summary || '',
        detail: n.detail || '',
        foreshadowing: n.foreshadowing || ''
      }));
      await addOutlineNodes(nodes, target.id);
      toast(`已插入 ${nodes.length} 个节点`, 'success');
      await refreshProject();
    }
  });
}

/** 一键优化节奏（写入指定大纲，默认剧情大纲） */
function aiPolishOutline(outline) {
  const target = outline || defaultPlotOutline();
  const p = state.project;
  openAIPanel({
    title: 'AI 一键优化节奏',
    scene: 'outline_polish',
    inputLabel: '优化侧重',
    placeholder: '例如：前半段太拖，希望尽快进入冲突',
    presets: ['整体节奏诊断', '删减冗余情节', '补充过渡节点', '加强章节钩子'],
    defaultInput: '请分析现有大纲的剧情密度与起伏节奏，给出调整建议。',
    context: projectContext(),
    saveLabel: '插入建议的新增节点',
    optionalSave: true,
    onSave: async (parsed) => {
      const list = (parsed.data && parsed.data.addNodes) || [];
      if (!list.length) return toast('本次建议没有新增节点可插入', '');
      const base = (target.nodes || []).reduce((m, n) => Math.max(m, Number(n.chapter) || 0), 0);
      const nodes = list.map((n, i) => ({
        title: n.title || `过渡节点 ${i + 1}`,
        chapter: Number(n.chapter) || base + i + 1,
        summary: n.summary || '',
        detail: n.detail || ''
      }));
      await addOutlineNodes(nodes, target.id);
      toast(`已插入 ${nodes.length} 个建议节点`, 'success');
      await refreshProject();
    }
  });
}

/* ------------------------------ 全局 AI 工具箱 ------------------------------ */

function handleGlobalAiAction(action) {
  if (action === 'assistant') return window.Assistant ? window.Assistant.toggle() : null;
  if (action === 'outline') return aiGenerateOutline();
  if (action === 'worldview') return aiGlobalWorldview();
  if (action === 'fragment') return aiFragmentSort();
  if (action === 'consistency') return aiConsistencyCheck();
  if (action === 'review') return aiProjectReview();
  if (action === 'history') return openHistory();
  if (action === 'prompts') return openPromptsEditor();
}

/** 整体大纲生成 → 创建新项目 */
function aiGenerateOutline() {
  openAIPanel({
    title: 'AI 生成整体大纲',
    scene: 'outline_generate',
    inputLabel: '作品信息（作品名 / 梗概 / 题材 / 核心CP）',
    placeholder: '例如：作品名《长夜将明》，落魄剑客复仇，古风悬疑，CP 沈砚×苏晚',
    presets: ['三幕式复仇爽文', '古风权谋虐恋', '都市悬疑群像', '仙侠升级流'],
    defaultInput: '',
    saveLabel: '创建为新项目',
    onSave: async (parsed) => {
      const d = parsed.data || {};
      const title = parsed.title || 'AI 大纲作品';
      const project = await api('/api/projects', 'POST', {
        name: title,
        summary: parsed.coreConflict || d.coreConflict || '',
        genre: '',
        coreCouple: ''
      });
      // 写入世界观/大纲正文
      await api(`/api/projects/${project.id}`, 'PUT', { worldview: parsed.content || '' });

      // 角色
      if (Array.isArray(d.characters) && d.characters.length) {
        await api(`/api/projects/${project.id}/characters/batch`, 'POST', { characters: d.characters });
      }
      // 三幕关键节点 → 新建项目的默认剧情大纲
      const nodes = [];
      let chapter = 1;
      (d.acts || []).forEach((act) => {
        (act.keyNodes || []).forEach((kn) => {
          nodes.push({
            title: kn.title || '未命名节点',
            chapter: chapter++,
            summary: `${act.name || ''}：${kn.summary || ''}`,
            detail: kn.summary || ''
          });
        });
      });
      if (nodes.length) {
        const outline = (project.outlines || [])[0];
        if (outline) {
          await api(`/api/projects/${project.id}/outlines/${outline.id}/nodes/batch`, 'POST', { nodes });
        }
      }
      toast('新项目已创建', 'success');
      await loadProjects();
      openProject(project.id);
    }
  });
}

/** 世界观扩写（无项目时也可用） */
function aiGlobalWorldview() {
  const p = state.project;
  openAIPanel({
    title: 'AI 世界观扩写',
    scene: 'worldview_expand',
    inputLabel: '设定基础与补充要求',
    placeholder: '例如：一个灵气枯竭的修仙世界，宗门靠垄断灵脉维持统治',
    presets: ['补全时代背景', '设计势力分布', '补充世界规则', '设计禁忌与代价'],
    defaultInput: p ? `${p.name}：${p.summary || '暂无梗概'}\n现有设定：${(p.worldview || '暂无').slice(0, 600)}` : '',
    context: p ? projectContext() : '',
    saveLabel: p ? '保存到当前项目世界观' : '仅查看结果',
    canSave: Boolean(p),
    onSave: async (parsed) => {
      const text = (parsed.data && parsed.data.worldview) || parsed.content || '';
      await api(`/api/projects/${p.id}`, 'PUT', { worldview: text });
      toast('已保存到世界观', 'success');
      await refreshProject();
    }
  });
}

/** 碎片整理 → 一键导入 */
function aiFragmentSort() {
  const p = state.project;
  if (!p) return toast('请先打开一个作品，再整理碎片', 'error');
  openAIPanel({
    title: 'AI 一键整理碎片',
    scene: 'fragment_sort',
    inputLabel: '粘贴零散笔记、剧情碎片、灵感片段',
    placeholder: '把想到的角色设定、关系、剧情桥段随手贴进来，AI 会自动分类成结构化内容',
    presets: [],
    defaultInput: '',
    inputRows: 10,
    context: projectContext(),
    saveLabel: '一键导入当前项目',
    onSave: async (parsed) => {
      const d = parsed.data || {};
      let charCount = 0;
      let relCount = 0;
      let nodeCount = 0;

      // 先补角色，建立「名字 → ID」映射
      const nameToId = {};
      p.characters.forEach((c) => { nameToId[c.name] = c.id; });

      const newChars = (d.characters || []).filter((c) => c && c.name);
      if (newChars.length) {
        const created = await api(`/api/projects/${p.id}/characters/batch`, 'POST', { characters: newChars });
        created.forEach((c) => { nameToId[c.name] = c.id; });
        charCount = created.length;
      }

      const rels = (d.relations || [])
        .map((r) => ({
          from: nameToId[r.from],
          to: nameToId[r.to],
          type: r.type,
          description: r.description
        }))
        .filter((r) => r.from && r.to);
      if (rels.length) {
        const created = await api(`/api/projects/${p.id}/relations/batch`, 'POST', { relations: rels });
        relCount = created.length;
      }

      const nodes = (d.timeline || []).filter((n) => n && n.title);
      if (nodes.length) {
        const base = (defaultPlotOutline()?.nodes || []).reduce((m, n) => Math.max(m, Number(n.chapter) || 0), 0);
        const payload = nodes.map((n, i) => ({
          title: n.title,
          chapter: Number(n.chapter) || base + i + 1,
          summary: n.summary || '',
          detail: n.detail || ''
        }));
        const result = await addOutlineNodes(payload);
        nodeCount = result.created.length;
      }

      toast(`导入完成：角色 ${charCount}、关系 ${relCount}、节点 ${nodeCount}`, 'success');
      await refreshProject();
    }
  });
}

/** 人设一致性校验 */
function aiConsistencyCheck() {
  const p = state.project;
  if (!p) return toast('请先打开一个作品', 'error');
  openAIPanel({
    title: 'AI 人设一致性校验',
    scene: 'consistency_check',
    inputLabel: '特别关注（可留空）',
    placeholder: '例如：重点检查女主在前后章节的性格是否一致',
    presets: ['扫描全部角色', '重点检查主角', '检查感情线逻辑'],
    defaultInput: '请扫描当前作品的所有角色设定与剧情节点，找出人设矛盾与逻辑 bug。',
    context: projectContext(),
    canSave: false
  });
}

/** 项目整体优化建议 */
function aiProjectReview() {
  const p = state.project;
  if (!p) return toast('请先打开一个作品', 'error');
  openAIPanel({
    title: 'AI 项目整体优化建议',
    scene: 'project_review',
    inputLabel: '希望重点关注',
    placeholder: '例如：更关注感情线节奏，人设其次',
    presets: ['人设合理性优先', '剧情逻辑优先', '感情线节奏优先', '全面体检'],
    defaultInput: '请通读当前作品的全部设定，给出人设合理性、剧情逻辑、感情线节奏三方面的修改建议。',
    context: projectContext(),
    canSave: false
  });
}

/* ------------------------------ AI 设置 ------------------------------ */

async function openAiSettings() {
  let cfg = state.aiConfig;
  try {
    cfg = await api('/api/ai/config');
  } catch (e) {}

  const { root, close } = openModal({
    title: 'AI 设置',
    wide: true,
    body: `
      <div class="field" style="display:flex;align-items:center;justify-content:space-between;border:1px solid #e5e7eb;padding:10px 12px;border-radius:8px">
        <div>
          <div style="font-size:13px;font-weight:500">启用 AI 功能</div>
          <div class="hint" style="margin:0">关闭后所有 AI 入口都会隐藏，不影响手动写作</div>
        </div>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="aiEnabled" ${cfg.enabled ? 'checked' : ''} />
          <span style="font-size:13px">开启</span>
        </label>
      </div>

      <div class="field" style="margin-top:14px">
        <label>接口地址（兼容 OpenAI 协议）</label>
        <input class="input" id="aiBaseUrl" value="${h(cfg.base_url || 'https://api.deepseek.com/v1')}" />
        <div class="hint">DeepSeek：https://api.deepseek.com/v1　Ollama 本地：http://localhost:11434/v1</div>
      </div>

      <div class="field">
        <label>API 密钥</label>
        <input class="input" id="aiKey" type="password" placeholder="${cfg.hasApiKey ? '已配置 ' + h(cfg.apiKeyMask) + '，留空表示不修改' : '请输入 API Key'}" />
        <div class="hint">密钥只保存在本机 config/ai-config.json，前端不会读取明文</div>
      </div>

      <div class="form-row">
        <div class="field">
          <label>模型名称</label>
          <input class="input" id="aiModel" value="${h(cfg.model_name || 'deepseek-chat')}" />
          <div class="hint">DeepSeek：deepseek-chat / deepseek-reasoner</div>
        </div>
        <div class="field">
          <label>最大输出 Token</label>
          <input class="input" id="aiMaxTokens" type="number" min="256" max="16000" value="${cfg.max_tokens || 8192}" />
          <div class="hint">建议 8192；生成整体大纲等长内容时若被截断，程序会自动加长重试一次</div>
        </div>
      </div>

      <div class="field">
        <label>温度（0 更稳定，1 更发散）：<span id="tempVal">${cfg.temperature != null ? cfg.temperature : 0.7}</span></label>
        <input type="range" id="aiTemp" min="0" max="1" step="0.05" value="${cfg.temperature != null ? cfg.temperature : 0.7}" style="width:100%" />
      </div>

      <div id="aiTestResult" class="hint"></div>`,
    footer: `
      <button class="btn" id="aiTest">连接测试</button>
      <button class="btn" data-close>取消</button>
      <button class="btn btn-primary" id="aiSaveCfg">保存</button>`
  });

  $('#aiTemp', root).oninput = (e) => { $('#tempVal', root).textContent = e.target.value; };

  const collect = () => {
    const body = {
      enabled: $('#aiEnabled', root).checked,
      base_url: $('#aiBaseUrl', root).value.trim(),
      model_name: $('#aiModel', root).value.trim(),
      temperature: Number($('#aiTemp', root).value),
      max_tokens: Number($('#aiMaxTokens', root).value) || 8192
    };
    const key = $('#aiKey', root).value.trim();
    if (key) body.api_key = key;
    return body;
  };

  $('#aiSaveCfg', root).onclick = async () => {
    try {
      await api('/api/ai/config', 'PUT', collect());
      await loadAiConfig();
      toast('AI 配置已保存', 'success');
      close();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  $('#aiTest', root).onclick = async () => {
    const box = $('#aiTestResult', root);
    box.textContent = '正在测试连接…';
    box.style.color = '#6b7280';
    try {
      // 先保存再测试，避免测试的是旧配置
      await api('/api/ai/config', 'PUT', collect());
      await loadAiConfig();
      const data = await api('/api/ai/test', 'POST', {});
      box.style.color = '#16a34a';
      box.textContent = `连接成功，耗时 ${data.latency}ms，模型：${data.model}`;
      toast('连接成功', 'success');
    } catch (e) {
      box.style.color = '#dc2626';
      box.textContent = `连接失败：${e.message}`;
    }
  };
}

/* ------------------------------ 通用 AI 生成面板 ------------------------------ */

/**
 * @param {object} opts
 *  title       面板标题
 *  scene       提示词场景 key
 *  inputLabel  输入框标题
 *  placeholder 输入框占位
 *  presets     预设选项数组
 *  defaultInput 默认输入
 *  inputRows   输入框行数
 *  context     传给模型的上下文
 *  saveLabel   保存按钮文案
 *  canSave     是否显示保存按钮，默认 true
 *  optionalSave 保存按钮为可选操作（无数据时可点）
 *  onSave      async (parsed, editedText) => void
 */
function openAIPanel(opts) {
  const {
    title, scene, inputLabel = '需求', placeholder = '', presets = [],
    defaultInput = '', inputRows = 4, context = '', saveLabel = '保存',
    canSave = true, optionalSave = false, onSave
  } = opts;

  const modal = openModal({
    title,
    wide: true,
    body: `
      <div class="field">
        <label>${h(inputLabel)}</label>
        <div class="ai-presets" id="aiPresets">
          ${presets.map((p) => `<button class="chip" data-preset="${h(p)}">${h(p)}</button>`).join('')}
        </div>
        <textarea class="textarea" id="aiInput" rows="${inputRows}" placeholder="${h(placeholder)}" style="min-height:${inputRows * 24}px">${h(defaultInput)}</textarea>
      </div>

      <div class="field" style="display:flex;align-items:center;gap:8px">
        <button class="btn btn-primary" id="aiRun">开始生成</button>
        <button class="btn" id="aiStreamBtn">流式输出：开</button>
        <span class="hint" style="margin:0" id="aiStatus"></span>
      </div>

      <div class="field">
        <label>生成结果（可直接编辑，保存时以这里和下方 JSON 为准）</label>
        <textarea class="textarea" id="aiResult" style="min-height:220px" placeholder="等待生成…"></textarea>
      </div>

      <details>
        <summary style="cursor:pointer;color:#6b7280;font-size:12px">查看 / 编辑结构化 JSON（落库以此为准）</summary>
        <textarea class="textarea" id="aiJson" style="min-height:180px;margin-top:8px;font-family:Consolas,monospace;font-size:12px"></textarea>
      </details>

      <div class="ai-meta">
        <span id="aiMeta"></span>
        <span id="aiToken"></span>
      </div>

      <div id="aiError" class="hint" style="color:#dc2626"></div>`,
    footer: `
      <button class="btn" data-close>关闭</button>
      ${canSave ? `<button class="btn btn-primary" id="aiSaveBtn" disabled>${h(saveLabel)}</button>` : ''}`
  });

  const { root, close } = modal;
  let parsed = null;
  let rawText = '';
  let contentText = '';
  let busy = false;

  // 预设点选：追加到输入框
  $$('[data-preset]', root).forEach((btn) => {
    btn.onclick = () => {
      const ta = $('#aiInput', root);
      const text = btn.dataset.preset;
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n${text}` : text;
      btn.classList.add('active');
    };
  });

  $('#aiStreamBtn', root).onclick = () => {
    state.streamEnabled = !state.streamEnabled;
    $('#aiStreamBtn', root).textContent = `流式输出：${state.streamEnabled ? '开' : '关'}`;
  };
  $('#aiStreamBtn', root).textContent = `流式输出：${state.streamEnabled ? '开' : '关'}`;

  const setBusy = (v) => {
    busy = v;
    $('#aiRun', root).disabled = v;
    $('#aiStatus', root).textContent = v ? '生成中…' : '';
  };

  $('#aiRun', root).onclick = async () => {
    if (busy) return;
    const input = $('#aiInput', root).value.trim();
    if (!input) return toast('请先填写需求', 'error');
    setBusy(true);
    $('#aiError', root).textContent = '';
    $('#aiResult', root).value = '';
    $('#aiJson', root).value = '';
    $('#aiMeta', root).textContent = '';
    $('#aiToken', root).textContent = '';
    const saveBtn = $('#aiSaveBtn', root);
    if (saveBtn) saveBtn.disabled = true;

    try {
      // 统一渲染入口，流式与非流式结果走同一套展示逻辑
      const renderData = (data) => {
        rawText = data.raw || '';
        parsed = data.parsed || null;
        contentText = (parsed && parsed.content) || rawText;
        $('#aiResult', root).value = contentText;
        $('#aiJson', root).value = parsed ? JSON.stringify(parsed, null, 2) : '';
        $('#aiError', root).textContent = data.parseError || '';
        if (data.usage && data.inputTokensEstimate) {
          $('#aiToken', root).textContent = `输入约 ${data.inputTokensEstimate} tokens · 输出 ${data.usage.completion_tokens || '?'} tokens`;
        }
      };

      let data;
      if (state.streamEnabled) {
        data = await streamGenerate(scene, input, context, (delta) => {
          const ta = $('#aiResult', root);
          ta.value += delta;
          ta.scrollTop = ta.scrollHeight;
        });
      } else {
        data = await api('/api/ai/generate', 'POST', { scene, input, context });
      }

      // 输出被 max_tokens 截断时 JSON 一定不完整，自动放宽上限重跑一次
      if (!data.parsed && data.truncated) {
        toast('AI 输出被截断，正在用更大输出上限重试…');
        try {
          const retry = await api('/api/ai/generate', 'POST', {
            scene,
            input,
            context,
            options: { maxTokens: 16000 }
          });
          if (retry.parsed || String(retry.raw || '').length > String(data.raw || '').length) data = retry;
        } catch (e) {
          // 重试失败就保留第一次结果，错误信息已在原结果里
        }
      }

      renderData(data);
      if (parsed) {
        $('#aiMeta', root).textContent = `模型输出已解析 · 场景：${scene}`;
        if (saveBtn) saveBtn.disabled = false;
      } else if (data.truncated) {
        $('#aiMeta', root).textContent = '输出被截断且未能解析为 JSON，已保留原文';
        if (saveBtn && optionalSave) saveBtn.disabled = false;
      } else {
        $('#aiMeta', root).textContent = '未能解析为结构化 JSON，你仍可直接编辑文本';
        if (saveBtn && optionalSave) saveBtn.disabled = false;
      }
    } catch (e) {
      $('#aiError', root).textContent = e.message;
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveBtn = $('#aiSaveBtn', root);
  if (saveBtn) {
    saveBtn.onclick = async () => {
      if (busy) return;
      // JSON 优先；若用户没改 JSON，则把文本编辑同步回 content
      let payload = null;
      const jsonText = $('#aiJson', root).value.trim();
      if (jsonText) {
        try {
          payload = JSON.parse(jsonText);
        } catch (e) {
          return toast('结构化 JSON 格式有误，请修正后再保存', 'error');
        }
      } else if (parsed) {
        payload = parsed;
      }

      const edited = $('#aiResult', root).value;
      if (payload) {
        if (!payload.content || edited !== contentText) payload.content = edited;
        payload.data = payload.data || {};
      } else {
        payload = { content: edited, data: {} };
      }

      try {
        saveBtn.disabled = true;
        await onSave(payload, edited);
        close();
      } catch (e) {
        saveBtn.disabled = false;
        toast(e.message || '保存失败', 'error');
      }
    };
  }
}

/** 流式生成：读取 SSE */
async function streamGenerate(scene, input, context, onDelta, options) {
  let res;
  try {
    res = await fetch('/api/ai/generate/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scene, input, context, options })
    });
  } catch (e) {
    throw friendlyFetchError(e);
  }
  if (!res.ok) {
    let msg = '请求失败';
    try {
      const j = await res.json();
      msg = j.message || msg;
    } catch (e) {}
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let final = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      let evt;
      try {
        evt = JSON.parse(payload);
      } catch (e) {
        continue;
      }
      if (evt.type === 'delta') onDelta(evt.text || '');
      else if (evt.type === 'done') final = evt;
      else if (evt.type === 'error') throw new Error(evt.message || '生成失败');
    }
  }
  if (!final) throw new Error('生成中断，请重试');
  return final;
}

/* ------------------------------ 生成历史 ------------------------------ */

async function openHistory() {
  let items = [];
  try {
    items = await api('/api/ai/history');
  } catch (e) {
    toast(e.message, 'error');
    return;
  }
  const { root, close } = openModal({
    title: 'AI 生成历史（最近 100 条）',
    wide: true,
    body: items.length
      ? `<div class="list-check">${items
          .map(
            (it) => `
        <div class="check-item" style="cursor:pointer" data-his="${it.id}">
          <div style="flex:1">
            <div class="t">${h(it.scene)} · ${h(it.model || '')}</div>
            <div class="s">${h(formatDate(it.at))}</div>
          </div>
          <span style="font-size:12px;color:#2563eb">查看</span>
        </div>`
          )
          .join('')}</div>`
      : '<p class="hint">还没有生成记录</p>',
    footer: `<button class="btn" data-close>关闭</button>`
  });

  $$('[data-his]', root).forEach((el) => {
    el.onclick = () => {
      const item = items.find((x) => x.id === el.dataset.his);
      if (!item) return;
      const sub = openModal({
        title: `生成记录 · ${item.scene}`,
        wide: true,
        body: `<div class="markdown-box" style="max-height:60vh;overflow:auto">${h(item.raw || '')}</div>`,
        footer: `<button class="btn" data-close>关闭</button>`
      });
    };
  });
}

/* ------------------------------ 提示词模板 ------------------------------ */

async function openPromptsEditor() {
  let data;
  try {
    data = await api('/api/ai/prompts');
  } catch (e) {
    return toast(e.message, 'error');
  }
  const scenes = data.scenes || {};
  const keys = Object.keys(scenes);

  const { root, close } = openModal({
    title: '提示词模板管理',
    wide: true,
    body: `
      <p class="hint" style="margin-top:0">下面是每个场景的系统提示词，可自行优化。保存后会写入 config/prompts.json。</p>
      ${keys
        .map(
          (k) => `
        <details style="border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;margin-bottom:8px">
          <summary style="cursor:pointer;font-size:13px;font-weight:500">${h(scenes[k].label || k)} <span class="tag">${h(k)}</span></summary>
          <div class="field" style="margin-top:10px">
            <label>系统提示词</label>
            <textarea class="textarea" data-system="${k}" style="min-height:120px">${h(scenes[k].system || '')}</textarea>
          </div>
          <div class="field">
            <label>输出 JSON 结构</label>
            <textarea class="textarea" data-schema="${k}" style="min-height:90px;font-family:Consolas,monospace;font-size:12px">${h(scenes[k].schema || '')}</textarea>
          </div>
        </details>`
        )
        .join('')}`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="promptSave">保存提示词</button>`
  });

  $('#promptSave', root).onclick = async () => {
    const next = JSON.parse(JSON.stringify(data));
    keys.forEach((k) => {
      const sys = $(`[data-system="${k}"]`, root).value;
      const schema = $(`[data-schema="${k}"]`, root).value;
      next.scenes[k].system = sys;
      next.scenes[k].schema = schema;
    });
    try {
      await api('/api/ai/prompts', 'PUT', next);
      toast('提示词已保存', 'success');
      close();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/* ------------------------------ 项目上下文 ------------------------------ */

/**
 * 组装项目上下文，供模型参考
 * 只带关键信息，避免上下文过长导致费用上升
 */
function projectContext() {
  const p = state.project;
  if (!p) return '';
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || '';
  return {
    works: {
      name: p.name,
      genre: p.genre,
      coreCouple: p.coreCouple,
      summary: p.summary,
      worldview: (p.worldview || '').slice(0, 2000)
    },
    characters: p.characters.map((c) => ({
      name: c.name,
      role: c.role,
      personality: c.personality,
      background: c.background,
      arc: c.arc,
      // 小传可能很长，只带开头一段，避免上下文被单个人物撑爆
      bio: (c.bio || '').slice(0, 400),
      notes: (c.notes || '').slice(0, 300)
    })),
    relations: p.relations.map((r) => ({
      from: nameOf(r.from),
      to: nameOf(r.to),
      type: r.type,
      description: r.description
    })),
    // 多本大纲分别带给模型，便于区分剧情、人物、设定等维度
    outlines: projectOutlines().map((ol) => ({
      title: ol.title,
      type: ol.type,
      description: (ol.description || '').slice(0, 300),
      nodes: [...(ol.nodes || [])]
        .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
        .slice(0, 60)
        .map((n) => ({
          chapter: n.chapter,
          title: n.title,
          summary: n.summary,
          foreshadowing: n.foreshadowing
        }))
    })),
    // 地图只带势力/区域/据点名称，图片不进入文本上下文
    maps: (p.maps || []).map((m) => ({
      name: m.name,
      factions: (m.factions || []).map((f) => f.name),
      regions: (m.regions || []).map((r) => r.name),
      markers: (m.markers || []).map((x) => x.name)
    })),
    chapters: (p.chapters || [])
      .slice()
      .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
      .slice(0, 20)
      .map((c) => ({ chapter: c.chapter, title: c.title, summary: c.summary }))
  };
}

/** 截断长文本 */
function truncate(text, max) {
  const str = String(text || '');
  return str.length > max ? `${str.slice(0, max)}…` : str;
}

/* ------------------------------ 启动 ------------------------------ */

init();
