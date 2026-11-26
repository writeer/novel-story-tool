/* ============================================================
 * 扩展视图：写作工作台 / 可视化大纲（思维导图）/ 世界观
 * 依赖 app.js 中的全局工具：state、api、toast、$、h、openModal 等
 * ============================================================ */

/* ============================================================
 * 一、写作工作台
 * ============================================================ */

const writingState = {
  chapterId: null,
  timer: null,
  dirty: false,
  saving: false,
  reading: false
};

function sortedChapters() {
  return [...(state.project.chapters || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
}

function currentChapter() {
  const list = sortedChapters();
  if (!list.length) return null;
  let ch = list.find((c) => c.id === writingState.chapterId);
  if (!ch) {
    ch = list[0];
    writingState.chapterId = ch.id;
  }
  return ch;
}

function countTextWords(text) {
  return String(text || '').replace(/\s/g, '').length;
}

function setSaveState(text) {
  const el = $('#chSaveState');
  if (el) el.textContent = text;
}

function updateWordCount(text) {
  const el = $('#chWordCount');
  if (el) el.textContent = `${countTextWords(text)} 字`;
}

function renderWriting() {
  const p = state.project;
  const chapters = sortedChapters();
  const ch = currentChapter();

  if (!ch) {
    writingState.chapterId = null;
    $('#tabWriting').innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">写作</h1>
          <p class="page-sub">按章节管理正文，编辑时自动保存</p>
        </div>
        <div class="page-actions"><button class="btn btn-primary" id="chAddEmpty">新建第一章</button></div>
      </div>
      <div class="empty">
        还没有章节，点击「新建第一章」开始写作<br/>
        <span style="font-size:12px">在大纲页规划剧情节点后，写作时会自动显示本章大纲与出场角色</span>
      </div>`;
    $('#chAddEmpty').onclick = addChapter;
    return;
  }

  const listHtml = chapters
    .map(
      (c) => `
      <div class="chapter-item ${c.id === ch.id ? 'active' : ''}" data-ch="${c.id}">
        <div class="chapter-item-main">
          <span class="chapter-no">${c.chapter || '?'}</span>
          <span class="chapter-name">${h(c.title || '未命名章节')}</span>
        </div>
        <span class="chapter-words">${c.wordCount || 0} 字</span>
      </div>`
    )
    .join('');

  const idx = chapters.findIndex((c) => c.id === ch.id);
  const totalWords = chapters.reduce((s, c) => s + (c.wordCount || 0), 0);

  $('#tabWriting').innerHTML = `
    <div class="writing-layout">
      <aside class="chapter-pane">
        <div class="pane-head">
          <span>章节 <em>${chapters.length}</em></span>
          <button class="btn btn-sm" id="chAdd">+ 新建</button>
        </div>
        <div class="chapter-list" id="chapterList">${listHtml}</div>
        <div class="pane-foot">总字数 ${totalWords}</div>
      </aside>

      <section class="editor-pane">
        <div class="editor-toolbar">
          <input class="input editor-title" id="chTitle" value="${h(ch.title)}" />
          <select class="select editor-status" id="chStatus">
            <option value="draft" ${ch.status === 'draft' ? 'selected' : ''}>草稿</option>
            <option value="revising" ${ch.status === 'revising' ? 'selected' : ''}>修改中</option>
            <option value="done" ${ch.status === 'done' ? 'selected' : ''}>已完成</option>
          </select>
          <span class="editor-meta" id="chWordCount">${ch.wordCount || 0} 字</span>
          <span class="editor-meta save-state" id="chSaveState">已保存</span>
          <button class="btn btn-sm" id="chReading">阅读</button>
          <button class="btn btn-sm btn-ghost" id="chDelete">删除</button>
        </div>
        <textarea class="editor-area" id="chContent" spellcheck="false"
          placeholder="从这里开始写正文……&#10;&#10;建议：一段一节，空行分段。">${h(ch.content || '')}</textarea>
        <div class="editor-pager">
          <button class="btn btn-sm" id="chPrev" ${idx <= 0 ? 'disabled' : ''}>← 上一章</button>
          <span class="pager-info">第 ${ch.chapter} 章 / 共 ${chapters.length} 章</span>
          <button class="btn btn-sm" id="chNext" ${idx >= chapters.length - 1 ? 'disabled' : ''}>下一章 →</button>
        </div>
      </section>

      <aside class="context-pane">
        <div class="panel">
          <div class="panel-title">本章大纲</div>
          <div id="chapterOutline"></div>
        </div>
        <div class="panel">
          <div class="panel-title">出场角色</div>
          <div id="chapterChars" class="context-chars"></div>
        </div>
        <div class="panel">
          <div class="panel-title">写作提示</div>
          <p class="hint" style="margin:0">编辑后 1 秒自动保存，Ctrl+S 可立即保存。切换章节或视图前也会自动落盘。</p>
        </div>
      </aside>
    </div>`;

  bindEditorEvents(ch);
  renderChapterContext(ch);
}

function bindEditorEvents(ch) {
  const titleEl = $('#chTitle');
  const contentEl = $('#chContent');

  const schedule = () => {
    writingState.dirty = true;
    setSaveState('未保存');
    updateWordCount(contentEl.value);
    renderChapterContext(ch, contentEl.value);
    clearTimeout(writingState.timer);
    writingState.timer = setTimeout(() => writingSave(true), 1000);
  };

  titleEl.addEventListener('input', schedule);
  contentEl.addEventListener('input', schedule);
  $('#chStatus').addEventListener('change', () => {
    schedule();
    writingSave(true);
  });

  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      writingSave(false);
    }
  };
  titleEl.addEventListener('keydown', onKey);
  contentEl.addEventListener('keydown', onKey);

  $$('.chapter-item', $('#chapterList')).forEach((el) => {
    el.onclick = () => selectChapter(el.dataset.ch);
  });

  $('#chAdd').onclick = addChapter;
  $('#chReading').onclick = async () => {
    await writingSave(true);
    writingState.reading = true;
    showReading();
  };
  $('#chDelete').onclick = deleteChapter;
  $('#chPrev').onclick = () => moveChapter(-1);
  $('#chNext').onclick = () => moveChapter(1);
}

/** 右侧上下文：本章大纲节点 + 出场角色 */
function renderChapterContext(ch, liveContent) {
  const p = state.project;
  const content = liveContent !== undefined ? liveContent : ch.content || '';
  // 本章大纲只取剧情大纲中章节号一致的节点
  const plot = defaultPlotOutline();
  const nodes = ((plot && plot.nodes) || []).filter((n) => Number(n.chapter) === Number(ch.chapter));

  const outlineEl = $('#chapterOutline');
  if (outlineEl) {
    outlineEl.innerHTML = nodes.length
      ? nodes
          .map(
            (n) => `
        <div class="context-node" data-node="${n.id}">
          <div class="context-node-title">${h(n.title)}</div>
          ${n.summary ? `<div class="context-node-sum">${h(truncate(n.summary, 60))}</div>` : ''}
        </div>`
          )
          .join('')
      : '<p class="hint" style="margin:0">本章还没有大纲节点，可到「大纲」或「时间线」页添加</p>';
    $$('[data-node]', outlineEl).forEach((el) => {
      el.onclick = () => openNodeForm(state.project.timeline.find((n) => n.id === el.dataset.node));
    });
  }

  const charsEl = $('#chapterChars');
  if (charsEl) {
    const fromNodes = new Set();
    nodes.forEach((n) => (n.characters || []).forEach((cid) => fromNodes.add(cid)));
    const mentioned = (p.characters || []).filter((c) => c.name && content.includes(c.name));
    const ids = new Set([...fromNodes, ...mentioned.map((c) => c.id)]);
    const list = [...ids]
      .map((id) => (p.characters || []).find((c) => c.id === id))
      .filter(Boolean);

    charsEl.innerHTML = list.length
      ? list
          .map((c) => {
            const tags = [];
            if (fromNodes.has(c.id)) tags.push('大纲');
            if (mentioned.some((m) => m.id === c.id)) tags.push('正文提及');
            return `<span class="context-char">${h(c.name)}<em>${tags.join('·')}</em></span>`;
          })
          .join('')
      : '<p class="hint" style="margin:0">本章暂未关联角色</p>';
  }
}

async function writingSave(silent) {
  const ch = currentChapter();
  if (!ch) return;
  if (writingState.saving) return;
  const titleEl = $('#chTitle');
  const contentEl = $('#chContent');
  if (!titleEl || !contentEl) return;

  const body = {
    title: titleEl.value.trim() || ch.title,
    content: contentEl.value,
    status: $('#chStatus') ? $('#chStatus').value : ch.status
  };
  if (body.title === ch.title && body.content === (ch.content || '') && body.status === ch.status) {
    writingState.dirty = false;
    setSaveState('已保存');
    return;
  }

  writingState.saving = true;
  setSaveState('保存中…');
  try {
    const updated = await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'PUT', body);
    Object.assign(ch, updated);
    writingState.dirty = false;
    const time = new Date().toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5);
    setSaveState(`已保存 ${time}`);
    // 局部更新列表字数，避免整页重绘导致光标丢失
    const wordEl = document.querySelector(`[data-ch="${ch.id}"] .chapter-words`);
    if (wordEl) wordEl.textContent = `${ch.wordCount || 0} 字`;
    const foot = document.querySelector('.pane-foot');
    if (foot) foot.textContent = `总字数 ${sortedChapters().reduce((s, c) => s + (c.wordCount || 0), 0)}`;
  } catch (e) {
    setSaveState('保存失败');
    toast(`保存失败：${e.message}`, 'error');
  } finally {
    writingState.saving = false;
  }
}

function writingFlush() {
  clearTimeout(writingState.timer);
  if (writingState.dirty) writingSave(true);
}

async function writingFlushAsync() {
  clearTimeout(writingState.timer);
  if (writingState.dirty) await writingSave(true);
}

async function selectChapter(id) {
  if (id === writingState.chapterId) return;
  await writingSave(true);
  writingState.chapterId = id;
  renderWriting();
}

async function moveChapter(delta) {
  const list = sortedChapters();
  const idx = list.findIndex((c) => c.id === writingState.chapterId);
  const target = list[idx + delta];
  if (!target) return;
  await writingSave(true);
  writingState.chapterId = target.id;
  if (writingState.reading) showReading();
  else renderWriting();
}

async function addChapter() {
  await writingSave(true);
  const list = sortedChapters();
  const max = list.reduce((m, c) => Math.max(m, Number(c.chapter) || 0), 0);
  try {
    const ch = await api(`/api/projects/${state.project.id}/chapters`, 'POST', {
      title: `第 ${max + 1} 章`
    });
    state.project.chapters.push(ch);
    writingState.chapterId = ch.id;
    writingState.reading = false;
    renderWriting();
    toast('已新建章节', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function deleteChapter() {
  const ch = currentChapter();
  if (!ch) return;
  if (!(await confirmDialog(`删除「${ch.title}」后正文无法恢复，确定删除？`, '删除'))) return;
  try {
    await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'DELETE');
    state.project.chapters = state.project.chapters.filter((c) => c.id !== ch.id);
    writingState.chapterId = null;
    writingState.reading = false;
    writingState.dirty = false;
    renderWriting();
    toast('已删除章节', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** 阅读模式：隐藏编辑区，按段落分页阅读 */
function showReading() {
  const chapters = sortedChapters();
  const ch = currentChapter();
  if (!ch) return;
  const idx = chapters.findIndex((c) => c.id === ch.id);

  const body = String(ch.content || '')
    .split(/\n{2,}/)
    .map((seg) => seg.trim())
    .filter(Boolean)
    .map((seg) => `<p>${h(seg).replace(/\n/g, '<br/>')}</p>`)
    .join('');

  $('#tabWriting').innerHTML = `
    <div class="reading-wrap">
      <div class="reading-bar">
        <button class="btn btn-sm" id="backEdit">← 返回编辑</button>
        <span class="pager-info">第 ${ch.chapter} 章 / 共 ${chapters.length} 章 · ${ch.wordCount || 0} 字</span>
        <button class="btn btn-sm" id="rdDelete">删除本章</button>
      </div>
      <article class="reading-article">
        <h1>${h(ch.title)}</h1>
        <div class="reading-body">${body || '<p class="hint">本章还没有正文</p>'}</div>
      </article>
      <div class="editor-pager reading-pager">
        <button class="btn btn-sm" id="rdPrev" ${idx <= 0 ? 'disabled' : ''}>← 上一章</button>
        <span class="pager-info">${ch.chapter} / ${chapters.length}</span>
        <button class="btn btn-sm" id="rdNext" ${idx >= chapters.length - 1 ? 'disabled' : ''}>下一章 →</button>
      </div>
    </div>`;

  $('#backEdit').onclick = () => {
    writingState.reading = false;
    renderWriting();
  };
  $('#rdPrev').onclick = () => moveChapter(-1);
  $('#rdNext').onclick = () => moveChapter(1);
  $('#rdDelete').onclick = deleteChapter;
}

window.WritingView = {
  flush: writingFlush,
  flushAsync: writingFlushAsync
};

/* ============================================================
 * 二、可视化大纲（思维导图）
 * ============================================================ */

let mmDragMove = null;

function renderLegacyMindmap() {
  const p = state.project;
  const nodes = [...(p.timeline || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));

  const header = `
    <div class="page-head">
      <div>
        <h1 class="page-title">大纲导图</h1>
        <p class="page-sub">以作品为根，按章节展开剧情节点；滚轮缩放、拖拽平移，点击节点可直接编辑</p>
      </div>
      <div class="page-actions">
        <button class="btn" id="mmReset">重置视图</button>
        <button class="btn" id="mmList">列表视图</button>
        <button class="btn btn-primary" id="mmAdd">新增节点</button>
      </div>
    </div>`;

  if (!nodes.length) {
    $('#tabMindmap').innerHTML =
      header +
      `<div class="empty">还没有剧情节点<br/>
        <span style="font-size:12px">先新增节点，或到「时间线」页用 AI 续写剧情</span>
      </div>`;
    $('#mmAdd').onclick = () => openNodeForm();
    $('#mmList').onclick = () => switchView('timeline');
    return;
  }

  // 按章节号分组，章节之间纵向排列，节点挂在章节右侧
  const groups = [];
  const groupMap = new Map();
  nodes.forEach((n) => {
    const key = Number(n.chapter) || 0;
    if (!groupMap.has(key)) {
      // 注意：必须把同一个对象同时放进 groups 和 map，否则节点会推进另一个空数组
      const group = { chapter: key, nodes: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    groupMap.get(key).nodes.push(n);
  });

  const NODE_H = 40;
  const NODE_GAP = 12;
  const GROUP_GAP = 26;
  const NODE_W = 230;
  const GROUP_W = 150;
  const ROOT_W = 170;
  const ROOT_X = 40;
  const GROUP_X = 320;
  const NODE_X = 580;

  let cursorY = 40;
  groups.forEach((g) => {
    g.height = Math.max(1, g.nodes.length) * (NODE_H + NODE_GAP) - NODE_GAP;
    g.top = cursorY;
    cursorY += g.height + GROUP_GAP;
  });

  const totalH = Math.max(cursorY + 40, 420);
  const totalW = NODE_X + NODE_W + 60;
  const rootY = totalH / 2;

  const links = [];
  const groupEls = [];
  const nodeEls = [];

  groups.forEach((g) => {
    const gy = g.top + g.height / 2;
    links.push(
      `<path class="mm-link" d="M ${ROOT_X + ROOT_W} ${rootY} C ${(ROOT_X + ROOT_W + GROUP_X) / 2} ${rootY}, ${(ROOT_X + ROOT_W + GROUP_X) / 2} ${gy}, ${GROUP_X} ${gy}" />`
    );
    groupEls.push(`
      <g class="mm-group">
        <rect x="${GROUP_X}" y="${gy - 18}" width="${GROUP_W}" height="36" rx="18" />
        <text x="${GROUP_X + GROUP_W / 2}" y="${gy + 5}" text-anchor="middle">${
      g.chapter ? '第 ' + g.chapter + ' 章' : '未分章'
    }</text>
      </g>`);

    g.nodes.forEach((n, i) => {
      const ny = g.top + i * (NODE_H + NODE_GAP);
      const cy = ny + NODE_H / 2;
      links.push(
        `<path class="mm-link" d="M ${GROUP_X + GROUP_W} ${gy} C ${(GROUP_X + GROUP_W + NODE_X) / 2} ${gy}, ${(GROUP_X + GROUP_W + NODE_X) / 2} ${cy}, ${NODE_X} ${cy}" />`
      );
      nodeEls.push(`
        <g class="mm-node" data-node="${n.id}">
          <rect x="${NODE_X}" y="${ny}" width="${NODE_W}" height="${NODE_H}" rx="8" />
          <text x="${NODE_X + 14}" y="${cy + 4}">${h(truncate(n.title, 15))}</text>
        </g>`);
    });
  });

  const rootEl = `
    <g class="mm-root">
      <rect x="${ROOT_X}" y="${rootY - 28}" width="${ROOT_W}" height="56" rx="10" />
      <text x="${ROOT_X + ROOT_W / 2}" y="${rootY + 5}" text-anchor="middle">${h(truncate(p.name, 10))}</text>
    </g>`;

  $('#tabMindmap').innerHTML =
    header +
    `<div class="mindmap-wrap" id="mmWrap">
      <svg id="mmSvg" viewBox="0 0 ${totalW} ${totalH}" preserveAspectRatio="xMidYMid meet">
        <g id="mmCanvas">
          ${links.join('')}
          ${rootEl}
          ${groupEls.join('')}
          ${nodeEls.join('')}
        </g>
      </svg>
      <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 点击节点编辑</div>
    </div>`;

  $('#mmAdd').onclick = () => openNodeForm();
  $('#mmList').onclick = () => switchView('timeline');

  $$('.mm-node', $('#tabMindmap')).forEach((el) => {
    el.onclick = () => openNodeForm(state.project.timeline.find((n) => n.id === el.dataset.node));
  });

  // 缩放与平移：这里用闭包保存当前变换状态，重绘后回到默认视图
  const svg = $('#mmSvg');
  const canvas = $('#mmCanvas');
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const apply = () => canvas.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`);

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (totalW / rect.width);
      const my = (e.clientY - rect.top) * (totalH / rect.height);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const next = Math.min(2.5, Math.max(0.4, scale * factor));
      tx = mx - (mx - tx) * (next / scale);
      ty = my - (my - ty) * (next / scale);
      scale = next;
      apply();
    },
    { passive: false }
  );

  svg.style.cursor = 'grab';
  svg.addEventListener('mousedown', (e) => {
    if (e.target.closest('.mm-node')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    svg.style.cursor = 'grabbing';
  });

  if (mmDragMove) window.removeEventListener('mousemove', mmDragMove);
  mmDragMove = (e) => {
    if (!dragging) return;
    const rect = svg.getBoundingClientRect();
    tx += (e.clientX - lastX) * (totalW / rect.width);
    ty += (e.clientY - lastY) * (totalH / rect.height);
    lastX = e.clientX;
    lastY = e.clientY;
    apply();
  };
  window.addEventListener('mousemove', mmDragMove);
  window.addEventListener('mouseup', () => {
    dragging = false;
    svg.style.cursor = 'grab';
  });

  $('#mmReset').onclick = () => {
    scale = 1;
    tx = 0;
    ty = 0;
    apply();
  };
}

/* ============================================================
 * 三、世界观条目
 * ============================================================ */

const WORLD_CATEGORIES = ['地理', '势力', '历史', '规则', '物品', '其他'];
let worldFilter = '全部';
let worldKeyword = '';

function renderWorld() {
  const p = state.project;
  const entries = p.world || [];

  $('#tabWorld').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">世界观</h1>
        <p class="page-sub">分类管理地理、势力、历史、规则与物品，共 ${entries.length} 条</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="worldAdd">新增条目</button>
      </div>
    </div>

    <div class="world-toolbar">
      <div class="world-filter" id="worldFilter">
        ${['全部', ...WORLD_CATEGORIES]
          .map(
            (c) =>
              `<button class="chip ${worldFilter === c ? 'active' : ''}" data-cat="${c}">${c}</button>`
          )
          .join('')}
      </div>
      <input class="input world-search" id="worldSearch" placeholder="搜索名称 / 描述 / 标签" value="${h(worldKeyword)}" />
    </div>

    <div class="world-grid" id="worldGrid"></div>`;

  renderWorldGrid();

  $('#worldAdd').onclick = () => openWorldForm();
  $$('#worldFilter .chip').forEach((btn) => {
    btn.onclick = () => {
      worldFilter = btn.dataset.cat;
      $$('#worldFilter .chip').forEach((b) => b.classList.toggle('active', b.dataset.cat === worldFilter));
      renderWorldGrid();
    };
  });
  $('#worldSearch').addEventListener('input', (e) => {
    worldKeyword = e.target.value.trim();
    renderWorldGrid();
  });
}

function renderWorldGrid() {
  const grid = $('#worldGrid');
  if (!grid) return;
  const entries = (state.project.world || []).filter((e) => {
    const catOk = worldFilter === '全部' || e.category === worldFilter;
    const kw = worldKeyword.toLowerCase();
    const text = `${e.name || ''}${e.description || ''}${(e.tags || []).join('')}`.toLowerCase();
    return catOk && (!kw || text.includes(kw));
  });

  if (!entries.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${
      (state.project.world || []).length ? '没有符合条件的条目' : '还没有世界观条目，点击「新增条目」开始搭建世界'
    }</div>`;
    return;
  }

  grid.innerHTML = entries
    .map(
      (e) => `
    <div class="world-card">
      <div class="world-card-head">
        <span class="world-cat">${h(e.category || '其他')}</span>
        <div class="world-card-actions">
          <button class="btn btn-sm btn-ghost" data-world-edit="${e.id}">编辑</button>
          <button class="btn btn-sm btn-ghost" data-world-del="${e.id}">删除</button>
        </div>
      </div>
      <h3>${h(e.name)}</h3>
      <p>${h(truncate(e.description || '暂无描述', 90))}</p>
      ${
        (e.tags || []).length
          ? `<div class="world-tags">${e.tags.map((t) => `<span class="tag">${h(t)}</span>`).join('')}</div>`
          : ''
      }
    </div>`
    )
    .join('');

  $$('[data-world-edit]', grid).forEach((b) => {
    b.onclick = () => openWorldForm(state.project.world.find((w) => w.id === b.dataset.worldEdit));
  });
  $$('[data-world-del]', grid).forEach((b) => {
    b.onclick = async () => {
      const entry = state.project.world.find((w) => w.id === b.dataset.worldDel);
      if (!entry) return;
      if (!(await confirmDialog(`确定删除「${entry.name}」？`, '删除'))) return;
      try {
        await api(`/api/projects/${state.project.id}/world/${entry.id}`, 'DELETE');
        state.project.world = state.project.world.filter((w) => w.id !== entry.id);
        renderWorld();
        toast('已删除', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function openWorldForm(entry) {
  const editing = Boolean(entry);
  const e = entry || {};
  const { root, close } = openModal({
    title: editing ? '编辑世界观条目' : '新增世界观条目',
    body: `
      <div class="form-row">
        <div class="field" style="flex:2"><label>名称 *</label><input class="input" id="wName" value="${h(e.name || '')}" placeholder="例如：九霄剑宗" /></div>
        <div class="field"><label>分类</label>
          <select class="select" id="wCat">
            ${WORLD_CATEGORIES.map((c) => `<option ${e.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label>标签（用逗号分隔）</label><input class="input" id="wTags" value="${h((e.tags || []).join('，'))}" placeholder="例如：宗门，剑修，正道" /></div>
      <div class="field"><label>描述</label><textarea class="textarea" id="wDesc" style="min-height:140px" placeholder="位置、历史、规则、与主线的关系……">${h(e.description || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="wSave">保存</button>`
  });

  $('#wSave', root).onclick = async () => {
    const name = $('#wName', root).value.trim();
    if (!name) return toast('请填写名称', 'error');
    const body = {
      name,
      category: $('#wCat', root).value,
      tags: $('#wTags', root)
        .value.split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean),
      description: $('#wDesc', root).value
    };
    try {
      if (editing) {
        const updated = await api(`/api/projects/${state.project.id}/world/${entry.id}`, 'PUT', body);
        Object.assign(entry, updated);
      } else {
        const created = await api(`/api/projects/${state.project.id}/world`, 'POST', body);
        if (!Array.isArray(state.project.world)) state.project.world = [];
        state.project.world.push(created);
      }
      close();
      renderWorld();
      toast('已保存', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

/* ============================================================
 * 四、角色详情
 * ============================================================ */

function openCharacterDetail(c) {
  if (!c) return;
  const rows = [
    ['定位', c.role],
    ['年龄', c.age],
    ['性别', c.gender],
    ['性格', c.personality],
    ['成长背景', c.background],
    ['人物弧光', c.arc],
    ['外在形象', c.appearance],
    ['隐藏秘密', c.secrets],
    ['备注', c.notes]
  ].filter(([, v]) => v);

  const quotes = (c.quotes || []).length
    ? `<div class="detail-row"><label>口头禅</label><div>${c.quotes
        .map((q) => `「${h(q)}」`)
        .join('<br/>')}</div></div>`
    : '';

  const { root, close } = openModal({
    title: `角色详情 · ${c.name}`,
    body: `
      <div class="char-detail">
        ${rows
          .map(
            ([k, v]) => `<div class="detail-row"><label>${k}</label><div>${h(v)}</div></div>`
          )
          .join('')}
        ${quotes}
        ${rows.length || quotes ? '' : '<p class="hint">这个角色还没有填写详细信息</p>'}
      </div>`,
    footer: `<button class="btn" data-close>关闭</button><button class="btn btn-primary" id="detailEdit">编辑</button>`
  });

  $('#detailEdit', root).onclick = () => {
    close();
    openCharacterForm(c);
  };
}

/* ============================================================
 * 五、多本大纲管理
 * 支持剧情总纲、剧情大纲、细纲、人物大纲、小传、设定大纲等
 * 每本大纲独立存储节点，可分别进入、编辑、保存、退出
 * ============================================================ */

const OUTLINE_TYPE_LABELS = {
  master: '剧情总纲',
  plot: '剧情大纲',
  detail: '细纲',
  character: '人物大纲',
  bio: '小传节点',
  setting: '设定大纲',
  custom: '自定义'
};
const OUTLINE_TYPE_ORDER = ['master', 'plot', 'detail', 'character', 'bio', 'setting', 'custom'];

const NODE_STATUS_LABELS = {
  planned: '计划中',
  writing: '进行中',
  done: '已完成'
};

// 当前打开的大纲与展示模式（列表 / 导图）
const outlineState = { outlineId: null, mode: 'list' };
let outlineGraphDrag = null;

function outlineTypeLabel(type) {
  return OUTLINE_TYPE_LABELS[type] || '自定义';
}

function sortedOutlineNodes(outline) {
  return [...(outline.nodes || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
}

function renderOutline() {
  const list = projectOutlines();
  const current = list.find((o) => o.id === outlineState.outlineId);
  if (current) renderOutlineEditor(current);
  else {
    outlineState.outlineId = null;
    renderOutlineList();
  }
  updateAiVisibility();
}

/* ---------------- 大纲列表 ---------------- */

function renderOutlineList() {
  const list = projectOutlines();
  const cards = list.length
    ? list
        .map(
          (ol) => `
      <div class="outline-card" data-open="${ol.id}">
        <div class="outline-card-head">
          <span class="outline-type">${h(outlineTypeLabel(ol.type))}</span>
          <span class="outline-count">${(ol.nodes || []).length} 个节点</span>
        </div>
        <h3>${h(ol.title)}</h3>
        <p>${h(truncate(ol.description || '暂无说明', 70))}</p>
        <div class="outline-card-foot">
          <span>${formatDate(ol.updatedAt)}</span>
          <div class="outline-card-actions">
            <button class="btn btn-sm" data-settings="${ol.id}">设置</button>
            <button class="btn btn-sm btn-ghost" data-remove="${ol.id}">删除</button>
            <button class="btn btn-sm btn-primary" data-enter="${ol.id}">打开</button>
          </div>
        </div>
      </div>`
        )
        .join('')
    : `<div class="empty" style="grid-column:1/-1">
        还没有大纲<br/><span style="font-size:12px">新建一本「剧情大纲」或「人物大纲」开始规划</span>
      </div>`;

  $('#tabOutline').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">大纲</h1>
        <p class="page-sub">剧情总纲、剧情大纲、细纲、人物大纲、小传、设定大纲可分别建立、独立编辑</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="olAdd">新建大纲</button>
      </div>
    </div>
    <div class="outline-grid">${cards}</div>`;

  $('#olAdd').onclick = () => openOutlineForm();

  const enter = (id) => {
    outlineState.outlineId = id;
    outlineState.mode = 'list';
    renderOutline();
  };

  $$('[data-open]', $('#tabOutline')).forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest('button')) return;
      enter(el.dataset.open);
    };
  });
  $$('[data-enter]', $('#tabOutline')).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      enter(b.dataset.enter);
    };
  });
  $$('[data-settings]', $('#tabOutline')).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      openOutlineForm(projectOutlines().find((o) => o.id === b.dataset.settings));
    };
  });
  $$('[data-remove]', $('#tabOutline')).forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const ol = projectOutlines().find((o) => o.id === b.dataset.remove);
      if (!ol) return;
      if (projectOutlines().length <= 1) return toast('至少需要保留一本大纲', 'error');
      if (!(await confirmDialog(`删除《${ol.title}》后其下 ${(ol.nodes || []).length} 个节点一并移除，确定？`, '删除'))) return;
      try {
        await api(`/api/projects/${state.project.id}/outlines/${ol.id}`, 'DELETE');
        state.project.outlines = projectOutlines().filter((o) => o.id !== ol.id);
        if (outlineState.outlineId === ol.id) outlineState.outlineId = null;
        renderOutline();
        toast('已删除大纲', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

/* ---------------- 大纲编辑页 ---------------- */

function renderOutlineEditor(outline) {
  const nodes = sortedOutlineNodes(outline);
  $('#tabOutline').innerHTML = `
    <div class="outline-editor-head">
      <button class="btn btn-sm" id="olBack">← 退出大纲</button>
      <div class="outline-editor-title">
        <h1>${h(outline.title)}</h1>
        <span class="outline-type">${h(outlineTypeLabel(outline.type))}</span>
      </div>
      <div class="page-actions">
        <button class="btn btn-sm ${outlineState.mode === 'list' ? 'btn-primary' : ''}" id="olListMode">列表</button>
        <button class="btn btn-sm ${outlineState.mode === 'graph' ? 'btn-primary' : ''}" id="olGraphMode">导图</button>
        <button class="btn btn-sm" id="olSettings">大纲设置</button>
        <button class="btn btn-sm btn-ai" id="olContinue">AI 续写</button>
        <button class="btn btn-sm btn-ai" id="olPolish">AI 优化节奏</button>
        <button class="btn btn-sm btn-primary" id="olAddNode">新增节点</button>
      </div>
    </div>
    <p class="page-sub" style="margin:-4px 0 14px">${h(outline.description || '暂无说明')} · 共 ${nodes.length} 个节点</p>
    <div id="outlineBody"></div>`;

  $('#olBack').onclick = () => {
    outlineState.outlineId = null;
    renderOutline();
  };
  $('#olSettings').onclick = () => openOutlineForm(outline);
  $('#olAddNode').onclick = () => openNodeForm(outline);
  $('#olContinue').onclick = () => aiContinueOutline(outline);
  $('#olPolish').onclick = () => aiPolishOutline(outline);
  $('#olListMode').onclick = () => {
    outlineState.mode = 'list';
    renderOutlineEditor(outline);
  };
  $('#olGraphMode').onclick = () => {
    outlineState.mode = 'graph';
    renderOutlineEditor(outline);
  };

  renderOutlineBody(outline);
}

function renderOutlineBody(outline) {
  if (outlineState.mode === 'graph') renderOutlineGraph(outline);
  else renderOutlineNodeList(outline);
}

/* ---------------- 列表模式 ---------------- */

function renderOutlineNodeList(outline) {
  const nodes = sortedOutlineNodes(outline);
  const p = state.project;
  const nameOf = (id) => (p.characters.find((c) => c.id === id) || {}).name || '';

  const body = nodes.length
    ? nodes
        .map(
          (n) => `
      <div class="tl-node">
        <div class="tl-card">
          <div class="tl-head">
            <span class="tl-chapter">${outline.type === 'character' || outline.type === 'bio' ? '序号' : '第'} ${n.chapter || '?'} ${outline.type === 'character' || outline.type === 'bio' ? '' : '章'}</span>
            <span class="tl-title">${h(n.title)}</span>
            <span class="tag">${h(NODE_STATUS_LABELS[n.status] || '计划中')}</span>
            ${(n.characters || []).map((cid) => `<span class="tag">${h(nameOf(cid))}</span>`).join('')}
          </div>
          ${n.summary ? `<div class="tl-summary">${h(n.summary)}</div>` : ''}
          ${n.detail ? `<div class="tl-detail">${h(truncate(n.detail, 800))}</div>` : ''}
          ${n.location || n.time ? `<div class="hint" style="margin-top:6px">${n.location ? '地点：' + h(n.location) : ''}${n.location && n.time ? ' · ' : ''}${n.time ? '时间：' + h(n.time) : ''}</div>` : ''}
          ${n.foreshadowing ? `<div class="tl-foreshadow">伏笔：${h(n.foreshadowing)}</div>` : ''}
          <div class="tl-actions">
            <button class="btn btn-sm btn-ai" data-node-expand="${n.id}">AI 扩写</button>
            <button class="btn btn-sm btn-ai" data-node-trope="${n.id}">AI 桥段</button>
            <button class="btn btn-sm btn-ai" data-node-foreshadow="${n.id}">AI 伏笔</button>
            <button class="btn btn-sm" data-node-edit="${n.id}">编辑</button>
            <button class="btn btn-sm btn-ghost" data-node-del="${n.id}">删除</button>
          </div>
        </div>
      </div>`
        )
        .join('')
    : `<div class="empty">
        这本大纲还没有节点<br/>
        <span style="font-size:12px">点击右上角「新增节点」，或用「AI 续写」自动生成</span>
      </div>`;

  $('#outlineBody').innerHTML = `<div class="timeline">${body}</div>`;

  const findNode = (id) => (outline.nodes || []).find((n) => n.id === id);

  $$('[data-node-edit]', $('#outlineBody')).forEach((b) => {
    b.onclick = () => openNodeForm(outline, findNode(b.dataset.nodeEdit));
  });
  $$('[data-node-del]', $('#outlineBody')).forEach((b) => {
    b.onclick = () => removeOutlineNode(outline, findNode(b.dataset.nodeDel));
  });
  $$('[data-node-expand]', $('#outlineBody')).forEach((b) => {
    b.onclick = () => aiExpandNode(findNode(b.dataset.nodeExpand));
  });
  $$('[data-node-trope]', $('#outlineBody')).forEach((b) => {
    b.onclick = () => aiGenerateTrope(findNode(b.dataset.nodeTrope), outline);
  });
  $$('[data-node-foreshadow]', $('#outlineBody')).forEach((b) => {
    b.onclick = () => aiForeshadow(findNode(b.dataset.nodeForeshadow));
  });
}

async function removeOutlineNode(outline, node) {
  if (!node) return;
  if (!(await confirmDialog(`确定删除节点「${node.title}」？`, '删除'))) return;
  try {
    await api(`/api/projects/${state.project.id}/outlines/${outline.id}/nodes/${node.id}`, 'DELETE');
    outline.nodes = (outline.nodes || []).filter((n) => n.id !== node.id);
    renderOutlineEditor(outline);
    toast('已删除节点', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------------- 导图模式 ---------------- */

function renderOutlineGraph(outline) {
  const nodes = sortedOutlineNodes(outline);
  if (!nodes.length) {
    $('#outlineBody').innerHTML = `<div class="empty">
      这本大纲还没有节点<br/>
      <span style="font-size:12px">点击右上角「新增节点」，或用「AI 续写」自动生成</span>
    </div>`;
    return;
  }

  // 按章节 / 序号分组，章节纵向排列，节点挂在右侧
  const groups = [];
  const groupMap = new Map();
  nodes.forEach((n) => {
    const key = Number(n.chapter) || 0;
    if (!groupMap.has(key)) {
      const group = { chapter: key, nodes: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    groupMap.get(key).nodes.push(n);
  });

  const NODE_H = 40;
  const NODE_GAP = 12;
  const GROUP_GAP = 26;
  const NODE_W = 230;
  const GROUP_W = 150;
  const ROOT_W = 180;
  const ROOT_X = 40;
  const GROUP_X = 330;
  const NODE_X = 590;

  let cursorY = 40;
  groups.forEach((g) => {
    g.height = Math.max(1, g.nodes.length) * (NODE_H + NODE_GAP) - NODE_GAP;
    g.top = cursorY;
    cursorY += g.height + GROUP_GAP;
  });

  const totalH = Math.max(cursorY + 40, 420);
  const totalW = NODE_X + NODE_W + 60;
  const rootY = totalH / 2;

  const links = [];
  const groupEls = [];
  const nodeEls = [];
  const isBioLike = outline.type === 'character' || outline.type === 'bio';

  groups.forEach((g) => {
    const gy = g.top + g.height / 2;
    links.push(
      `<path class="mm-link" d="M ${ROOT_X + ROOT_W} ${rootY} C ${(ROOT_X + ROOT_W + GROUP_X) / 2} ${rootY}, ${(ROOT_X + ROOT_W + GROUP_X) / 2} ${gy}, ${GROUP_X} ${gy}" />`
    );
    groupEls.push(`
      <g class="mm-group">
        <rect x="${GROUP_X}" y="${gy - 18}" width="${GROUP_W}" height="36" rx="18" />
        <text x="${GROUP_X + GROUP_W / 2}" y="${gy + 5}" text-anchor="middle">${
      g.chapter ? (isBioLike ? '序号 ' + g.chapter : '第 ' + g.chapter + ' 章') : '未分组'
    }</text>
      </g>`);

    g.nodes.forEach((n, i) => {
      const ny = g.top + i * (NODE_H + NODE_GAP);
      const cy = ny + NODE_H / 2;
      links.push(
        `<path class="mm-link" d="M ${GROUP_X + GROUP_W} ${gy} C ${(GROUP_X + GROUP_W + NODE_X) / 2} ${gy}, ${(GROUP_X + GROUP_W + NODE_X) / 2} ${cy}, ${NODE_X} ${cy}" />`
      );
      nodeEls.push(`
        <g class="mm-node" data-node="${n.id}">
          <rect x="${NODE_X}" y="${ny}" width="${NODE_W}" height="${NODE_H}" rx="8" />
          <text x="${NODE_X + 14}" y="${cy + 4}">${h(truncate(n.title, 15))}</text>
        </g>`);
    });
  });

  const rootEl = `
    <g class="mm-root">
      <rect x="${ROOT_X}" y="${rootY - 28}" width="${ROOT_W}" height="56" rx="10" />
      <text x="${ROOT_X + ROOT_W / 2}" y="${rootY + 5}" text-anchor="middle">${h(truncate(outline.title, 10))}</text>
    </g>`;

  $('#outlineBody').innerHTML = `
    <div class="mindmap-wrap" id="mmWrap">
      <svg id="mmSvg" viewBox="0 0 ${totalW} ${totalH}" preserveAspectRatio="xMidYMid meet">
        <g id="mmCanvas">
          ${links.join('')}
          ${rootEl}
          ${groupEls.join('')}
          ${nodeEls.join('')}
        </g>
      </svg>
      <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 点击节点编辑</div>
    </div>`;

  $$('.mm-node', $('#outlineBody')).forEach((el) => {
    el.onclick = () => openNodeForm(outline, (outline.nodes || []).find((n) => n.id === el.dataset.node));
  });

  const svg = $('#mmSvg');
  const canvas = $('#mmCanvas');
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const apply = () => canvas.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`);

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (totalW / rect.width);
      const my = (e.clientY - rect.top) * (totalH / rect.height);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const next = Math.min(2.5, Math.max(0.4, scale * factor));
      tx = mx - (mx - tx) * (next / scale);
      ty = my - (my - ty) * (next / scale);
      scale = next;
      apply();
    },
    { passive: false }
  );

  svg.style.cursor = 'grab';
  svg.addEventListener('mousedown', (e) => {
    if (e.target.closest('.mm-node')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    svg.style.cursor = 'grabbing';
  });

  if (outlineGraphDrag) window.removeEventListener('mousemove', outlineGraphDrag);
  outlineGraphDrag = (e) => {
    if (!dragging) return;
    const rect = svg.getBoundingClientRect();
    tx += (e.clientX - lastX) * (totalW / rect.width);
    ty += (e.clientY - lastY) * (totalH / rect.height);
    lastX = e.clientX;
    lastY = e.clientY;
    apply();
  };
  window.addEventListener('mousemove', outlineGraphDrag);
  window.addEventListener('mouseup', () => {
    dragging = false;
    svg.style.cursor = 'grab';
  });
}

/* ---------------- 大纲设置 ---------------- */

function openOutlineForm(outline) {
  const editing = Boolean(outline);
  const o = outline || {};
  const { root, close } = openModal({
    title: editing ? '大纲设置' : '新建大纲',
    body: `
      <div class="field"><label>大纲名称 *</label><input class="input" id="olTitle" value="${h(o.title || '')}" placeholder="例如：人物大纲 / 第一卷细纲" /></div>
      <div class="field"><label>大纲类型</label>
        <select class="select" id="olType">
          ${OUTLINE_TYPE_ORDER.map(
            (t) => `<option value="${t}" ${(o.type || 'custom') === t ? 'selected' : ''}>${OUTLINE_TYPE_LABELS[t]}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field"><label>说明</label><textarea class="textarea" id="olDesc" style="min-height:80px">${h(o.description || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="olSave">保存</button>`
  });

  $('#olSave', root).onclick = async () => {
    const title = $('#olTitle', root).value.trim();
    if (!title) return toast('请填写大纲名称', 'error');
    const body = {
      title,
      type: $('#olType', root).value,
      description: $('#olDesc', root).value
    };
    try {
      if (editing) {
        const updated = await api(`/api/projects/${state.project.id}/outlines/${outline.id}`, 'PUT', body);
        Object.assign(outline, updated);
        close();
        renderOutline();
      } else {
        const created = await api(`/api/projects/${state.project.id}/outlines`, 'POST', body);
        state.project.outlines.push(created);
        close();
        outlineState.outlineId = created.id;
        outlineState.mode = 'list';
        renderOutline();
      }
      toast('已保存', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}
