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
  reading: false,
  // 折叠的分卷 ID，避免每次切换章节都重置
  collapsed: new Set()
};

/** 分卷按 order 排序 */
function volumeList() {
  return [...(state.project.volumes || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
}

function findVolume(id) {
  return volumeList().find((v) => v.id === id) || null;
}

/** 章节排序：先按所属分卷顺序，未分卷排最后，卷内按章节号 */
function sortedChapters() {
  const volumes = volumeList();
  const order = new Map(volumes.map((v, i) => [v.id, i]));
  return [...(state.project.chapters || [])].sort((a, b) => {
    const oa = order.has(a.volumeId) ? order.get(a.volumeId) : 9999;
    const ob = order.has(b.volumeId) ? order.get(b.volumeId) : 9999;
    if (oa !== ob) return oa - ob;
    return (a.chapter || 0) - (b.chapter || 0);
  });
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
          <p class="page-sub">先建分卷，再在卷内创建章节，编辑时自动保存</p>
        </div>
        <div class="page-actions">
          <button class="btn" id="volAddEmpty">新建分卷</button>
          <button class="btn btn-primary" id="chAddEmpty">新建第一章</button>
        </div>
      </div>
      <div class="empty">
        还没有章节，点击「新建第一章」开始写作<br/>
        <span style="font-size:12px">长篇建议先建立分卷；在大纲页规划剧情节点后，写作时会自动显示本章大纲与出场角色</span>
      </div>`;
    $('#chAddEmpty').onclick = () => addChapter(null);
    $('#volAddEmpty').onclick = () => openVolumeForm();
    return;
  }

  const idx = chapters.findIndex((c) => c.id === ch.id);
  const totalWords = chapters.reduce((s, c) => s + (c.wordCount || 0), 0);
  const volumes = volumeList();
  const volumeOptions = [
    `<option value="" ${!ch.volumeId ? 'selected' : ''}>未分卷</option>`,
    ...volumes.map(
      (v) => `<option value="${v.id}" ${ch.volumeId === v.id ? 'selected' : ''}>${h(v.title)}</option>`
    )
  ].join('');

  $('#tabWriting').innerHTML = `
    <div class="writing-layout">
      <aside class="chapter-pane">
        <div class="pane-head">
          <span>分卷 / 章节</span>
          <em>${volumes.length} 卷 · ${chapters.length} 章</em>
        </div>
        <div class="pane-actions">
          <button class="btn btn-sm btn-primary" id="volAdd" title="创建一个新分卷">+ 新建分卷</button>
          <button class="btn btn-sm" id="chAdd" title="在当前分卷下新建章节">+ 新建章节</button>
        </div>
        <div class="chapter-list" id="chapterList">${renderChapterListHtml(chapters, ch)}</div>
        <div class="pane-foot">总字数 ${totalWords} · ${volumes.length} 卷</div>
      </aside>

      <section class="editor-pane">
        <div class="editor-toolbar">
          <input class="input editor-title" id="chTitle" value="${h(ch.title)}" />
          <select class="select editor-volume" id="chVolume" title="所属分卷">${volumeOptions}</select>
          <select class="select editor-status" id="chStatus">
            <option value="draft" ${ch.status === 'draft' ? 'selected' : ''}>草稿</option>
            <option value="revising" ${ch.status === 'revising' ? 'selected' : ''}>修改中</option>
            <option value="done" ${ch.status === 'done' ? 'selected' : ''}>已完成</option>
          </select>
          <button class="btn btn-sm btn-ai" id="chAiContinue">AI 续写</button>
          <button class="btn btn-sm btn-ai" id="chAiExpand">AI 扩写</button>
          <button class="btn btn-sm btn-ai" id="chAiPolish">AI 润色</button>
          <button class="btn btn-sm btn-ai" id="chTypoScan">错字检查</button>
          <span class="editor-meta" id="chWordCount">${ch.wordCount || 0} 字</span>
          <span class="editor-meta save-state" id="chSaveState">已保存</span>
          <button class="btn btn-sm" id="chReading">阅读</button>
          <button class="btn btn-sm btn-ghost" id="chDelete">删除</button>
        </div>
        <div class="editor-stack">
          <div class="editor-mirror" id="chMirror" aria-hidden="true"></div>
          <textarea class="editor-area" id="chContent" spellcheck="false"
            placeholder="从这里开始写正文……&#10;&#10;建议：一段一节，空行分段。">${h(ch.content || '')}</textarea>
        </div>
        <div class="editor-pager">
          <button class="btn btn-sm" id="chPrev" ${idx <= 0 ? 'disabled' : ''}>← 上一章</button>
          <span class="pager-info">第 ${ch.chapter} 章 / 共 ${chapters.length} 章${findVolume(ch.volumeId) ? ` · ${h(findVolume(ch.volumeId).title)}` : ''}</span>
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
          <div class="panel-title">错字标记 <span class="typo-count" id="typoCount"></span></div>
          <div id="typoPanel"></div>
        </div>
        <div class="panel">
          <div class="panel-title">写作提示</div>
          <p class="hint" style="margin:0">编辑后 1 秒自动保存，Ctrl+S 可立即保存。AI 续写会追加到正文末尾，扩写与润色会替换选中内容或整章。</p>
        </div>
      </aside>
    </div>`;

  bindChapterList();
  bindEditorEvents(ch);
  renderChapterContext(ch);
  refreshEditorMirror();
  renderTypoPanel(ch);
}

/** 左侧分卷 + 章节列表 HTML */
function renderChapterListHtml(chapters, active) {
  const volumes = volumeList();
  const groups = volumes.map((v) => ({
    id: v.id,
    title: v.title,
    items: chapters.filter((c) => c.volumeId === v.id)
  }));
  const loose = chapters.filter((c) => !volumes.some((v) => v.id === c.volumeId));
  // 没有分卷时直接显示「未分卷」，保证旧项目仍能正常写作
  if (loose.length || !volumes.length) groups.push({ id: '', title: '未分卷', items: loose });

  const itemHtml = (c) => `
      <div class="chapter-item ${c.id === active.id ? 'active' : ''}" data-ch="${c.id}">
        <div class="chapter-item-main">
          <span class="chapter-no">${c.chapter || '?'}</span>
          <span class="chapter-name">${h(c.title || '未命名章节')}</span>
        </div>
        <span class="chapter-words">${c.wordCount || 0} 字</span>
      </div>`;

  return groups
    .map((g) => {
      const collapsed = Boolean(g.id) && writingState.collapsed.has(g.id);
      const actions = g.id
        ? `<span class="volume-actions">
             <button class="volume-act" data-vol-add="${g.id}" title="在本卷新建章节">+</button>
             <button class="volume-act" data-vol-menu="${g.id}" title="分卷操作：新建章节 / 重命名 / 删除">⋯</button>
           </span>`
        : `<span class="volume-actions">
             <button class="volume-act" data-vol-help="1" title="未分卷说明">?</button>
             <button class="volume-act" data-vol-add="" title="新建章节">+</button>
           </span>`;
      const emptyHtml = `<div class="volume-empty">
          <span>${g.id ? '本卷还没有章节' : '还没有章节'}</span>
          <button class="btn btn-sm" data-vol-add="${g.id}" title="新建一章">新建第一章</button>
        </div>`;
      return `
      <div class="volume-block ${g.id ? '' : 'volume-loose'}" data-vol="${g.id}">
        <div class="volume-head" ${g.id ? '' : 'title="未分卷不是真实分卷：把章节归入其他分卷或删除章节后，这个分组会自动消失"'}>
          <button class="volume-toggle" data-vol-toggle="${g.id}" ${g.id ? '' : 'disabled'}>
            <span class="volume-caret">${collapsed ? '▸' : '▾'}</span>
            <span class="volume-title">${h(g.title)}</span>
            <em>${g.items.length} 章</em>
          </button>
          ${actions}
        </div>
        ${
          collapsed
            ? ''
            : `<div class="volume-chapters">${g.items.map(itemHtml).join('') || emptyHtml}</div>`
        }
      </div>`;
    })
    .join('');
}

/** 只重绘章节列表，保留编辑区状态与光标 */
function refreshChapterList() {
  const list = $('#chapterList');
  const ch = currentChapter();
  if (!list || !ch) return;
  list.innerHTML = renderChapterListHtml(sortedChapters(), ch);
  bindChapterList();
}

function bindChapterList() {
  const list = $('#chapterList');
  if (!list) return;
  $$('.chapter-item', list).forEach((el) => {
    el.onclick = () => selectChapter(el.dataset.ch);
  });
  $$('[data-vol-toggle]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const id = b.dataset.volToggle;
      if (!id) return;
      if (writingState.collapsed.has(id)) writingState.collapsed.delete(id);
      else writingState.collapsed.add(id);
      refreshChapterList();
    };
  });
  $$('[data-vol-add]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      addChapter(b.dataset.volAdd || null);
    };
  });
  $$('[data-vol-help]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      toast('未分卷不是真实分卷：把章节归入其他分卷，或删除章节后，这个分组会自动消失');
    };
  });
  $$('[data-vol-edit]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      openVolumeForm(findVolume(b.dataset.volEdit));
    };
  });
  $$('[data-vol-menu]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      openVolumeMenu(b.dataset.volMenu);
    };
  });
  $$('[data-vol-del]', list).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      deleteVolume(b.dataset.volDel);
    };
  });
}

/** 新建 / 重命名分卷 */
function openVolumeForm(volume) {
  const editing = Boolean(volume);
  const v = volume || {};
  const { root, close } = openModal({
    title: editing ? '编辑分卷' : '新建分卷',
    body: `<div class="field"><label>分卷名称 *</label><input class="input" id="vTitle" value="${h(v.title || '')}" placeholder="例如：第一卷 风起青萍" /></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="vSave">保存</button>`
  });
  $('#vTitle', root).focus();
  $('#vSave', root).onclick = async () => {
    const title = $('#vTitle', root).value.trim();
    if (!title) return toast('请填写分卷名称', 'error');
    try {
      await writingSave(true);
      let focusId = '';
      if (editing) {
        const saved = await api(`/api/projects/${state.project.id}/volumes/${v.id}`, 'PUT', { title });
        Object.assign(v, saved);
        focusId = v.id;
      } else {
        const created = await api(`/api/projects/${state.project.id}/volumes`, 'POST', { title });
        state.project.volumes.push(created);
        // 新分卷追加在列表底部，先展开并滚动过去，避免看起来「没创建成功」
        writingState.collapsed.delete(created.id);
        focusId = created.id;
      }
      close();
      toast(editing ? '分卷已更新' : '分卷已创建，可在卷内新建章节', 'success');
      renderWriting();
      focusVolumeBlock(focusId);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** 新建/改名后把对应分卷滚到可见位置并短暂高亮，避免新分卷落在列表底部看不见 */
function focusVolumeBlock(id) {
  if (!id) return;
  requestAnimationFrame(() => {
    const block = document.querySelector(`.volume-block[data-vol="${id}"]`);
    if (!block) return;
    block.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    block.classList.add('volume-new');
    setTimeout(() => block.classList.remove('volume-new'), 1800);
  });
}

/** 分卷操作菜单：把新建章节 / 重命名 / 删除收进一个入口，避免挤占分卷标题 */
function openVolumeMenu(id) {
  const vol = findVolume(id);
  if (!vol) return;
  const { root, close } = openModal({
    title: `分卷操作 · ${vol.title}`,
    body: `<div class="volume-menu">
        <button class="btn" data-vol-menu-add>在本卷新建章节</button>
        <button class="btn" data-vol-menu-rename>重命名分卷</button>
        <button class="btn btn-ghost volume-menu-danger" data-vol-menu-del>删除分卷</button>
      </div>`,
    footer: '<button class="btn" data-close>取消</button>'
  });
  $('[data-vol-menu-add]', root).onclick = () => {
    close();
    addChapter(id);
  };
  $('[data-vol-menu-rename]', root).onclick = () => {
    close();
    openVolumeForm(vol);
  };
  $('[data-vol-menu-del]', root).onclick = () => {
    close();
    deleteVolume(id);
  };
}

/** 删除分卷：卷内章节回到未分卷，正文不丢 */
async function deleteVolume(id) {
  const vol = findVolume(id);
  if (!vol) return;
  const count = (state.project.chapters || []).filter((c) => c.volumeId === id).length;
  const tip = count
    ? `删除分卷「${vol.title}」后，卷内 ${count} 章会回到「未分卷」，正文不会丢失。确定删除？`
    : `确定删除空分卷「${vol.title}」？`;
  if (!(await confirmDialog(tip, '删除'))) return;
  try {
    await writingSave(true);
    await api(`/api/projects/${state.project.id}/volumes/${id}`, 'DELETE');
    state.project.volumes = (state.project.volumes || []).filter((v) => v.id !== id);
    (state.project.chapters || []).forEach((c) => {
      if (c.volumeId === id) c.volumeId = null;
    });
    writingState.collapsed.delete(id);
    renderWriting();
    toast('已删除分卷', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

function bindEditorEvents(ch) {
  const titleEl = $('#chTitle');
  const contentEl = $('#chContent');
  let mirrorTimer = null;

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
  // 正文变化后重建高亮镜像与错字清单；150ms 防抖，避免每个键都重排 DOM
  contentEl.addEventListener('input', () => {
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(() => {
      refreshEditorMirror();
      renderTypoPanel(ch);
    }, 150);
  });
  contentEl.addEventListener('scroll', syncMirrorScroll);
  $('#chTypoScan').onclick = () => scanChapterTypos(ch);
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

  bindChapterList();
  $('#chAdd').onclick = () => addChapter(currentChapter() ? currentChapter().volumeId || null : null);
  $('#volAdd').onclick = () => openVolumeForm();
  $('#chReading').onclick = async () => {
    await writingSave(true);
    writingState.reading = true;
    showReading();
  };
  $('#chDelete').onclick = deleteChapter;
  $('#chPrev').onclick = () => moveChapter(-1);
  $('#chNext').onclick = () => moveChapter(1);

  // 章节归属分卷：先落盘正文，再单独更新 volumeId
  $('#chVolume').onchange = async (e) => {
    const volumeId = e.target.value || null;
    await writingSave(true);
    try {
      const updated = await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'PUT', { volumeId });
      Object.assign(ch, updated);
      refreshChapterList();
      toast('已调整所属分卷', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  $('#chAiContinue').onclick = () => aiChapterContinue(ch);
  $('#chAiExpand').onclick = () => aiChapterExpand(ch);
  $('#chAiPolish').onclick = () => aiChapterPolish(ch);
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
      : '<p class="hint" style="margin:0">本章还没有大纲节点，可到「大纲」页添加</p>';
    $$('[data-node]', outlineEl).forEach((el) => {
      // 节点可能属于任意一本大纲，用 locateOutlineNode 定位，避免写死剧情大纲
      const loc = locateOutlineNode(el.dataset.node);
      el.onclick = () => {
        if (!loc) return;
        openNodeForm(loc.outline, loc.node);
      };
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
            return `<span class="context-char" data-char-detail="${c.id}" title="查看角色详情与小传">${h(c.name)}<em>${tags.join('·')}</em></span>`;
          })
          .join('')
      : '<p class="hint" style="margin:0">本章暂未关联角色</p>';

    // 写作时想确认人设，直接点角色看详情与小传，不用切到角色页
    $$('[data-char-detail]', charsEl).forEach((el) => {
      el.onclick = () => {
        const c = (p.characters || []).find((x) => x.id === el.dataset.charDetail);
        if (c) openCharacterDetail(c);
      };
    });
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

async function addChapter(volumeId) {
  await writingSave(true);
  const list = sortedChapters();
  const max = list.reduce((m, c) => Math.max(m, Number(c.chapter) || 0), 0);
  // 未显式指定分卷时沿用当前章节所属分卷；显式传 null 表示放进「未分卷」
  const targetVolume = volumeId === undefined ? (currentChapter() || {}).volumeId || null : volumeId;
  try {
    const ch = await api(`/api/projects/${state.project.id}/chapters`, 'POST', {
      title: `第 ${max + 1} 章`,
      volumeId: targetVolume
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

/* ---------------- 章节 AI：续写 / 扩写 / 润色 ---------------- */

/** 把 AI 结果写回编辑器并立即保存，保持字数、上下文与左侧列表同步 */
function applyEditorContent(text) {
  const el = $('#chContent');
  const ch = currentChapter();
  if (!el || !ch) return;
  el.value = text;
  writingState.dirty = true;
  setSaveState('未保存');
  updateWordCount(text);
  renderChapterContext(ch, text);
  writingSave(true);
}

/** 章节 AI 上下文：项目设定 + 本章大纲节点 + 正文尾部，避免把整本作品塞给模型 */
function chapterAiContext(ch, extra) {
  const plot = defaultPlotOutline();
  const nodes = ((plot && plot.nodes) || []).filter((n) => Number(n.chapter) === Number(ch.chapter));
  const vol = findVolume(ch.volumeId);
  return {
    ...projectContext(),
    focusChapter: {
      title: ch.title,
      chapter: ch.chapter,
      volume: vol ? vol.title : '未分卷',
      status: ch.status,
      outlineNodes: nodes.map((n) => ({ title: n.title, summary: n.summary, detail: n.detail })),
      contentTail: String(ch.content || '').slice(-1500),
      ...(extra || {})
    }
  };
}

/* ---------------- 错别字标记：定位、行内高亮与采用 ---------------- */

/**
 * 用「原文片段 + 第几次出现」定位标记，不依赖 offset。
 * 正文被手动修改后可能找不到，此时标记视为失效，而不是画到错误位置。
 */
function typoLocate(text, mark) {
  const needle = String((mark && mark.original) || '');
  if (!needle) return null;
  const times = Math.max(1, Number(mark.occurrence) || 1);
  let from = 0;
  let idx = -1;
  for (let i = 0; i < times; i += 1) {
    idx = text.indexOf(needle, from);
    if (idx < 0) return null;
    from = idx + needle.length;
  }
  return { start: idx, end: idx + needle.length };
}

/** 生成镜像层 HTML：保留换行，把命中的片段包进 <mark> */
function typoMirrorHtml(text, marks) {
  const ranges = [];
  (marks || []).forEach((m) => {
    if (m.status && m.status !== 'open') return;
    const loc = typoLocate(text, m);
    if (loc) ranges.push({ ...loc, id: m.id || '' });
  });
  ranges.sort((a, b) => a.start - b.start);
  let out = '';
  let pos = 0;
  ranges.forEach((r) => {
    if (r.start < pos) return; // 重叠标记只保留第一个，避免嵌套 mark
    out += h(text.slice(pos, r.start));
    out += `<mark class="typo-mark">${h(text.slice(r.start, r.end))}</mark>`;
    pos = r.end;
  });
  out += h(text.slice(pos));
  // 末尾补一个换行，保证最后一行高度与 textarea 一致
  return `${out}\n`;
}

/** 镜像层与 textarea 的滚动条宽度不同，需要补偿右内边距，否则换行位置会错开 */
function syncMirrorMetrics() {
  const el = $('#chContent');
  const mirror = $('#chMirror');
  if (!el || !mirror) return;
  const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth);
  mirror.style.paddingRight = `${40 + scrollbar}px`;
}

function syncMirrorScroll() {
  const el = $('#chContent');
  const mirror = $('#chMirror');
  if (!el || !mirror) return;
  mirror.scrollTop = el.scrollTop;
  mirror.scrollLeft = el.scrollLeft;
}

function refreshEditorMirror() {
  const el = $('#chContent');
  const mirror = $('#chMirror');
  if (!el || !mirror) return;
  const ch = currentChapter();
  mirror.innerHTML = typoMirrorHtml(el.value, ch ? ch.typoMarks : []);
  syncMirrorMetrics();
  syncMirrorScroll();
}

function renderTypoPanel(ch) {
  const box = $('#typoPanel');
  if (!box || !ch) return;
  const el = $('#chContent');
  const text = el ? el.value : ch.content || '';
  const marks = ch.typoMarks || [];
  const open = marks.filter((m) => m.status === 'open');
  const countEl = $('#typoCount');
  if (countEl) countEl.textContent = open.length ? `${open.length} 处待处理` : '';

  if (!marks.length) {
    box.innerHTML = '<p class="hint" style="margin:0">还没有错字标记。点工具栏「错字检查」，AI 会在正文里标出可疑处。</p>';
    return;
  }

  box.innerHTML =
    `<div class="typo-panel-head">
       <span>共 ${marks.length} 条 · 待处理 ${open.length}</span>
       <button class="btn btn-sm btn-ghost" id="typoClearAll">清除全部</button>
     </div>` +
    marks
    .map((m, i) => {
      const loc = m.status === 'open' ? typoLocate(text, m) : null;
      const stale = m.status === 'open' && !loc;
      const statusText =
        m.status === 'applied' ? '已采用' : m.status === 'ignored' ? '已忽略' : stale ? '原文已修改，标记失效' : '';
      return `<div class="typo-item ${m.status} ${stale ? 'stale' : ''}" data-typo="${i}">
        <div class="typo-line">
          <span class="typo-original">${h(m.original)}</span>
          <span class="typo-arrow">→</span>
          <span class="typo-suggestion">${h(m.suggestion || '（无建议）')}</span>
        </div>
        <div class="typo-meta">${h(statusText)}${m.reason ? ` · ${h(m.reason)}` : ''}</div>
        ${
          m.status === 'open'
            ? `<div class="typo-actions">
                 <button class="btn btn-sm" data-typo-locate="${i}" ${loc ? '' : 'disabled'}>定位</button>
                 <button class="btn btn-sm btn-primary" data-typo-apply="${i}" ${loc ? '' : 'disabled'}>采用</button>
                 <button class="btn btn-sm btn-ghost" data-typo-ignore="${i}">忽略</button>
               </div>`
            : ''
        }
      </div>`;
    })
    .join('');

  $$('[data-typo-locate]', box).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      locateTypoMark(ch, Number(b.dataset.typoLocate));
    };
  });
  $$('[data-typo-apply]', box).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      applyTypoMark(ch, Number(b.dataset.typoApply));
    };
  });
  $$('[data-typo-ignore]', box).forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      ignoreTypoMark(ch, Number(b.dataset.typoIgnore));
    };
  });
  $$('.typo-item', box).forEach((row) => {
    row.onclick = () => locateTypoMark(ch, Number(row.dataset.typo));
  });
  const clearBtn = $('#typoClearAll', box);
  if (clearBtn) clearBtn.onclick = () => clearTypoMarks(ch);
}

function locateTypoMark(ch, index) {
  const el = $('#chContent');
  const mark = (ch.typoMarks || [])[index];
  if (!el || !mark) return;
  const loc = typoLocate(el.value, mark);
  if (!loc) return toast('原文已修改，找不到该标记', 'error');
  el.focus();
  el.setSelectionRange(loc.start, loc.end);
  const line = el.value.slice(0, loc.start).split('\n').length;
  const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 30;
  el.scrollTop = Math.max(0, (line - 3) * lineHeight);
  syncMirrorScroll();
}

/** 保存标记（可选同时保存正文）；只回写标记与正文相关字段，避免覆盖编辑器里的新输入 */
async function saveTypoMarks(ch, marks, content) {
  const body = { typoMarks: marks };
  if (content !== undefined) body.content = content;
  const updated = await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'PUT', body);
  ch.typoMarks = updated.typoMarks || [];
  if (content !== undefined) {
    ch.content = updated.content;
    ch.wordCount = updated.wordCount;
  }
}

async function applyTypoMark(ch, index) {
  const el = $('#chContent');
  const mark = (ch.typoMarks || [])[index];
  if (!el || !mark || mark.status !== 'open') return;
  const loc = typoLocate(el.value, mark);
  if (!loc) return toast('原文已修改，找不到该标记', 'error');

  // 采用会直接改正文：先取消待触发的自动保存，避免旧内容把修改覆盖回去
  clearTimeout(writingState.timer);
  el.setRangeText(mark.suggestion || mark.original, loc.start, loc.end, 'end');
  mark.status = 'applied';
  try {
    await saveTypoMarks(ch, ch.typoMarks, el.value);
    writingState.dirty = false;
    setSaveState('已保存');
    updateWordCount(el.value);
    renderChapterContext(ch, el.value);
    refreshEditorMirror();
    renderTypoPanel(ch);
    toast('已采用修改并保存', 'success');
  } catch (e) {
    mark.status = 'open';
    // 正文已经改了，保存失败不能让修改丢掉：重新挂上 1 秒自动保存
    writingState.dirty = true;
    setSaveState('未保存');
    clearTimeout(writingState.timer);
    writingState.timer = setTimeout(() => writingSave(true), 1000);
    toast(e.message, 'error');
  }
}

async function ignoreTypoMark(ch, index) {
  const mark = (ch.typoMarks || [])[index];
  if (!mark || mark.status !== 'open') return;
  mark.status = 'ignored';
  try {
    await saveTypoMarks(ch, ch.typoMarks);
    refreshEditorMirror();
    renderTypoPanel(ch);
  } catch (e) {
    mark.status = 'open';
    toast(e.message, 'error');
  }
}

async function clearTypoMarks(ch) {
  if (!(ch.typoMarks || []).length) return;
  if (!(await confirmDialog('清除本章所有错字标记？正文不会被修改。', '清除'))) return;
  try {
    await saveTypoMarks(ch, []);
    refreshEditorMirror();
    renderTypoPanel(ch);
    toast('已清除错字标记', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** 调 AI 扫描错字：模型只给原文片段与出现次序，前端负责定位和去重 */
async function scanChapterTypos(ch) {
  if (!state.aiConfig.ready) return toast('AI 未配置，请先在「AI 设置」中填写接口信息', 'error');
  await writingSave(true);
  const text = ch.content || '';
  if (!text.trim()) return toast('该章节还没有正文', 'error');

  let data;
  try {
    data = await api('/api/ai/generate', 'POST', {
      scene: 'typo_scan',
      input: `第 ${ch.chapter} 章《${ch.title}》\n\n${text}`,
      context: '',
      options: { temperature: 0.2, maxTokens: 3000 }
    });
  } catch (e) {
    return toast(e.message, 'error');
  }

  const raw = (data.parsed && data.parsed.data && data.parsed.data.marks) || [];
  const seen = new Set();
  const marks = [];
  raw.forEach((m) => {
    const original = String((m && m.original) || '').trim();
    if (!original) return;
    const occurrence = Math.max(1, Number(m.occurrence) || 1);
    const key = `${original}|${occurrence}`;
    if (seen.has(key)) return;
    if (!typoLocate(text, { original, occurrence })) return;
    seen.add(key);
    marks.push({
      original: original.slice(0, 40),
      suggestion: String(m.suggestion || '').slice(0, 60),
      kind: String(m.kind || 'typo').slice(0, 20),
      reason: String(m.reason || '').slice(0, 200),
      occurrence,
      status: 'open'
    });
  });

  if (!marks.length) return toast(data.parseError || '没有发现可标记的错别字');
  openTypoPreview(ch, marks);
}

/** 扫描结果先预览勾选，确认后才写入章节 */
function openTypoPreview(ch, marks) {
  const items = marks.map((m) => ({ ...m, checked: true }));
  const { root, close } = openModal({
    title: '错字检查结果',
    wide: true,
    body: `
      <p class="hint" style="margin-top:0">勾选要标记的问题。标记会写进本章数据，并在正文里高亮；采用或忽略后可以逐条处理。重新检查会替换本章尚未处理的旧标记，已采用/已忽略的保留。</p>
      <div id="typoPreview"></div>`,
    footer: `<button class="btn" data-close>取消</button>
             <button class="btn btn-primary" id="typoApply">标记选中</button>`
  });

  const box = $('#typoPreview', root);
  const applyBtn = $('#typoApply', root);
  const render = () => {
    box.innerHTML = items
      .map(
        (m, i) => `<label class="typo-preview-item">
          <input type="checkbox" data-typo-pick="${i}" ${m.checked ? 'checked' : ''} />
          <span class="typo-preview-main">
            <span class="typo-line">
              <span class="typo-original">${h(m.original)}</span>
              <span class="typo-arrow">→</span>
              <span class="typo-suggestion">${h(m.suggestion || '（无建议）')}</span>
            </span>
            <span class="typo-meta">${h(m.kind || 'typo')}${m.reason ? ` · ${h(m.reason)}` : ''}</span>
          </span>
        </label>`
      )
      .join('');
    $$('[data-typo-pick]', box).forEach((el) => {
      el.onchange = () => {
        const item = items[Number(el.dataset.typoPick)];
        if (item) item.checked = el.checked;
        updateBtn();
      };
    });
    updateBtn();
  };
  const updateBtn = () => {
    const n = items.filter((m) => m.checked).length;
    applyBtn.disabled = !n;
    applyBtn.textContent = n ? `标记选中（${n}）` : '标记选中';
  };
  render();

  applyBtn.onclick = async () => {
    const picked = items.filter((m) => m.checked).map((m) => ({
      original: m.original,
      suggestion: m.suggestion,
      kind: m.kind,
      reason: m.reason,
      occurrence: m.occurrence,
      status: 'open'
    }));
    if (!picked.length) return;
    applyBtn.disabled = true;
    applyBtn.textContent = '保存中…';
    try {
      // 重新扫描时替换旧的未处理标记，已采用/已忽略的保留
      const kept = (ch.typoMarks || []).filter((m) => m.status !== 'open');
      await saveTypoMarks(ch, [...kept, ...picked]);
      close();
      refreshEditorMirror();
      renderTypoPanel(ch);
      toast(`已标记 ${picked.length} 处，可在右侧逐条处理`, 'success');
    } catch (e) {
      applyBtn.disabled = false;
      updateBtn();
      toast(e.message, 'error');
    }
  };
}

/** AI 续写：接在正文末尾 */
function aiChapterContinue(ch) {
  const el = $('#chContent');
  if (!el) return;
  const content = el.value;
  if (!content.trim()) return toast('先写一段正文，AI 才能接着续写', 'error');
  openAIPanel({
    title: `AI 续写 · ${ch.title}`,
    scene: 'chapter_continue',
    inputLabel: '续写方向（可留空，AI 会顺着正文往下写）',
    placeholder: '例如：让两人在雨里摊牌，但先不要揭穿身份',
    presets: ['顺着当前情节自然推进', '加入一个冲突转折', '增加一段情绪拉扯', '以悬念收尾'],
    defaultInput: '请紧接正文结尾继续写，保持同一文风与节奏。',
    context: chapterAiContext(ch, { contentTail: content.slice(-1500) }),
    saveLabel: '追加到正文末尾',
    onSave: async (payload, edited) => {
      const text = (payload.data && payload.data.text) || edited || payload.content || '';
      if (!String(text).trim()) throw new Error('AI 没有返回可用正文');
      const next = `${content.replace(/\s+$/, '')}\n\n${String(text).trim()}`;
      applyEditorContent(next);
      toast('已追加续写内容', 'success');
    }
  });
}

/** AI 扩写：有选中就扩写选中片段，否则扩写整章 */
function aiChapterExpand(ch) {
  const el = $('#chContent');
  if (!el) return;
  const content = el.value;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const selected = content.slice(start, end);
  const hasSel = Boolean(selected.trim());
  if (!hasSel && !content.trim()) return toast('先写一点内容，AI 才能扩写', 'error');
  openAIPanel({
    title: `AI 扩写 · ${ch.title}`,
    scene: 'chapter_expand',
    inputLabel: hasSel ? '对选中片段的扩写要求' : '对整章的扩写要求',
    placeholder: '例如：重点写两人的对峙，加入一段雨夜场景',
    presets: ['补足场景描写', '增加对话与动作', '强化情绪转折', '放慢节奏细化细节'],
    defaultInput: hasSel
      ? `把下面这段扩写成更完整的场景，保留原有情节：\n${selected}`
      : '请基于本章大纲把现有正文扩写得更完整。',
    context: chapterAiContext(ch, {
      contentTail: content.slice(-1500),
      selection: hasSel ? selected : ''
    }),
    saveLabel: hasSel ? '替换选中片段' : '替换整章正文',
    onSave: async (payload, edited) => {
      const d = payload.data || {};
      const text = d.detail || d.text || edited || payload.content || '';
      if (!String(text).trim()) throw new Error('AI 没有返回可用正文');
      const next = hasSel
        ? `${content.slice(0, start)}${String(text).trim()}${content.slice(end)}`
        : String(text).trim();
      applyEditorContent(next);
      toast(hasSel ? '已替换选中片段' : '已替换整章正文', 'success');
    }
  });
}

/** AI 润色：不改变情节，输出完整正文并替换 */
function aiChapterPolish(ch) {
  const el = $('#chContent');
  if (!el) return;
  const content = el.value;
  if (!content.trim()) return toast('本章还没有正文，先写一点再润色', 'error');
  openAIPanel({
    title: `AI 润色 · ${ch.title}`,
    scene: 'chapter_polish',
    inputLabel: '润色侧重（可留空）',
    placeholder: '例如：保持冷峻文风，减少形容词，对话更口语',
    presets: ['修正病句与重复', '增强画面感', '统一文风', '精简冗余表达'],
    defaultInput: '请在不改变情节的前提下润色本章正文。',
    context: chapterAiContext(ch, {
      contentTail: content.slice(-1500),
      contentText: content.slice(0, 8000)
    }),
    saveLabel: '替换为润色后正文',
    onSave: async (payload, edited) => {
      const text = (payload.data && payload.data.text) || edited || payload.content || '';
      if (!String(text).trim()) throw new Error('AI 没有返回可用正文');
      applyEditorContent(String(text).trim());
      toast('已替换为润色后正文', 'success');
    }
  });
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
      <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 点击节点编辑 · 点击章节分组改章节号</div>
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
    if (e.target.closest('.mm-node, .mm-group, .mm-root')) return;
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

const WORLD_CATEGORIES = ['地理', '势力', '历史', '规则', '战力', '物品', '其他'];
let worldFilter = '全部';
let worldKeyword = '';
// 标签筛选：丹药 / 法宝 / 功法 / 妖兽 / 植物 / 战力 等
let worldTag = '';
// 世界观三种展示方式：卡片 / 层级树（势力上下级）/ 按标签分组
let worldMode = 'tree';
// 层级树里折叠的条目，只记当前会话，避免几百个节点一次性全展开
const worldCollapsed = new Set();
// 设定条目可能上千条，分页渲染；每页条数可调并记在本地
const WORLD_PAGE_SIZES = [20, 30, 50];
let worldPageSize = (() => {
  try {
    const saved = Number(localStorage.getItem('worldPageSize'));
    return WORLD_PAGE_SIZES.includes(saved) ? saved : 20;
  } catch (e) {
    return 20;
  }
})();
let worldPage = 1;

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
      <div class="world-toolbar-right">
        <div class="world-view-toggle" id="worldViewToggle">
          <button class="chip ${worldMode === 'card' ? 'active' : ''}" data-wmode="card">卡片</button>
          <button class="chip ${worldMode === 'tree' ? 'active' : ''}" data-wmode="tree">层级</button>
          <button class="chip ${worldMode === 'outline' ? 'active' : ''}" data-wmode="outline">标签</button>
        </div>
        <button class="btn btn-sm" id="worldExpandAll">展开全部</button>
        <button class="btn btn-sm" id="worldCollapseAll">收起全部</button>
        <select class="select world-page-size" id="worldPageSize" title="每页显示条数">
          ${WORLD_PAGE_SIZES.map(
            (n) => `<option value="${n}" ${worldPageSize === n ? 'selected' : ''}>每页 ${n} 条</option>`
          ).join('')}
        </select>
        <select class="select world-tag-filter" id="worldTag" title="按标签筛选"></select>
        <input class="input world-search" id="worldSearch" placeholder="搜索名称 / 描述 / 标签" value="${h(worldKeyword)}" />
      </div>
    </div>

    <div class="${worldMode === 'card' ? 'world-grid' : worldMode === 'tree' ? 'world-tree' : 'world-outline'}" id="worldGrid"></div>
    <div class="world-pager" id="worldPager"></div>`;

  renderWorldGrid();

  $('#worldAdd').onclick = () => openWorldForm();
  $('#worldExpandAll').onclick = () => {
    worldCollapsed.clear();
    renderWorldGrid();
  };
  $('#worldCollapseAll').onclick = () => {
    // 只收起有子级的条目，叶子节点不需要占一个展开状态
    (state.project.world || []).forEach((w) => {
      if ((state.project.world || []).some((x) => x.parentId === w.id)) worldCollapsed.add(w.id);
    });
    renderWorldGrid();
  };
  $$('#worldFilter .chip').forEach((btn) => {
    btn.onclick = () => {
      worldFilter = btn.dataset.cat;
      worldTag = '';
      worldPage = 1;
      $$('#worldFilter .chip').forEach((b) => b.classList.toggle('active', b.dataset.cat === worldFilter));
      renderWorldTagFilter();
      renderWorldGrid();
    };
  });
  $('#worldSearch').addEventListener('input', (e) => {
    worldKeyword = e.target.value.trim();
    worldPage = 1;
    renderWorldGrid();
  });
  renderWorldTagFilter();
  $('#worldTag').onchange = (e) => {
    worldTag = e.target.value;
    worldPage = 1;
    renderWorldGrid();
  };
  $('#worldPageSize').onchange = (e) => {
    worldPageSize = Number(e.target.value) || 20;
    worldPage = 1;
    try {
      localStorage.setItem('worldPageSize', String(worldPageSize));
    } catch (err) {
      // 隐私模式下存不了就只在本次会话生效
    }
    renderWorldGrid();
  };
  $$('#worldViewToggle .chip').forEach((btn) => {
    btn.onclick = () => {
      worldMode = btn.dataset.wmode;
      worldPage = 1;
      renderWorld();
    };
  });
}

/** 标签筛选下拉：按使用次数排序，排除层级标签这类系统标签 */
function renderWorldTagFilter() {
  const sel = $('#worldTag');
  if (!sel) return;
  const counts = new Map();
  (state.project.world || []).forEach((e) => {
    (e.tags || []).forEach((t) => {
      const tag = String(t).trim();
      if (!tag || /^层级\d+$/.test(tag) || tag === '角色势力细则') return;
      counts.set(tag, (counts.get(tag) || 0) + 1);
    });
  });
  if (worldTag && !counts.has(worldTag)) worldTag = '';
  const options = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60);
  sel.innerHTML =
    `<option value="">全部标签</option>` +
    options
      .map(
        ([t, n]) =>
          `<option value="${h(t)}" ${worldTag === t ? 'selected' : ''}>${h(t)}（${n}）</option>`
      )
      .join('');
}

function renderWorldGrid() {
  const grid = $('#worldGrid');
  if (!grid) return;
  const entries = (state.project.world || []).filter((e) => {
    const catOk = worldFilter === '全部' || e.category === worldFilter;
    const tagOk = !worldTag || (e.tags || []).includes(worldTag);
    const kw = worldKeyword.toLowerCase();
    const text = `${e.name || ''}${e.description || ''}${(e.tags || []).join('')}`.toLowerCase();
    return catOk && tagOk && (!kw || text.includes(kw));
  });

  const total = entries.length;
  if (!total) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${
      (state.project.world || []).length ? '没有符合条件的条目' : '还没有世界观条目，点击「新增条目」开始搭建世界'
    }</div>`;
    renderWorldPager(0, 0, 0, 1);
    return;
  }

  // 层级树一次渲染完整势力树：父级/子级本身就是分页，翻页反而会切断上下级
  if (worldMode === 'tree') {
    renderWorldTree(grid);
    return;
  }

  // 每页 20 / 30 / 50 条可调；切换筛选或页大小时已把 worldPage 重置为 1
  const totalPages = Math.max(1, Math.ceil(total / worldPageSize));
  if (worldPage > totalPages) worldPage = totalPages;
  const start = (worldPage - 1) * worldPageSize;
  const pageEntries = entries.slice(start, start + worldPageSize);

  // 大纲模式的分组只针对当前页，保证翻页后页面长度仍然受控
  if (worldMode === 'outline') {
    renderWorldOutline(grid, pageEntries);
  } else {
    grid.innerHTML = pageEntries
      .map(
        (e) => `
    <div class="world-card" data-world-card="${e.id}" title="点击查看全文">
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
    bindWorldCardActions(grid);
  }

  renderWorldPager(start, pageEntries.length, total, totalPages);
}

/** 世界观层级树：父级由 parentId 决定，缺省时回退到 parent 名称匹配 */
let worldExpanded = null;
let worldExpandedProjectId = '';

function worldTreeIndex() {
  const list = state.project.world || [];
  const byId = new Map(list.map((e) => [e.id, e]));
  const byName = new Map();
  list.forEach((e) => {
    if (!byName.has(e.name)) byName.set(e.name, []);
    byName.get(e.name).push(e);
  });
  const parentIdOf = (e) => {
    if (e.parentId && byId.has(e.parentId)) return e.parentId;
    if (e.parent) {
      const cands = byName.get(e.parent) || [];
      // 同名条目可能有多个（不同国家都有「度支司」），取层级更浅的作为上级
      const pick = cands.find((x) => (x.level || 0) < (e.level || 0)) || cands[0];
      if (pick && pick.id !== e.id) return pick.id;
    }
    return '';
  };
  const children = new Map();
  list.forEach((e) => {
    const pid = parentIdOf(e);
    if (!pid) return;
    if (!children.has(pid)) children.set(pid, []);
    children.get(pid).push(e);
  });
  const roots = list.filter((e) => !parentIdOf(e));
  return { list, byId, children, roots, parentIdOf };
}

function ensureWorldExpanded() {
  if (worldExpanded && worldExpandedProjectId === state.project.id) return;
  worldExpandedProjectId = state.project.id;
  worldExpanded = new Set();
  // 默认只展开到大陆级别，否则 500+ 节点一屏铺不完
  (state.project.world || []).forEach((e) => {
    if ((e.level || 0) <= 1) worldExpanded.add(e.id);
  });
}

function renderWorldTree(box) {
  ensureWorldExpanded();
  const idx = worldTreeIndex();
  const keyword = worldKeyword.trim().toLowerCase();
  const hasFilter = worldFilter !== '全部' || Boolean(keyword) || Boolean(worldTag);
  const matches = (e) => {
    const catOk = worldFilter === '全部' || e.category === worldFilter;
    if (!catOk) return false;
    if (worldTag && !(e.tags || []).includes(worldTag)) return false;
    if (!keyword) return true;
    const text = `${e.name || ''}${e.description || ''}${(e.tags || []).join('')}`.toLowerCase();
    return text.includes(keyword);
  };

  // 筛选时保留命中项的祖先链，避免层级断裂
  let visible = null;
  let forceOpen = null;
  if (hasFilter) {
    visible = new Set();
    forceOpen = new Set();
    idx.list.forEach((e) => {
      if (!matches(e)) return;
      visible.add(e.id);
      let pid = idx.parentIdOf(e);
      while (pid) {
        visible.add(pid);
        forceOpen.add(pid);
        pid = idx.parentIdOf(idx.byId.get(pid));
      }
    });
  }

  const charCount = new Map();
  (state.project.characters || []).forEach((c) => {
    if (c.factionId) {
      charCount.set(c.factionId, (charCount.get(c.factionId) || 0) + 1);
    } else if (c.faction) {
      const hit = idx.list.find((w) => w.name === c.faction && w.category === '势力');
      if (hit) charCount.set(hit.id, (charCount.get(hit.id) || 0) + 1);
    }
  });

  const renderNode = (e, depth) => {
    if (visible && !visible.has(e.id)) return '';
    const kids = (idx.children.get(e.id) || []).filter((k) => !visible || visible.has(k.id));
    const open = forceOpen && forceOpen.has(e.id) ? true : worldExpanded.has(e.id);
    const chars = charCount.get(e.id) || 0;
    return `
      <div class="wt-node" data-wid="${e.id}">
        <div class="wt-row" style="padding-left:${depth * 18 + 6}px">
          <button class="wt-toggle ${kids.length ? '' : 'leaf'}" data-wt-toggle="${e.id}" ${kids.length ? '' : 'disabled'}>
            ${kids.length ? (open ? '▾' : '▸') : '·'}
          </button>
          <span class="world-cat">${h(e.category || '其他')}</span>
          <span class="wt-name">${h(e.name)}</span>
          <span class="wt-meta">${kids.length ? `${kids.length} 项下级` : ''}${kids.length && chars ? ' · ' : ''}${chars ? `${chars} 人` : ''}</span>
          <span class="wt-ops">
            <button class="btn btn-sm btn-ghost" data-world-edit="${e.id}">编辑</button>
            <button class="btn btn-sm btn-ghost" data-world-del="${e.id}">删除</button>
          </span>
        </div>
        ${e.description ? `<p class="wt-desc clickable" data-world-desc="${e.id}" title="点击查看全文" style="padding-left:${depth * 18 + 34}px">${h(truncate(e.description, 110))}</p>` : ''}
        ${kids.length && open ? `<div class="wt-children">${kids.map((k) => renderNode(k, depth + 1)).join('')}</div>` : ''}
      </div>`;
  };

  const roots = idx.roots.filter((e) => !visible || visible.has(e.id));
  box.innerHTML = roots.length
    ? `<div class="wt-head"><span class="hint">共 ${idx.list.length} 条 · 层级深度按上级关系自动计算</span></div>
       <div class="wt-list">${roots.map((e) => renderNode(e, 0)).join('')}</div>`
    : `<div class="empty">没有符合条件的条目</div>`;

  $$('[data-wt-toggle]', box).forEach((btn) => {
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.wtToggle;
      if (worldExpanded.has(id)) worldExpanded.delete(id);
      else worldExpanded.add(id);
      renderWorldTree(box);
    };
  });
  $$('[data-world-desc]', box).forEach((p) => {
    p.onclick = (ev) => {
      ev.stopPropagation();
      const entry = state.project.world.find((w) => w.id === p.dataset.worldDesc);
      if (entry) openWorldDetail(entry);
    };
  });
  $$('.wt-row', box).forEach((row) => {
    row.onclick = (ev) => {
      if (ev.target.closest('[data-world-edit]') || ev.target.closest('[data-world-del]') || ev.target.closest('[data-wt-toggle]')) return;
      const node = row.closest('.wt-node');
      if (!node) return;
      const id = node.dataset.wid;
      if (worldExpanded.has(id)) worldExpanded.delete(id);
      else worldExpanded.add(id);
      renderWorldTree(box);
    };
  });
  bindWorldCardActions(box);
}

/** 分页条：显示当前范围与页码，上一页 / 下一页 */
function renderWorldPager(start, count, total, totalPages) {
  const pager = $('#worldPager');
  if (!pager) return;
  if (!total) {
    pager.innerHTML = '';
    return;
  }
  pager.innerHTML = `
    <span class="hint">第 ${start + 1}-${start + count} 条 / 共 ${total} 条</span>
    <div class="world-pager-actions">
      <button class="btn btn-sm" data-page-prev ${worldPage <= 1 ? 'disabled' : ''}>上一页</button>
      <span class="hint">第 ${worldPage} / ${totalPages} 页</span>
      <button class="btn btn-sm" data-page-next ${worldPage >= totalPages ? 'disabled' : ''}>下一页</button>
    </div>`;
  const go = (page) => {
    worldPage = page;
    renderWorldGrid();
    // 翻页后回到世界观标题，避免停留在上一页底部
    const head = $('#tabWorld .page-head');
    if (head) head.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const prev = $('[data-page-prev]', pager);
  const next = $('[data-page-next]', pager);
  if (prev) prev.onclick = () => {
    if (worldPage > 1) go(worldPage - 1);
  };
  if (next) next.onclick = () => {
    if (worldPage < totalPages) go(worldPage + 1);
  };
}

/** 卡片与大纲模式共用的编辑 / 删除绑定 */
function bindWorldCardActions(root) {
  $$('[data-world-card]', root).forEach((card) => {
    card.onclick = (e) => {
      if (e.target.closest('button')) return;
      const entry = state.project.world.find((w) => w.id === card.dataset.worldCard);
      if (entry) openWorldDetail(entry);
    };
  });
  $$('[data-world-edit]', root).forEach((b) => {
    b.onclick = () => openWorldForm(state.project.world.find((w) => w.id === b.dataset.worldEdit));
  });
  $$('[data-world-del]', root).forEach((b) => {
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

/**
 * 大纲模式：一个标签一组，多标签条目会出现在每个相关分组里；
 * 顶部标签索引可以直接跳到对应分组。
 */
function renderWorldOutline(box, entries) {
  const groups = new Map();
  entries.forEach((e) => {
    const tags = (e.tags || []).map((t) => String(t).trim()).filter(Boolean);
    const keys = tags.length ? [...new Set(tags)] : ['未分组'];
    keys.forEach((t) => {
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(e);
    });
  });
  const ordered = [...groups.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh')
  );

  box.innerHTML = `
    <div class="world-outline-index">
      ${ordered
        .map(
          ([tag, list], i) =>
            `<button class="chip" data-tag-goto="${i}">${h(tag)} <em>${list.length}</em></button>`
        )
        .join('')}
    </div>
    ${ordered
      .map(
        ([tag, list], i) => `
      <section class="world-outline-group" id="worldTagGroup${i}">
        <div class="world-outline-title">
          <h3>${h(tag)}</h3>
          <span class="hint">${list.length} 条</span>
        </div>
        <div class="world-outline-list">
          ${list
            .slice()
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh'))
            .map(
              (e) => `
            <div class="world-outline-item" data-world-open="${e.id}">
              <span class="world-cat">${h(e.category || '其他')}</span>
              <span class="wo-name">${h(e.name)}</span>
              <span class="wo-desc">${h(truncate(e.description || '暂无描述', 90))}</span>
              <span class="wo-ops">
                <button class="btn btn-sm btn-ghost" data-world-edit="${e.id}">编辑</button>
                <button class="btn btn-sm btn-ghost" data-world-del="${e.id}">删除</button>
              </span>
            </div>`
            )
            .join('')}
        </div>
      </section>`
      )
      .join('')}`;

  $$('[data-tag-goto]', box).forEach((b) => {
    b.onclick = () => {
      const target = $(`#worldTagGroup${b.dataset.tagGoto}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  $$('[data-world-open]', box).forEach((row) => {
    row.onclick = (e) => {
      if (e.target.closest('[data-world-edit]') || e.target.closest('[data-world-del]')) return;
      const entry = state.project.world.find((w) => w.id === row.dataset.worldOpen);
      if (entry) openWorldDetail(entry);
    };
  });
  bindWorldCardActions(box);
}

function worldParentOptions(entry) {
  const idx = worldTreeIndex();
  const blocked = new Set();
  if (entry && entry.id) {
    blocked.add(entry.id);
    // 不能把上级设成自己的下级，否则层级树会成环
    idx.list.forEach((e) => {
      let pid = idx.parentIdOf(e);
      while (pid) {
        if (pid === entry.id) {
          blocked.add(e.id);
          break;
        }
        pid = idx.parentIdOf(idx.byId.get(pid));
      }
    });
  }
  const rows = idx.list.filter((e) => !blocked.has(e.id));
  return (
    `<option value="">— 无（顶级）—</option>` +
    rows
      .map(
        (e) =>
          `<option value="${e.id}" ${entry && entry.parentId === e.id ? 'selected' : ''}>${'　'.repeat(
            Math.max(0, (e.level || 1) - 1)
          )}${h(e.name)}</option>`
      )
      .join('')
  );
}

/** 世界观详情：列表只显示摘要，完整描述在这里查看 */
function openWorldDetail(entry) {
  if (!entry) return;
  const tags = (entry.tags || []).map((t) => `<span class="tag">${h(t)}</span>`).join('');
  const { root, close } = openModal({
    title: entry.name,
    wide: true,
    body: `
      <div class="world-detail-meta">
        <span class="world-cat">${h(entry.category || '其他')}</span>
        <span class="tag">层级 ${entry.level || 1}</span>
        ${entry.parent ? `<span class="tag">上级：${h(entry.parent)}</span>` : ''}
      </div>
      ${tags ? `<div class="world-tags" style="margin-bottom:12px">${tags}</div>` : ''}
      <div class="world-detail-desc">${h(entry.description || '暂无描述')}</div>`,
    footer: `<button class="btn" data-close>关闭</button><button class="btn btn-primary" id="wdEdit">编辑</button>`
  });
  $('#wdEdit', root).onclick = () => {
    close();
    openWorldForm(entry);
  };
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
      <div class="field"><label>上级势力 / 地区</label><select class="select" id="wParent">${worldParentOptions(entry)}</select></div>
      <div class="field"><label>标签（用逗号分隔）</label><input class="input" id="wTags" value="${h((e.tags || []).join('，'))}" placeholder="例如：宗门，剑修，正道" /></div>
      <div class="field"><label>描述</label><textarea class="textarea" id="wDesc" style="min-height:140px" placeholder="位置、历史、规则、与主线的关系……">${h(e.description || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="wSave">保存</button>`
  });

  $('#wSave', root).onclick = async () => {
    const name = $('#wName', root).value.trim();
    if (!name) return toast('请填写名称', 'error');
    const parentId = $('#wParent', root).value;
    const parent = parentId ? (state.project.world || []).find((w) => w.id === parentId) : null;
    const body = {
      name,
      category: $('#wCat', root).value,
      tags: $('#wTags', root)
        .value.split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean),
      description: $('#wDesc', root).value,
      parentId,
      parent: parent ? parent.name : '',
      level: parent ? (parent.level || 1) + 1 : 1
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
    ['所属势力', c.factionPath && c.factionPath.length ? c.factionPath.join(' > ') : c.faction],
    ['定位', c.role],
    ['境界', c.realm],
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

  // 小传可能很长，单独一块展示，保留换行
  const bio = String(c.bio || '').trim();
  const bioBlock = `
    <div class="char-bio-block">
      <div class="label">人物小传</div>
      ${bio ? `<div class="text">${h(bio)}</div>` : '<p class="hint" style="margin:0">还没有写小传，点右下角「写小传」开始</p>'}
    </div>`;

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
        ${bioBlock}
        ${rows.length || quotes || bio ? '' : '<p class="hint">这个角色还没有填写详细信息</p>'}
      </div>`,
    footer: `<button class="btn" data-close>关闭</button><button class="btn" id="detailBio">写小传</button><button class="btn btn-primary" id="detailEdit">编辑</button>`
  });

  $('#detailBio', root).onclick = () => {
    close();
    if (typeof openBioView === 'function') openBioView(c.id);
  };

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
      <g class="mm-group" data-group="${g.chapter}">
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
    <g class="mm-root" data-root="1">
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
      <div class="mindmap-hint">滚轮缩放 · 拖拽平移 · 点击节点编辑 · 点击章节分组改章节号</div>
    </div>`;

  $$('.mm-node', $('#outlineBody')).forEach((el) => {
    el.onclick = () => openNodeForm(outline, (outline.nodes || []).find((n) => n.id === el.dataset.node));
  });
  // 章节分组可直接改章节号，整组节点一起移动；根节点打开大纲设置
  $$('.mm-group', $('#outlineBody')).forEach((el) => {
    el.onclick = () => {
      const chapter = Number(el.dataset.group) || 0;
      openChapterGroupForm(
        outline,
        chapter,
        nodes.filter((n) => (Number(n.chapter) || 0) === chapter)
      );
    };
  });
  $$('.mm-root', $('#outlineBody')).forEach((el) => {
    el.onclick = () => openOutlineForm(outline);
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
    if (e.target.closest('.mm-node, .mm-group, .mm-root')) return;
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

/**
 * 导图里的「第 N 章」分组：批量把整组节点移动到新的章节号。
 * 逐个节点 PUT，数量通常很少，避免为这一次操作新增批量接口。
 */
function openChapterGroupForm(outline, chapter, nodes) {
  if (!nodes.length) return;
  const { root, close } = openModal({
    title: `编辑章节分组 · ${chapter ? '第 ' + chapter + ' 章' : '未分组'}`,
    body: `
      <div class="field"><label>章节号 / 序号</label><input class="input" id="gChapter" type="number" min="1" value="${chapter || 1}" /></div>
      <p class="hint">该分组下 ${nodes.length} 个节点会一起移动到新的章节号。</p>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="gSave">保存</button>`
  });

  $('#gSave', root).onclick = async () => {
    const next = Number($('#gChapter', root).value);
    if (!next || next < 1) return toast('请填写有效的章节号', 'error');
    if (next === chapter) return close();
    try {
      for (const n of nodes) {
        await api(`/api/projects/${state.project.id}/outlines/${outline.id}/nodes/${n.id}`, 'PUT', { chapter: next });
      }
      close();
      toast(`已把 ${nodes.length} 个节点移动到第 ${next} 章`, 'success');
      refreshProject();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/* ============================================================
 * 四、简易势力地图
 * 坐标统一用百分比存储（0-100），底图换尺寸时标记不会错位
 * ============================================================ */

const MAP_FACTION_COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
const mapState = { mapId: null, mode: 'select', factionId: null, draft: null };

function currentMap() {
  const maps = state.project.maps || [];
  let map = maps.find((m) => m.id === mapState.mapId);
  if (!map) {
    map = maps[0] || null;
    mapState.mapId = map ? map.id : null;
  }
  return map;
}

function mapFaction(map, id) {
  return ((map && map.factions) || []).find((f) => f.id === id) || null;
}

async function saveMap(map, patch) {
  const updated = await api(`/api/projects/${state.project.id}/maps/${map.id}`, 'PUT', patch);
  const idx = (state.project.maps || []).findIndex((m) => m.id === map.id);
  if (idx >= 0) state.project.maps[idx] = updated;
  return updated;
}

function renderMap() {
  const maps = state.project.maps || [];
  const map = currentMap();

  if (!map) {
    $('#tabMap').innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">地图</h1>
          <p class="page-sub">上传一张底图，标出势力范围与据点，让 AI 帮你梳理势力格局</p>
        </div>
        <div class="page-actions"><button class="btn btn-primary" id="mapAddEmpty">新建地图</button></div>
      </div>
      <div class="empty">还没有地图，点击「新建地图」开始</div>`;
    $('#mapAddEmpty').onclick = () => createMap();
    return;
  }

  const factions = map.factions || [];
  const active = mapFaction(map, mapState.factionId);

  $('#tabMap').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">地图</h1>
        <p class="page-sub">底图 + 势力范围 + 据点；可让 AI 识图给出势力分配建议</p>
      </div>
      <div class="page-actions">
        <select class="select" id="mapSelect">
          ${maps.map((m) => `<option value="${m.id}" ${m.id === map.id ? 'selected' : ''}>${h(m.name)}</option>`).join('')}
        </select>
        <button class="btn" id="mapAdd">新建地图</button>
        <button class="btn" id="mapUpload">上传底图</button>
        <button class="btn btn-ai" id="mapAnalyze">AI 识图分析势力</button>
        <button class="btn btn-ghost" id="mapDelete">删除地图</button>
      </div>
    </div>

    <div class="map-layout">
      <aside class="map-side">
        <div class="panel">
          <div class="panel-title">
            <span>势力</span>
            <button class="btn btn-sm" id="mapFactionAdd">+ 势力</button>
          </div>
          <div class="map-factions" id="mapFactions">
            ${
              factions.length
                ? factions
                    .map(
                      (f) => `
              <div class="map-faction ${mapState.factionId === f.id ? 'active' : ''}" data-faction="${f.id}">
                <span class="dot" style="background:${h(f.color || '#94a3b8')}"></span>
                <span class="name">${h(f.name)}</span>
                <span class="ops">
                  <button class="volume-act" data-faction-edit="${f.id}">设置</button>
                  <button class="volume-act" data-faction-del="${f.id}">删除</button>
                </span>
              </div>`
                    )
                    .join('')
                : '<p class="hint" style="margin:0">还没有势力，点「+ 势力」添加</p>'
            }
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">操作</div>
          <div class="map-modes">
            <button class="chip ${mapState.mode === 'select' ? 'active' : ''}" data-mode="select">选择</button>
            <button class="chip ${mapState.mode === 'marker' ? 'active' : ''}" data-mode="marker">加据点</button>
            <button class="chip ${mapState.mode === 'region' ? 'active' : ''}" data-mode="region">画区域</button>
          </div>
          <p class="hint" style="margin:8px 0 0">
            ${mapState.mode === 'marker' ? '在地图上单击放置据点' : mapState.mode === 'region' ? '在地图上按住拖拽框出一块区域' : '点击地图上的标记或区域可编辑'}
            ${active ? `<br/>当前势力：<b style="color:${h(active.color || '#64748b')}">${h(active.name)}</b>` : '<br/>先在左侧选一个势力'}
          </p>
        </div>

        <div class="panel">
          <div class="panel-title">据点 <span class="hint">${(map.markers || []).length}</span></div>
          <div class="map-marker-list">
            ${
              (map.markers || []).length
                ? map.markers
                    .map((m) => {
                      const f = mapFaction(map, m.factionId);
                      return `<div class="map-marker-item" data-marker="${m.id}" title="点击编辑；地图上的标记可直接拖动">
                        <span class="dot" style="background:${h((f && f.color) || '#94a3b8')}"></span>
                        <span class="mk-name">${h(m.name)}</span>
                        <span class="mk-ops">
                          <button class="volume-act" data-marker-edit="${m.id}">设置</button>
                          <button class="volume-act" data-marker-del="${m.id}">删除</button>
                        </span>
                      </div>`;
                    })
                    .join('')
                : '<p class="hint" style="margin:0">暂无据点</p>'
            }
          </div>
        </div>

        ${map.analysis ? `<div class="panel"><div class="panel-title">AI 势力分析</div><div class="map-analysis">${h(map.analysis)}</div></div>` : ''}
      </aside>

      <section class="map-main">
        ${
          map.image
            ? `<div class="map-canvas" id="mapCanvas" data-mode="${mapState.mode}">
                 <img class="map-image" src="/api/projects/${state.project.id}/maps/${map.id}/image?v=${map.imageVersion || 0}" alt="地图底图" />
                 <svg class="map-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
                   ${(map.regions || [])
                     .map((r) => {
                       const f = mapFaction(map, r.factionId);
                       const color = (f && f.color) || '#94a3b8';
                       return `<g class="map-region" data-region="${r.id}">
                         <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="0.3" />
                       </g>`;
                     })
                     .join('')}
                   <rect class="map-draft hidden" id="mapDraft" x="0" y="0" width="0" height="0" />
                 </svg>
                 ${(map.markers || [])
                   .map((m) => {
                     const f = mapFaction(map, m.factionId);
                     return `<button class="map-pin ${mapState.factionId && m.factionId === mapState.factionId ? 'active' : ''}"
                       data-marker="${m.id}" style="left:${m.x}%;top:${m.y}%;border-color:${h((f && f.color) || '#94a3b8')}"
                       title="${h(m.name)}"><span style="background:${h((f && f.color) || '#94a3b8')}"></span>${h(m.name)}</button>`;
                   })
                   .join('')}
               </div>`
            : `<div class="map-empty">
                 <p>还没有底图。上传一张世界地图、城市平面图或手绘图即可开始。</p>
                 <button class="btn btn-primary" id="mapUploadEmpty">上传底图</button>
                 <p class="hint">支持 PNG / JPG / WEBP / GIF，不超过 8MB</p>
               </div>`
        }
      </section>
    </div>`;

  bindMapEvents(map);
}

function bindMapEvents(map) {
  $('#mapSelect').onchange = (e) => {
    mapState.mapId = e.target.value;
    mapState.factionId = null;
    renderMap();
  };
  $('#mapAdd').onclick = () => createMap();
  $('#mapDelete').onclick = () => deleteMap(map);
  const upload = () => pickMapImage(map);
  $('#mapUpload').onclick = upload;
  if ($('#mapUploadEmpty')) $('#mapUploadEmpty').onclick = upload;
  $('#mapAnalyze').onclick = () => analyzeMapWithAI(map);

  $('#mapFactionAdd').onclick = () => openFactionForm(map, null);

  $$('[data-faction]').forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest('[data-faction-edit]') || e.target.closest('[data-faction-del]')) return;
      mapState.factionId = mapState.factionId === el.dataset.faction ? null : el.dataset.faction;
      renderMap();
    };
  });
  $$('[data-faction-edit]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      openFactionForm(map, mapFaction(map, b.dataset.factionEdit));
    };
  });
  $$('[data-faction-del]').forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      await removeFaction(map, b.dataset.factionDel);
    };
  });

  $$('.map-modes .chip').forEach((b) => {
    b.onclick = () => {
      mapState.mode = b.dataset.mode;
      renderMap();
    };
  });

  const canvas = $('#mapCanvas');
  if (!canvas) return;

  // 选择模式：点标记/区域进入编辑；其他模式：点击/拖拽创建
  canvas.onclick = (e) => {
    if (e.target.closest('.map-pin')) return;
    if (e.target.closest('.map-region')) {
      const id = e.target.closest('.map-region').dataset.region;
      openRegionForm(map, (map.regions || []).find((r) => r.id === id));
      return;
    }
    if (mapState.mode === 'marker') {
      const pos = canvasPercent(e, canvas);
      if (pos) openMarkerForm(map, null, pos);
    }
  };

  // 据点列表：点击行或「设置」进入编辑，「删除」直接移除
  $$('.map-marker-item').forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest('[data-marker-edit]') || e.target.closest('[data-marker-del]')) return;
      const m = (map.markers || []).find((x) => x.id === el.dataset.marker);
      if (m) openMarkerForm(map, m);
    };
  });
  $$('[data-marker-edit]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const m = (map.markers || []).find((x) => x.id === b.dataset.markerEdit);
      if (m) openMarkerForm(map, m);
    };
  });
  $$('[data-marker-del]').forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const m = (map.markers || []).find((x) => x.id === b.dataset.markerDel);
      if (!m) return;
      if (!(await confirmDialog(`删除据点「${m.name}」？`, '删除'))) return;
      try {
        await saveMap(map, { markers: (map.markers || []).filter((x) => x.id !== m.id) });
        renderMap();
        toast('据点已删除', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  $$('.map-pin').forEach((pin) => {
    let dragged = false;
    // 拖动移动：只更新本地坐标与元素位置，松手才写盘，避免移动过程中频繁请求
    pin.onmousedown = (e) => {
      if (e.button !== 0) return;
      const m = (map.markers || []).find((x) => x.id === pin.dataset.marker);
      if (!m) return;
      e.preventDefault();
      dragged = false;
      const sx = e.clientX;
      const sy = e.clientY;
      const move = (ev) => {
        if (!dragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        dragged = true;
        const pos = canvasPercent(ev, canvas);
        if (!pos) return;
        m.x = Number(pos.x.toFixed(2));
        m.y = Number(pos.y.toFixed(2));
        pin.style.left = `${m.x}%`;
        pin.style.top = `${m.y}%`;
      };
      const up = async () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        if (!dragged) return;
        // click 会在 mouseup 之后同步触发，先把标记留给 click 吞掉，再异步复位
        setTimeout(() => {
          dragged = false;
        }, 0);
        try {
          await saveMap(map, { markers: map.markers });
          toast('据点位置已更新', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    };
    pin.onclick = (e) => {
      e.stopPropagation();
      // 拖动结束后浏览器仍会补发一次 click，这里吞掉，避免误开编辑框
      if (dragged) {
        dragged = false;
        return;
      }
      const m = (map.markers || []).find((x) => x.id === pin.dataset.marker);
      if (m) openMarkerForm(map, m);
    };
  });

  canvas.onmousedown = (e) => {
    if (mapState.mode !== 'region') return;
    if (e.target.closest('.map-pin')) return;
    const start = canvasPercent(e, canvas);
    if (!start) return;
    mapState.draft = { start, rect: null };
    const draft = $('#mapDraft');
    canvas.onmousemove = (ev) => {
      const cur = canvasPercent(ev, canvas);
      if (!mapState.draft || !cur || !draft) return;
      const rect = normalizeRect(mapState.draft.start, cur);
      mapState.draft.rect = rect;
      draft.setAttribute('x', rect.x);
      draft.setAttribute('y', rect.y);
      draft.setAttribute('width', rect.w);
      draft.setAttribute('height', rect.h);
      draft.classList.remove('hidden');
    };
    canvas.onmouseup = () => {
      canvas.onmousemove = null;
      canvas.onmouseup = null;
      const rect = mapState.draft && mapState.draft.rect;
      mapState.draft = null;
      if (draft) draft.classList.add('hidden');
      if (rect && rect.w > 2 && rect.h > 2) openRegionForm(map, null, rect);
    };
  };
}

/** 计算鼠标在地图上的百分比坐标 */
function canvasPercent(e, canvas) {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  return {
    x: Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)),
    y: Math.min(100, Math.max(0, ((e.clientY - box.top) / box.height) * 100))
  };
}

function normalizeRect(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    w: Number(Math.abs(a.x - b.x).toFixed(2)),
    h: Number(Math.abs(a.y - b.y).toFixed(2))
  };
}

async function createMap() {
  try {
    const map = await api(`/api/projects/${state.project.id}/maps`, 'POST', {});
    if (!Array.isArray(state.project.maps)) state.project.maps = [];
    state.project.maps.push(map);
    mapState.mapId = map.id;
    mapState.mode = 'select';
    mapState.factionId = null;
    renderMap();
    toast('地图已创建，先上传一张底图', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function deleteMap(map) {
  if (!(await confirmDialog(`删除地图「${map.name}」及其势力、区域、据点？`, '删除'))) return;
  try {
    await api(`/api/projects/${state.project.id}/maps/${map.id}`, 'DELETE');
    state.project.maps = (state.project.maps || []).filter((m) => m.id !== map.id);
    mapState.mapId = null;
    renderMap();
    toast('已删除地图', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** 选图片后在浏览器端读成 dataURL 提交，后端落盘为文件 */
function pickMapImage(map) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast('图片不能超过 8MB，请压缩后再上传', 'error');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const updated = await api(`/api/projects/${state.project.id}/maps/${map.id}/image`, 'POST', {
          dataUrl: reader.result
        });
        const idx = (state.project.maps || []).findIndex((m) => m.id === map.id);
        if (idx >= 0) state.project.maps[idx] = updated;
        renderMap();
        toast('底图已上传', 'success');
        // 上传后自动识图；结果只弹窗展示，勾选确认后才写入地图与世界观
        if (state.aiConfig && state.aiConfig.ready) analyzeMapWithAI(updated, { auto: true });
      } catch (e) {
        toast(e.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

function openFactionForm(map, faction) {
  const editing = Boolean(faction);
  const f = faction || {};
  const color = f.color || MAP_FACTION_COLORS[(map.factions || []).length % MAP_FACTION_COLORS.length];
  const { root, close } = openModal({
    title: editing ? '编辑势力' : '新增势力',
    body: `
      <div class="field"><label>势力名称 *</label><input class="input" id="fName" value="${h(f.name || '')}" placeholder="例如：北境王庭" /></div>
      <div class="field"><label>代表色</label>
        <div class="color-row" id="fColors">
          ${MAP_FACTION_COLORS.map(
            (c) => `<button class="color-dot ${c === color ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
          ).join('')}
        </div>
      </div>
      <div class="field"><label>说明</label><textarea class="textarea" id="fNote" style="min-height:64px">${h(f.note || '')}</textarea></div>`,
    footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="fSave">保存</button>`
  });
  let picked = color;
  $$('#fColors .color-dot', root).forEach((b) => {
    b.onclick = () => {
      picked = b.dataset.color;
      $$('#fColors .color-dot', root).forEach((x) => x.classList.toggle('active', x === b));
    };
  });
  $('#fSave', root).onclick = async () => {
    const name = $('#fName', root).value.trim();
    if (!name) return toast('请填写势力名称', 'error');
    const factions = [...(map.factions || [])];
    if (editing) {
      const item = factions.find((x) => x.id === f.id);
      if (item) Object.assign(item, { name, color: picked, note: $('#fNote', root).value.trim() });
    } else {
      factions.push({ id: `fac-${Date.now().toString(36)}`, name, color: picked, note: $('#fNote', root).value.trim() });
    }
    try {
      await saveMap(map, { factions });
      close();
      renderMap();
      toast(editing ? '势力已更新' : '势力已添加', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

async function removeFaction(map, id) {
  const f = mapFaction(map, id);
  if (!f) return;
  if (!(await confirmDialog(`删除势力「${f.name}」？其区域与据点会保留但不再归属任何势力。`, '删除'))) return;
  try {
    const factions = (map.factions || []).filter((x) => x.id !== id);
    await saveMap(map, { factions });
    if (mapState.factionId === id) mapState.factionId = null;
    renderMap();
    toast('已删除势力', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}

function openMarkerForm(map, marker, pos) {
  const editing = Boolean(marker);
  const m = marker || {};
  const factions = map.factions || [];
  const { root, close } = openModal({
    title: editing ? '编辑据点' : '新增据点',
    body: `
      <div class="field"><label>据点名称 *</label><input class="input" id="mkName" value="${h(m.name || '')}" placeholder="例如：黑石关" /></div>
      <div class="field"><label>所属势力</label>
        <select class="select" id="mkFaction">
          <option value="">未归属</option>
          ${factions.map((f) => `<option value="${f.id}" ${m.factionId === f.id ? 'selected' : ''}>${h(f.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>备注</label><input class="input" id="mkNote" value="${h(m.note || '')}" placeholder="可选" /></div>`,
    footer: editing
      ? `<button class="btn btn-danger" id="mkDel">删除</button><button class="btn" data-close>取消</button><button class="btn btn-primary" id="mkSave">保存</button>`
      : `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="mkSave">添加</button>`
  });

  if (editing) {
    $('#mkDel', root).onclick = async () => {
      if (!(await confirmDialog(`删除据点「${marker.name}」？`, '删除'))) return;
      try {
        const markers = (map.markers || []).filter((x) => x.id !== marker.id);
        await saveMap(map, { markers });
        close();
        renderMap();
        toast('据点已删除', 'success');
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  }

  $('#mkSave', root).onclick = async () => {
    const name = $('#mkName', root).value.trim();
    if (!name) return toast('请填写据点名称', 'error');
    const markers = [...(map.markers || [])];
    const payload = {
      name,
      factionId: $('#mkFaction', root).value || null,
      note: $('#mkNote', root).value.trim()
    };
    if (editing) {
      const item = markers.find((x) => x.id === marker.id);
      if (item) Object.assign(item, payload);
    } else {
      markers.push({
        id: `mk-${Date.now().toString(36)}`,
        ...payload,
        x: Number(pos.x.toFixed(2)),
        y: Number(pos.y.toFixed(2))
      });
    }
    try {
      await saveMap(map, { markers });
      close();
      renderMap();
      toast(editing ? '据点已更新' : '据点已添加', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

function openRegionForm(map, region, rect) {
  const editing = Boolean(region);
  const r = region || rect || {};
  const factions = map.factions || [];
  const { root, close } = openModal({
    title: editing ? '编辑区域' : '新增区域',
    body: `
      <div class="field"><label>区域名称 *</label><input class="input" id="rgName" value="${h(r.name || '')}" placeholder="例如：北境雪原" /></div>
      <div class="field"><label>归属势力</label>
        <select class="select" id="rgFaction">
          <option value="">未归属</option>
          ${factions.map((f) => `<option value="${f.id}" ${r.factionId === f.id ? 'selected' : ''}>${h(f.name)}</option>`).join('')}
        </select>
      </div>`,
    footer: editing
      ? `<button class="btn btn-danger" id="rgDel">删除</button><button class="btn" data-close>取消</button><button class="btn btn-primary" id="rgSave">保存</button>`
      : `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="rgSave">添加</button>`
  });

  if (editing) {
    $('#rgDel', root).onclick = async () => {
      try {
        const regions = (map.regions || []).filter((x) => x.id !== region.id);
        await saveMap(map, { regions });
        close();
        renderMap();
        toast('区域已删除', 'success');
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  }

  $('#rgSave', root).onclick = async () => {
    const name = $('#rgName', root).value.trim();
    if (!name) return toast('请填写区域名称', 'error');
    const regions = [...(map.regions || [])];
    const payload = { name, factionId: $('#rgFaction', root).value || null };
    if (editing) {
      const item = regions.find((x) => x.id === region.id);
      if (item) Object.assign(item, payload);
    } else {
      regions.push({ id: `rg-${Date.now().toString(36)}`, ...payload, x: r.x, y: r.y, w: r.w, h: r.h });
    }
    try {
      await saveMap(map, { regions });
      close();
      renderMap();
      toast(editing ? '区域已更新' : '区域已添加', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** 把底图读成 dataURL，并缩到 1024px 内，避免识图请求过大 */
async function mapImageDataUrl(map, maxSize = 1024) {
  const res = await fetch(`/api/projects/${state.project.id}/maps/${map.id}/image?v=${map.imageVersion || 0}`);
  if (!res.ok) throw new Error('底图读取失败，请重新上传');
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

async function analyzeMapWithAI(map, options = {}) {
  if (!map.image) return toast('请先上传地图底图', 'error');
  let input = '';
  // 上传后自动分析不弹输入框，直接用默认要求；手动按钮仍让用户补充说明
  if (!options.auto) {
    input = await new Promise((resolve) => {
      const { root, close } = openModal({
        title: 'AI 识图分析势力',
        body: `
        <div class="field"><label>分析要求（可留空）</label>
          <textarea class="textarea" id="maInput" style="min-height:80px" placeholder="例如：按山脉与河流划分三大势力的边界，并指出冲突最激烈的位置"></textarea>
        </div>
        <p class="hint">会把你上传的底图与当前势力、区域、据点一起交给模型；模型不支持图像时会退化为按文字设定分析。</p>`,
        footer: `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="maRun">开始分析</button>`
      });
      $('#maRun', root).onclick = () => {
        const v = $('#maInput', root).value.trim();
        close();
        resolve(v);
      };
    });
  }

  toast(options.auto ? '正在识别底图上的区域与势力…' : '正在读取底图并分析…');
  let imageDataUrl = '';
  try {
    imageDataUrl = await mapImageDataUrl(map);
  } catch (e) {
    toast(e.message, 'error');
    return;
  }

  const context = {
    ...projectContext(),
    map: {
      name: map.name,
      factions: (map.factions || []).map((f) => ({ name: f.name, note: f.note })),
      regions: (map.regions || []).map((r) => ({
        name: r.name,
        faction: (mapFaction(map, r.factionId) || {}).name || '未归属'
      })),
      markers: (map.markers || []).map((m) => ({
        name: m.name,
        faction: (mapFaction(map, m.factionId) || {}).name || '未归属'
      }))
    }
  };

  try {
    const payload = {
      scene: 'map_analyze',
      input: input || '请识图分析这张地图，给出势力、区域与据点的位置建议。',
      context,
      options: { images: [imageDataUrl], maxTokens: 2000 }
    };
    let data;
    try {
      data = await api('/api/ai/generate', 'POST', payload);
    } catch (e) {
      // 部分模型不支持图像输入：退化为纯文字分析，并明确告知用户
      const msg = String(e.message || '');
      if (!/image|图片|vision|400/i.test(msg)) throw e;
      toast('当前模型不接受图像输入，已改为按文字设定分析');
      data = await api('/api/ai/generate', 'POST', {
        ...payload,
        input: `${payload.input}\n\n注意：当前模型无法读取地图图像，请只基于文字设定分析。`,
        options: { maxTokens: 2000 }
      });
    }
    showMapAnalysis(map, data);
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** AI 返回的坐标统一按 0-100 百分比处理，超界直接夹紧 */
function aiPercent(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null;
}

/** 区域：x/y 必需，w/h 缺省时给一个可编辑的默认大小 */
function aiRect(item) {
  const x = aiPercent(item.x);
  const y = aiPercent(item.y);
  if (x === null || y === null) return null;
  let w = aiPercent(item.w);
  let h = aiPercent(item.h);
  w = Math.min(w === null ? 14 : w, 100 - x);
  h = Math.min(h === null ? 12 : h, 100 - y);
  if (w < 2 || h < 2) return null;
  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    w: Number(w.toFixed(2)),
    h: Number(h.toFixed(2))
  };
}

/** 据点：只需要一个点 */
function aiPoint(item) {
  const x = aiPercent(item.x);
  const y = aiPercent(item.y);
  if (x === null || y === null) return null;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

function showMapAnalysis(map, data) {
  const parsed = data.parsed || {};
  const d = parsed.data || {};
  const factions = Array.isArray(d.factions) ? d.factions.filter((f) => f && f.name) : [];
  const regions = Array.isArray(d.regions) ? d.regions.filter((r) => r && r.name && aiRect(r)) : [];
  const markers = Array.isArray(d.markers) ? d.markers.filter((m) => m && m.name && aiPoint(m)) : [];
  const conflicts = Array.isArray(d.conflicts) ? d.conflicts : [];

  const coordText = (item) => {
    const r = aiRect(item);
    return r ? `x ${r.x}% · y ${r.y}% · 宽 ${r.w}% · 高 ${r.h}%` : '';
  };
  const pointText = (item) => {
    const p = aiPoint(item);
    return p ? `x ${p.x}% · y ${p.y}%` : '';
  };

  const { root, close } = openModal({
    title: 'AI 识图结果（勾选后应用）',
    wide: true,
    body: `
      ${data.parseError ? `<p class="hint" style="color:#dc2626">${h(data.parseError)}</p>` : ''}
      <div class="ai-result-text">${h(parsed.content || data.raw || '（无内容）')}</div>
      ${
        factions.length
          ? `<h4 class="map-ai-title">势力（${factions.length}）</h4>
             <div class="list-check" id="maFactions">
               ${factions
                 .map(
                   (f, i) => `<label class="check-item">
                     <input type="checkbox" data-fac="${i}" checked />
                     <span class="dot" style="background:${h(f.color || '#3b82f6')}"></span>
                     <span class="t">${h(f.name)}</span>
                     <span class="s">${h(f.area || '')}${f.reason ? ' · ' + h(f.reason) : ''}</span>
                   </label>`
                 )
                 .join('')}
             </div>`
          : '<p class="hint">模型没有给出可用的势力建议。</p>'
      }
      ${
        regions.length
          ? `<h4 class="map-ai-title">区域（${regions.length}，会画在地图上）</h4>
             <div class="list-check" id="maRegions">
               ${regions
                 .map(
                   (r, i) => `<label class="check-item">
                     <input type="checkbox" data-region="${i}" checked />
                     <span class="t">${h(r.name)}</span>
                     <span class="s">${h(r.faction || '未归属')} · ${h(coordText(r))}${r.reason ? ' · ' + h(r.reason) : ''}</span>
                   </label>`
                 )
                 .join('')}
             </div>`
          : '<p class="hint">模型没有返回区域坐标，可手动框选区域。</p>'
      }
      ${
        markers.length
          ? `<h4 class="map-ai-title">据点（${markers.length}）</h4>
             <div class="list-check" id="maMarkers">
               ${markers
                 .map(
                   (m, i) => `<label class="check-item">
                     <input type="checkbox" data-marker-ai="${i}" checked />
                     <span class="t">${h(m.name)}</span>
                     <span class="s">${h(m.faction || '未归属')} · ${h(pointText(m))}${m.reason ? ' · ' + h(m.reason) : ''}</span>
                   </label>`
                 )
                 .join('')}
             </div>`
          : '<p class="hint">模型没有返回据点坐标，可手动添加据点。</p>'
      }
      ${
        conflicts.length
          ? `<h4 class="map-ai-title">冲突点</h4>
             <ul class="ai-conflicts">${conflicts
               .map((c) => `<li>${h((c.between || []).join(' × '))}：${h(c.reason || '')}</li>`)
               .join('')}</ul>`
          : ''
      }
      <label class="check-item map-ai-sync">
        <input type="checkbox" id="maSyncWorld" checked />
        <span class="t">同步到世界观</span>
        <span class="s">为勾选的势力 / 区域 / 据点生成条目（重名跳过）</span>
      </label>`,
    footer: `<button class="btn" data-close>关闭</button>
      <button class="btn btn-primary" id="maApply">应用勾选结果</button>`
  });

  $('#maApply', root).onclick = async () => {
    const pickedFactions = $$('#maFactions input:checked', root).map((el) => factions[Number(el.dataset.fac)]).filter(Boolean);
    const pickedRegions = $$('#maRegions input:checked', root).map((el) => regions[Number(el.dataset.region)]).filter(Boolean);
    const pickedMarkers = $$('#maMarkers input:checked', root).map((el) => markers[Number(el.dataset.markerAi)]).filter(Boolean);
    const syncWorld = $('#maSyncWorld', root).checked;
    try {
      // 先合并势力，区域与据点再按名称映射到势力 ID
      const factionsArr = [...(map.factions || [])];
      const idByName = new Map(factionsArr.map((f) => [f.name, f.id]));
      pickedFactions.forEach((f, i) => {
        const exist = factionsArr.find((x) => x.name === f.name);
        if (exist) {
          if (f.color) exist.color = f.color;
          return;
        }
        const id = `fac-${Date.now().toString(36)}-${i}`;
        factionsArr.push({
          id,
          name: f.name,
          color: f.color || MAP_FACTION_COLORS[factionsArr.length % MAP_FACTION_COLORS.length],
          note: f.reason || f.area || ''
        });
        idByName.set(f.name, id);
      });

      const regionsArr = [...(map.regions || [])];
      pickedRegions.forEach((r, i) => {
        const rect = aiRect(r);
        if (!rect) return;
        const factionId = idByName.get(r.faction) || null;
        const exist = regionsArr.find((x) => x.name === r.name);
        if (exist) Object.assign(exist, { factionId, ...rect });
        else regionsArr.push({ id: `rg-ai-${Date.now().toString(36)}-${i}`, name: r.name, factionId, ...rect });
      });

      const markersArr = [...(map.markers || [])];
      pickedMarkers.forEach((m, i) => {
        const p = aiPoint(m);
        if (!p) return;
        const factionId = idByName.get(m.faction) || null;
        const exist = markersArr.find((x) => x.name === m.name);
        if (exist) Object.assign(exist, { factionId, ...p });
        else markersArr.push({ id: `mk-ai-${Date.now().toString(36)}-${i}`, name: m.name, factionId, note: m.reason || '', ...p });
      });

      await saveMap(map, {
        factions: factionsArr,
        regions: regionsArr,
        markers: markersArr,
        analysis: (parsed.content || data.raw || '').slice(0, 20000)
      });

      let worldCount = 0;
      if (syncWorld) {
        worldCount = await syncMapAnalysisToWorld(map, {
          factions: pickedFactions,
          regions: pickedRegions,
          markers: pickedMarkers
        });
      }

      close();
      renderMap();
      const summary = `已应用：势力 ${pickedFactions.length}、区域 ${pickedRegions.length}、据点 ${pickedMarkers.length}`;
      toast(worldCount ? `${summary}；同步世界观 ${worldCount} 条` : summary, 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}

/** 把识图结果写成世界观条目：势力归「势力」，区域/据点归「地理」，重名跳过 */
async function syncMapAnalysisToWorld(map, picked) {
  const existing = new Set((state.project.world || []).map((w) => w.name));
  const baseTags = ['地图', 'AI识图', map.name].filter(Boolean);
  const entries = [];
  const push = (name, category, description, tags) => {
    if (!name || existing.has(name)) return;
    existing.add(name);
    entries.push({ name, category, description, tags });
  };

  (picked.factions || []).forEach((f) => {
    const desc = [f.area ? `区域：${f.area}` : '', f.reason || `来自地图「${map.name}」的识图结果`]
      .filter(Boolean)
      .join('；');
    push(f.name, '势力', desc, baseTags.concat('势力'));
  });
  (picked.regions || []).forEach((r) => {
    const rect = aiRect(r);
    const desc = [
      r.faction ? `所属势力：${r.faction}` : '未归属势力',
      rect ? `位置约在 x ${rect.x}% / y ${rect.y}%，宽 ${rect.w}%、高 ${rect.h}%` : '',
      r.reason || ''
    ]
      .filter(Boolean)
      .join('；');
    push(r.name, '地理', desc, baseTags.concat('区域'));
  });
  (picked.markers || []).forEach((m) => {
    const p = aiPoint(m);
    const desc = [
      m.faction ? `所属势力：${m.faction}` : '未归属势力',
      p ? `坐标约 x ${p.x}% / y ${p.y}%` : '',
      m.reason || ''
    ]
      .filter(Boolean)
      .join('；');
    push(m.name, '地理', desc, baseTags.concat('据点'));
  });

  if (!entries.length) return 0;
  // 世界观可能已有上千条，分批写入，避免单次请求过大
  for (let i = 0; i < entries.length; i += 300) {
    await api(`/api/projects/${state.project.id}/world/batch`, 'POST', {
      entries: entries.slice(i, i + 300)
    });
  }
  const fresh = await api(`/api/projects/${state.project.id}`);
  if (fresh && Array.isArray(fresh.world)) state.project.world = fresh.world;
  return entries.length;
}
