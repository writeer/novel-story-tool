/* ============================================================
 * AI 助手抽屉：多能力聊天
 * 能力：剧情问答 / 使用说明 / 改写正文 / 查找错别字 / 分析地图
 * 依赖 app.js 的全局工具（state、api、streamGenerate、projectContext、h、$、$$、toast）
 * ============================================================ */

const ASSISTANT_MODES = [
  { id: 'qa', label: '剧情问答' },
  { id: 'help', label: '使用说明' },
  { id: 'revise', label: '改正文' },
  { id: 'proof', label: '查错别字' },
  { id: 'map', label: '分析地图' }
];

// 只有对话型能力需要跨会话记忆；校对/改写/地图属于一次性任务，记录摘要反而浪费上下文
const ASSISTANT_MEMORY_MODES = ['qa', 'help'];
const ASSISTANT_MEMORY_LIMIT = 3;

const ASSISTANT_SUGGESTIONS = {
  qa: [
    '帮我梳理当前主线的三个主要矛盾',
    '主角和反派的目标冲突在哪里',
    '哪些伏笔还没有回收',
    '把主角的性格改得更克制一些'
  ],
  help: [
    '怎么新建分卷和章节',
    '人物小传在哪里写',
    '大纲导图怎么编辑节点',
    '作品数据存在哪里，怎么导出'
  ],
  revise: ['让对话更口语', '加强冲突张力', '删减冗余描写', '保持情节，只改文风'],
  proof: ['只找错别字和标点', '同时检查病句和重复用词', '指出用词不当的地方'],
  map: ['按山脉和河流划分势力边界', '找出最容易发生冲突的区域', '分析现有势力分布是否合理']
};

const ASSISTANT_EMPTY = {
  qa: '基于当前作品的人物、关系、世界观、大纲与章节回答问题；也可以直接让助手新增或修改角色、大纲、章节。查询会自动执行，改动会先变成清单，勾选确认后才写入。拿不准的地方，AI 会直接说「现有设定没有提到」，不会编造。',
  help: '这里回答工具本身怎么用：某个按钮在哪、某个功能怎么操作、完整流程是什么。',
  revise: '先在下方选择章节，再用一句话说明怎么改。AI 返回改写后的完整正文，点「写回章节」并确认后才会替换原稿。',
  proof: '选择章节，或把要校对的文字直接粘贴到输入框。AI 会逐条列出错别字、标点与病句，不会擅自改写全文。',
  map: '选择一张已上传底图的地图，AI 会结合现有势力、区域与据点做识图分析；模型不支持图像时会退化为按文字设定分析。'
};

const ASSISTANT_PLACEHOLDER = {
  qa: '问剧情问题，或直接让助手改角色/大纲，例如：把老周改成重要配角',
  help: '例如：怎么新建分卷？人物小传在哪里写？',
  revise: '说明怎么改，例如：把这段改成两人正面摊牌，保留原有信息',
  proof: '可补充要求，例如：只找错别字和标点；也可以直接粘贴文本校对',
  map: '可选分析要求，例如：按山脉与河流划分势力边界'
};

const assistantState = {
  open: false,
  mode: 'qa',
  // 同一时刻只允许一个生成，避免并发把上下文搅乱
  busy: false,
  projectId: null,
  chapterId: null,
  mapId: null,
  seq: 0,
  // 每种能力独立线程：校对/改写产生的长文不会污染剧情问答的上下文
  threads: { qa: [], help: [], revise: [], proof: [], map: [] },
  // 对话型能力的跨会话记忆：每个作品最多保留 3 条讨论摘要
  projectName: '',
  memory: { qa: [], help: [] },
  // 已摘要到第几条消息，避免同一段讨论被重复总结
  summarizedUpTo: { qa: 0, help: 0 },
  // 正在生成摘要的模式，防止关闭抽屉与清空同时触发两次
  summarizing: {}
};

/** 极简 Markdown 渲染：标题、列表、粗体、行内代码，够聊天用即可 */
function liteMarkdown(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  let inList = false;
  const inline = (s) =>
    h(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`(.+?)`/g, '<code>$1</code>');

  lines.forEach((line) => {
    const t = line.trim();
    if (/^[-*]\s+/.test(t)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inline(t.replace(/^[-*]\s+/, ''))}</li>`);
      return;
    }
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (/^#{1,4}\s+/.test(t)) out.push(`<h4>${inline(t.replace(/^#{1,4}\s+/, ''))}</h4>`);
    else if (t) out.push(`<p>${inline(t)}</p>`);
  });
  if (inList) out.push('</ul>');
  return out.join('');
}

/* ------------------------------ 抽屉骨架 ------------------------------ */

function buildAssistant() {
  const el = $('#aiDrawer');
  if (!el) return;
  el.innerHTML = `
    <div class="drawer-head">
      <div class="drawer-title">
        <span>AI 助手</span>
        <em>${state.project ? h(state.project.name) : ''}</em>
      </div>
      <button class="drawer-close" id="drawerClose">×</button>
    </div>
    <div class="drawer-modes">
      ${ASSISTANT_MODES.map(
        (m) => `<button class="drawer-tab ${assistantState.mode === m.id ? 'active' : ''}" data-amode="${m.id}">${m.label}</button>`
      ).join('')}
    </div>
    <div class="drawer-body" id="drawerBody"></div>`;

  $$('[data-amode]', el).forEach((b) => {
    b.onclick = () => {
      assistantState.mode = b.dataset.amode;
      $$('[data-amode]', el).forEach((x) => x.classList.toggle('active', x.dataset.amode === assistantState.mode));
      renderAssistantMode();
    };
  });
  $('#drawerClose').onclick = () => Assistant.close();
  renderAssistantMode();
}

function currentThread() {
  return assistantState.threads[assistantState.mode] || [];
}

/* ------------------------------ 讨论记忆 ------------------------------ */

function assistantMemoryKey(projectId, mode) {
  return `assistantMemory:${projectId}:${mode}`;
}

/** 读取某个作品在某个能力下最近的讨论摘要（最多 3 条） */
function readAssistantMemory(projectId, mode) {
  if (!projectId) return [];
  try {
    const list = JSON.parse(localStorage.getItem(assistantMemoryKey(projectId, mode)) || '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((m) => m && typeof m.text === 'string' && m.text.trim())
      .slice(0, ASSISTANT_MEMORY_LIMIT);
  } catch (e) {
    // 数据损坏时按没有记录处理，不能影响对话本身
    return [];
  }
}

function loadAssistantMemory(projectId) {
  const out = {};
  ASSISTANT_MEMORY_MODES.forEach((mode) => {
    out[mode] = readAssistantMemory(projectId, mode);
  });
  return out;
}

function saveAssistantMemory(mode) {
  const pid = assistantState.projectId;
  if (!pid) return;
  try {
    localStorage.setItem(
      assistantMemoryKey(pid, mode),
      JSON.stringify((assistantState.memory[mode] || []).slice(0, ASSISTANT_MEMORY_LIMIT))
    );
  } catch (e) {
    // 隐私模式下写不进去，只是失去跨刷新记忆，不影响当前对话
  }
}

function assistantThreadKey(projectId, mode) {
  return `assistantThread:${projectId}:${mode}`;
}

/**
 * 额外保存最近 30 条对话原文。
 * 摘要只在关闭/清空/累积到一定轮数时生成；如果作者直接刷新页面，
 * 靠这份原文也能恢复近期上下文，不会一刷新就完全不记得上一轮。
 */
function saveAssistantThread(mode) {
  if (!ASSISTANT_MEMORY_MODES.includes(mode)) return;
  const pid = assistantState.projectId;
  if (!pid) return;
  const list = (assistantState.threads[mode] || [])
    .filter((m) => m.text && !m.pending)
    .slice(-30)
    .map((m) => ({
      id: m.id,
      role: m.role,
      text: String(m.text).slice(0, 6000),
      revised: m.revised || '',
      chapterId: m.chapterId || ''
    }));
  try {
    localStorage.setItem(
      assistantThreadKey(pid, mode),
      JSON.stringify({ list, summarizedUpTo: assistantState.summarizedUpTo[mode] || 0 })
    );
  } catch (e) {
    // 超出 localStorage 配额时放弃原文缓存，摘要仍然可用
  }
}

function readAssistantThread(projectId, mode) {  if (!projectId) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(assistantThreadKey(projectId, mode)) || 'null');
    if (!raw || !Array.isArray(raw.list)) return null;
    const filtered = raw.list.filter(
      (m) => m && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string' && m.text.trim()
    );
    const list = filtered.slice(-30);
    if (!list.length) return null;
    // 只保留最近 30 条时，摘要游标也要同步减去被丢掉的开头消息
    const dropped = filtered.length - list.length;
    return {
      list,
      summarizedUpTo: Math.max(0, Math.min(list.length, (Number(raw.summarizedUpTo) || 0) - dropped))
    };
  } catch (e) {
    return null;
  }
}

/**
 * 剧情问答与系统操作合并后的一次性迁移：
 * 如果旧版本只在「系统操作」里留下摘要或对话，而剧情问答还是空的，就并入剧情问答。
 */
function migrateLegacyOpsMemory(projectId) {
  if (!projectId) return;
  try {
    if (!readAssistantMemory(projectId, 'qa').length) {
      const old = readAssistantMemory(projectId, 'ops');
      if (old.length) localStorage.setItem(assistantMemoryKey(projectId, 'qa'), JSON.stringify(old));
    }
    if (!readAssistantThread(projectId, 'qa')) {
      const oldThread = readAssistantThread(projectId, 'ops');
      if (oldThread) {
        localStorage.setItem(
          assistantThreadKey(projectId, 'qa'),
          JSON.stringify({ list: oldThread.list, summarizedUpTo: oldThread.summarizedUpTo })
        );
      }
    }
  } catch (e) {
    // 迁移失败不影响正常对话
  }
}

/** 抽屉顶部的「最近讨论记录」，默认折叠，不挤占消息区 */
function assistantMemoryHtml(mode) {
  if (!ASSISTANT_MEMORY_MODES.includes(mode)) return '';
  const list = assistantState.memory[mode] || [];
  const thread = assistantState.threads[mode] || [];
  const from = assistantState.summarizedUpTo[mode] || 0;
  const pending = thread.slice(from).filter((m) => !m.pending && m.text).length;
  // 没有任何摘要、也没有可记录的对话时不占位置
  if (!list.length && pending < 2) return '';
  const tip = pending >= 2 ? ' · 本次讨论尚未记录' : '';
  return `<div class="qa-memory">
    <div class="qa-memory-head">
      <span>最近讨论记录（${list.length}/${ASSISTANT_MEMORY_LIMIT}）${tip}</span>
      ${pending >= 2 ? '<button class="btn btn-sm" data-memory-save="1">记录本次讨论</button>' : ''}
    </div>
    ${
      list.length
        ? `<details class="qa-memory-details">
            <summary>查看已记录的摘要</summary>
            <div class="qa-memory-list">
              ${list
                .map(
                  (m) => `<div class="qa-memory-item">
                    <div class="qa-memory-time">${h(m.at || '')}</div>
                    <div class="qa-memory-text">${liteMarkdown(m.text)}</div>
                  </div>`
                )
                .join('')}
            </div>
          </details>`
        : '<div class="qa-memory-empty">还没有已保存的摘要。</div>'
    }
  </div>`;
}

function bindAssistantMemorySave() {
  const btn = $('#qaMemory [data-memory-save]');
  if (btn) {
    btn.onclick = () => summarizeAssistantDiscussion(assistantState.mode, { notify: true });
  }
}

function refreshAssistantMemory() {
  const box = $('#qaMemory');
  if (!box) return;
  box.innerHTML = assistantMemoryHtml(assistantState.mode);
  bindAssistantMemorySave();
}

/**
 * 把当前对话中尚未记录的部分压缩成一条摘要，最多保留最近 3 条。
 * 关闭抽屉、清空对话、切换作品时触发；失败静默，不打断正常对话。
 */
async function summarizeAssistantDiscussion(mode, opts = {}) {
  if (!ASSISTANT_MEMORY_MODES.includes(mode)) return;
  if (!state.aiConfig.ready || assistantState.busy || assistantState.summarizing[mode]) return;
  const thread = assistantState.threads[mode] || [];
  const from = assistantState.summarizedUpTo[mode] || 0;
  const pending = thread.slice(from).filter((m) => !m.pending && m.text);
  // 至少一轮完整问答才值得记录，避免把一句寒暄也存成摘要
  if (pending.length < 2) return;

  const pid = assistantState.projectId;
  const projectName = assistantState.projectName || '当前作品';
  const input = `作品：${projectName}\n能力：${mode === 'help' ? '使用说明' : '剧情问答'}\n\n${pending
    .map((m) => `${m.role === 'user' ? '作者' : 'AI'}：${m.text}`)
    .join('\n\n')}`;

  assistantState.summarizing[mode] = true;
  try {
    const data = await api('/api/ai/generate', 'POST', {
      scene: 'discussion_summary',
      input,
      context: '',
      options: { plainText: true, temperature: 0.3, maxTokens: 700 }
    });
    const text = String((data.parsed && data.parsed.content) || data.raw || '').trim();
    if (!text) return;
    const entry = {
      at: new Date().toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      }),
      text
    };

    if (assistantState.projectId === pid) {
      assistantState.memory[mode] = [entry, ...(assistantState.memory[mode] || [])].slice(0, ASSISTANT_MEMORY_LIMIT);
      saveAssistantMemory(mode);
      if (assistantState.open && assistantState.mode === mode) refreshAssistantMemory();
      if (opts.notify) toast('已记录本次讨论摘要', 'success');
    } else if (pid) {
      // 生成期间切了作品：直接补写到原作品的历史，绝不能写进新作品
      const oldList = [entry, ...readAssistantMemory(pid, mode)].slice(0, ASSISTANT_MEMORY_LIMIT);
      try {
        localStorage.setItem(assistantMemoryKey(pid, mode), JSON.stringify(oldList));
      } catch (e) {}
    }

    // 只有线程没被清空或替换时才推进游标，否则会漏记下一段讨论
    if (assistantState.projectId === pid && assistantState.threads[mode] === thread) {
      assistantState.summarizedUpTo[mode] = thread.length;
      saveAssistantThread(mode);
      // 摘要写入时游标还没推进，这里再刷新一次，去掉「本次讨论尚未记录」提示
      if (assistantState.open && assistantState.mode === mode) refreshAssistantMemory();
    }
  } catch (e) {
    // 摘要失败不提示：下次结束讨论时会再次尝试
  } finally {
    assistantState.summarizing[mode] = false;
  }
}

/** 累积到 3 轮（6 条消息）仍未记录时自动摘要，避免长对话刷新后只记得最近几轮 */
function maybeSummarizeAssistantDiscussion(mode) {
  const thread = assistantState.threads[mode] || [];
  const from = assistantState.summarizedUpTo[mode] || 0;
  const pending = thread.slice(from).filter((m) => !m.pending && m.text);
  if (pending.length >= 6) summarizeAssistantDiscussion(mode);
}

/** 章节/地图选择在项目数据变化后可能失效，渲染前统一校正 */
function normalizeAssistantTargets() {
  const chapters = state.project.chapters || [];
  if (assistantState.chapterId === null) {
    const first = [...chapters].sort((a, b) => (a.chapter || 0) - (b.chapter || 0))[0];
    assistantState.chapterId = first ? first.id : '';
  } else if (assistantState.chapterId && !chapters.some((c) => c.id === assistantState.chapterId)) {
    const first = [...chapters].sort((a, b) => (a.chapter || 0) - (b.chapter || 0))[0];
    assistantState.chapterId = first ? first.id : '';
  }
  const maps = (state.project.maps || []).filter((m) => m.image);
  if (!assistantState.mapId || !maps.some((m) => m.id === assistantState.mapId)) {
    assistantState.mapId = maps[0] ? maps[0].id : '';
  }
}

function currentAssistantChapter() {
  return (state.project.chapters || []).find((c) => c.id === assistantState.chapterId) || null;
}

function currentAssistantMap() {
  return (state.project.maps || []).find((m) => m.id === assistantState.mapId && m.image) || null;
}

function assistantChapterOptions() {
  return (state.project.chapters || [])
    .slice()
    .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
    .map(
      (c) =>
        `<option value="${c.id}" ${assistantState.chapterId === c.id ? 'selected' : ''}>第 ${c.chapter || '?'} 章 · ${h(c.title)}</option>`
    )
    .join('');
}

function assistantMapOptions() {
  return (state.project.maps || [])
    .filter((m) => m.image)
    .map(
      (m) => `<option value="${m.id}" ${assistantState.mapId === m.id ? 'selected' : ''}>${h(m.name)}</option>`
    )
    .join('');
}

function assistantModeBarHtml(mode) {
  if (mode === 'qa') {
    return `
      <div class="drawer-modebar">
        <label>助手</label>
        <button class="btn btn-sm" id="asTools">工具与索引</button>
        <span class="hint" style="margin:0">可问答，也可改角色/大纲；改动需勾选确认</span>
      </div>`;
  }
  if (mode === 'revise' || mode === 'proof') {
    const noChapter = !(state.project.chapters || []).length;
    const manualOption = mode === 'proof' ? '<option value="">输入框中的文本</option>' : '';
    return `
      <div class="drawer-modebar">
        <label>${mode === 'proof' ? '校对对象' : '修改章节'}</label>
        <select class="select" id="asChapter" ${noChapter && mode === 'revise' ? 'disabled' : ''}>
          ${manualOption}${assistantChapterOptions()}
        </select>
      </div>
      ${noChapter ? '<p class="hint" style="margin:0">还没有章节，可到「写作」页创建，或把文本粘贴到输入框校对。</p>' : ''}`;
  }
  if (mode === 'map') {
    // 只列有底图的地图：没有底图时模型无从识图，提前说明比发送后报错更好
    const maps = (state.project.maps || []).filter((m) => m.image);
    if (!maps.length) {
      return '<div class="drawer-modebar"><label>分析地图</label><span class="hint">还没有上传底图的地图，先到「地图」页上传底图</span></div>';
    }
    return `
      <div class="drawer-modebar">
        <label>分析地图</label>
        <select class="select" id="asMap">${assistantMapOptions()}</select>
      </div>`;
  }
  return '';
}

/* ------------------------------ 渲染 ------------------------------ */

function renderAssistantMode() {
  const body = $('#drawerBody');
  if (!body) return;
  normalizeAssistantTargets();
  const mode = assistantState.mode;
  body.innerHTML = `
    ${assistantModeBarHtml(mode)}
    <div id="qaMemory">${assistantMemoryHtml(mode)}</div>
    <div class="qa-messages" id="qaMessages"></div>
    <div class="qa-suggest" id="qaSuggest">
      ${ASSISTANT_SUGGESTIONS[mode].map((s) => `<button class="chip" data-qa-suggest="${h(s)}">${h(s)}</button>`).join('')}
    </div>
    <div class="qa-input">
      <textarea class="textarea" id="qaInput" rows="3" placeholder="${h(ASSISTANT_PLACEHOLDER[mode])}"></textarea>
      <div class="qa-actions">
        <span class="hint" id="qaStatus"></span>
        <button class="btn btn-sm" id="qaClear">清空</button>
        <button class="btn btn-sm btn-primary" id="qaSend">发送</button>
      </div>
    </div>`;

  const chapterSelect = $('#asChapter');
  if (chapterSelect) {
    chapterSelect.onchange = () => {
      assistantState.chapterId = chapterSelect.value;
    };
  }
  if (mode === 'qa') {
    const toolsBtn = $('#asTools');
    if (toolsBtn) toolsBtn.onclick = () => openAgentTools();
  }
  const mapSelect = $('#asMap');
  if (mapSelect) {
    mapSelect.onchange = () => {
      assistantState.mapId = mapSelect.value;
    };
  }

  renderAssistantMessages();
  bindAssistantMemorySave();

  $$('#qaSuggest .chip').forEach((b) => {
    b.onclick = () => {
      const input = $('#qaInput');
      if (!input) return;
      input.value = b.dataset.qaSuggest;
      input.focus();
    };
  });
  $('#qaClear').onclick = () => {
    // 清空即视为本次讨论结束，先把这段对话记成摘要
    summarizeAssistantDiscussion(mode, { notify: true });
    assistantState.threads[mode] = [];
    assistantState.summarizedUpTo[mode] = 0;
    saveAssistantThread(mode);
    renderAssistantMessages();
    refreshAssistantMemory();
  };
  $('#qaSend').onclick = () => sendAssistantMessage();
  $('#qaInput').addEventListener('keydown', (e) => {
    // Enter 发送，Shift+Enter 换行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAssistantMessage();
    }
  });
  $('#qaInput').focus();
}

function renderAssistantMessages() {
  const box = $('#qaMessages');
  if (!box) return;
  const mode = assistantState.mode;
  const thread = currentThread();
  if (!thread.length) {
    box.innerHTML = `<div class="qa-empty">${ASSISTANT_EMPTY[mode]}</div>`;
    return;
  }
  box.innerHTML = thread
    .map((m) => {
      if (m.role === 'user') {
        return `<div class="qa-msg user"><div class="bubble">${h(m.text)}</div></div>`;
      }
      const bubble =
        m.pending && !m.text ? '<span class="dots">思考中…</span>' : liteMarkdown(m.text);
      let actions = '';
      if (m.revised) {
        actions = `<div class="msg-actions">
             <button class="btn btn-sm" data-msg-copy="${m.id}">复制结果</button>
             <button class="btn btn-sm btn-primary" data-msg-apply="${m.id}">写回章节</button>
           </div>`;
      } else if (m.proposals && m.proposals.length) {
        actions = `<div class="msg-actions">
             <button class="btn btn-sm btn-primary" data-msg-props="${m.id}">查看操作（${m.proposals.length}）</button>
           </div>`;
      } else if (m.chapterId) {
        // 查错别字结果：可跳到写作页并对该章执行行内标记
        actions = `<div class="msg-actions">
             <button class="btn btn-sm" data-msg-typo="${m.id}">标记错别字</button>
           </div>`;
      }
      return `<div class="qa-msg ai"><div class="ai-block"><div class="bubble">${bubble}</div>${actions}</div></div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;

  $$('[data-msg-props]', box).forEach((b) => {
    b.onclick = () => {
      const msg = currentThread().find((m) => String(m.id) === b.dataset.msgProps);
      if (msg && msg.proposals && msg.proposals.length) openAgentProposals(msg);
    };
  });
  $$('[data-msg-typo]', box).forEach((b) => {
    b.onclick = async () => {
      const msg = currentThread().find((m) => String(m.id) === b.dataset.msgTypo);
      const ch = msg && (state.project.chapters || []).find((c) => c.id === msg.chapterId);
      if (!ch) return toast('章节不存在，可能已被删除', 'error');
      if (state.view !== 'writing') switchView('writing');
      await selectChapter(ch.id);
      scanChapterTypos(ch);
    };
  });

  $$('[data-msg-copy]', box).forEach((b) => {
    b.onclick = async () => {
      const msg = currentThread().find((m) => String(m.id) === b.dataset.msgCopy);
      if (!msg || !msg.revised) return toast('这条结果没有可复制的正文', 'error');
      try {
        await navigator.clipboard.writeText(msg.revised);
        toast('已复制改写结果', 'success');
      } catch (e) {
        toast('复制失败，请手动选中复制', 'error');
      }
    };
  });
  $$('[data-msg-apply]', box).forEach((b) => {
    b.onclick = () => applyAssistantRevision(b.dataset.msgApply);
  });
}

/* ------------------------------ 发送与生成 ------------------------------ */

/** 只带最近几轮问答，避免把整段章节正文重复塞进上下文 */
function buildAssistantHistory(thread) {
  return thread
    .filter((m) => !m.pending && m.text && (m.role === 'user' || m.role === 'ai'))
    .slice(-6)
    .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
}

/** 剧情问答与系统操作共用同一套对话：只带最近几轮纯文本，工具轨迹由服务端在本次请求内维护 */
function buildAgentMessages(thread, current) {
  const history = thread
    .filter((m) => !m.pending && m.text && (m.role === 'user' || m.role === 'ai'))
    .slice(-6)
    .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
  history.push({ role: 'user', content: current });
  return history;
}

/** 对话型能力的上下文：作品设定 + 最近几次讨论摘要 */
function assistantContext() {
  const base = projectContext() || {};
  const mode = assistantState.mode;
  if (!ASSISTANT_MEMORY_MODES.includes(mode)) return base;
  const list = assistantState.memory[mode] || [];
  if (!list.length) return base;
  return {
    ...base,
    discussionSummaries: list.map((m) => ({ date: m.at || '', summary: m.text }))
  };
}

function mapAssistantContext(map) {
  const facName = (id) => {
    const f = (map.factions || []).find((x) => x.id === id);
    return f ? f.name : '未归属';
  };
  return {
    ...projectContext(),
    map: {
      name: map.name,
      factions: (map.factions || []).map((f) => ({ name: f.name, note: f.note })),
      regions: (map.regions || []).map((r) => ({ name: r.name, faction: facName(r.factionId) })),
      markers: (map.markers || []).map((m) => ({ name: m.name, faction: facName(m.factionId) }))
    }
  };
}

function setAssistantBusy(on, statusText) {
  assistantState.busy = on;
  const status = $('#qaStatus');
  if (status) status.textContent = on ? statusText || '生成中…' : '';
  const send = $('#qaSend');
  if (send) send.disabled = on;
}

async function sendAssistantMessage() {
  if (assistantState.busy) return toast('上一轮还在生成，请稍候', 'error');
  const inputEl = $('#qaInput');
  if (!inputEl) return;
  const text = inputEl.value.trim();
  const mode = assistantState.mode;
  const thread = currentThread();

  let task;
  if (mode === 'qa') {
    if (!text) return toast('请输入剧情问题或操作要求', 'error');
    task = {
      agent: true,
      display: text,
      messages: buildAgentMessages(thread, text),
      fallbackHistory: buildAssistantHistory(thread)
    };
  } else if (mode === 'revise') {
    const ch = currentAssistantChapter();
    if (!ch) return toast('当前作品还没有章节，先到「写作」页创建', 'error');
    if (!(ch.content || '').trim()) return toast('该章节还没有正文', 'error');
    if (!text) return toast('请填写修改要求，例如：让对话更口语', 'error');
    task = {
      scene: 'plot_revise',
      input: `修改要求：${text}\n\n原文：\n${ch.content}`,
      options: { temperature: 0.5, maxTokens: 6000 },
      display: text,
      chapterId: ch.id
    };
  } else if (mode === 'proof') {
    const ch = currentAssistantChapter();
    if (ch) {
      if (!(ch.content || '').trim()) return toast('该章节还没有正文', 'error');
      task = {
        scene: 'proofread',
        input: `校对目标：第 ${ch.chapter || '?'} 章《${ch.title}》\n校对要求：${text || '检查错别字、同音字、标点与明显病句'}\n\n原文：\n${ch.content}`,
        options: { plainText: true, temperature: 0.3, maxTokens: 3000 },
        display: `校对第 ${ch.chapter || '?'} 章《${ch.title}》${text ? `：${text}` : ''}`,
        chapterId: ch.id
      };
    } else {
      if (text.length < 10) return toast('请选择章节，或把要校对的文本粘贴到输入框', 'error');
      task = {
        scene: 'proofread',
        input: text,
        options: { plainText: true, temperature: 0.3, maxTokens: 3000 },
        display: `校对文本（${text.length} 字）`
      };
    }
  } else if (mode === 'map') {
    const map = currentAssistantMap();
    if (!map) return toast('先到「地图」页新建地图并上传底图', 'error');
    task = {
      scene: 'map_analyze',
      input: text || '请分析这张地图的地理格局，给出势力分配建议。',
      options: { maxTokens: 2000 },
      display: text || '分析当前地图的势力格局',
      map
    };
  } else {
    // 只剩使用说明
    if (!text) return toast('请描述你想了解的操作', 'error');
    task = {
      scene: 'app_help',
      input: text,
      options: { plainText: true, temperature: 0.3, maxTokens: 1600 },
      display: text,
      history: buildAssistantHistory(thread)
    };
  }

  inputEl.value = '';
  thread.push({ role: 'user', text: task.display });
  const answer = { id: ++assistantState.seq, role: 'ai', text: '', pending: true, chapterId: task.chapterId || '' };
  thread.push(answer);
  renderAssistantMessages();
  setAssistantBusy(true);

  try {
    if (task.agent) {
      setAssistantBusy(true, '分析中…');
      try {
        const data = await api('/api/ai/agent', 'POST', {
          projectId: state.project.id,
          messages: task.messages,
          summaries: (assistantState.memory.qa || []).map((m) => ({ date: m.at || '', summary: m.text }))
        });
        answer.pending = false;
        answer.text = data.reply || '（模型没有返回内容）';
        if (Array.isArray(data.proposals) && data.proposals.length) answer.proposals = data.proposals;
      } catch (e) {
        // 模型不支持 tools 时退回普通剧情问答，保证基础问答仍可用
        if (!/不支持函数调用|tools|tool_choice|function.?call/i.test(e.message || '')) throw e;
        toast('当前模型不支持工具调用，已退回普通剧情问答');
        answer.pending = true;
        answer.text = '';
        const data = await streamGenerate(
          'plot_qa',
          task.display,
          assistantContext(),
          (delta) => {
            answer.text += delta;
            answer.pending = false;
            renderAssistantMessages();
          },
          { plainText: true, temperature: 0.6, maxTokens: 1600, history: task.fallbackHistory }
        );
        answer.pending = false;
        if (data.parsed && data.parsed.content) answer.text = data.parsed.content;
        if (!answer.text.trim()) answer.text = data.raw || '（模型没有返回内容）';
      }
    } else if (task.scene === 'plot_revise') {
      // 结构化输出不走流式，避免把半截 JSON 展示给作者
      setAssistantBusy(true, '改写中…');
      const data = await api('/api/ai/generate', 'POST', {
        scene: task.scene,
        input: task.input,
        context: projectContext(),
        options: task.options
      });
      const parsed = data.parsed || {};
      const d = parsed.data || {};
      answer.pending = false;
      answer.revised = d.text || '';
      if (!answer.revised) {
        answer.text = data.parseError
          ? `没有取到可写回的正文：${data.parseError}`
          : parsed.content || data.raw || '（模型没有返回内容）';
      } else {
        const notes = Array.isArray(d.notes) && d.notes.length ? `\n\n**改动点**\n${d.notes.map((n) => `- ${n}`).join('\n')}` : '';
        answer.text = `${parsed.content || '已生成改写结果。'}${notes}`;
      }
    } else if (task.scene === 'map_analyze') {
      setAssistantBusy(true, '读取底图并分析…');
      const imageDataUrl = await mapImageDataUrl(task.map);
      const payload = {
        scene: task.scene,
        input: task.input,
        context: mapAssistantContext(task.map),
        options: { ...task.options, images: [imageDataUrl] }
      };
      let data;
      try {
        data = await api('/api/ai/generate', 'POST', payload);
      } catch (e) {
        // 部分模型不支持图像输入：退化为纯文字分析，并明确告知作者
        const msg = String(e.message || '');
        if (!/image|图片|vision|400/i.test(msg)) throw e;
        toast('当前模型不接受图像输入，已改为按文字设定分析');
        data = await api('/api/ai/generate', 'POST', {
          ...payload,
          input: `${payload.input}\n\n注意：当前模型无法读取地图图像，请只基于文字设定分析。`,
          options: { ...task.options }
        });
      }
      const parsed = data.parsed || {};
      answer.pending = false;
      answer.text = parsed.content || data.raw || '（模型没有返回内容）';
      if (data.parseError && !parsed.content) answer.text = `${data.parseError}\n\n${data.raw || ''}`;
    } else {
      const data = await streamGenerate(
        task.scene,
        task.input,
        assistantContext(),
        (delta) => {
          answer.text += delta;
          answer.pending = false;
          renderAssistantMessages();
        },
        { ...task.options, history: task.history || [] }
      );
      // 纯文本场景不强制 JSON；若模型仍返回 JSON，就取 content 字段
      answer.pending = false;
      if (data.parsed && data.parsed.content) answer.text = data.parsed.content;
      if (!answer.text.trim()) answer.text = data.raw || '（模型没有返回内容）';
    }
  } catch (e) {
    answer.pending = false;
    answer.text = `生成失败：${e.message}`;
    toast(e.message, 'error');
  } finally {
    setAssistantBusy(false);
    // 期间可能已切模式或关闭抽屉，DOM 被替换，统一判空
    renderAssistantMessages();
    if (ASSISTANT_MEMORY_MODES.includes(mode)) {
      saveAssistantThread(mode);
      // 长对话累积到 3 轮仍未记录时自动压缩，避免刷新后只剩最近几轮
      maybeSummarizeAssistantDiscussion(mode);
      if (assistantState.open && assistantState.mode === mode) refreshAssistantMemory();
    }
    // 有操作提案时自动弹出确认清单；关闭后仍可通过消息里的「查看操作」重新打开
    if (answer.proposals && answer.proposals.length && assistantState.mode === 'qa') {
      openAgentProposals(answer);
    }
  }
}

async function applyAssistantRevision(msgId) {
  const msg = currentThread().find((m) => String(m.id) === String(msgId));
  if (!msg || !msg.revised) return toast('这条结果没有可写入的正文', 'error');
  const ch = (state.project.chapters || []).find((c) => c.id === msg.chapterId);
  if (!ch) return toast('章节不存在，可能已被删除', 'error');
  if (!(await confirmDialog(`用 AI 改写结果覆盖「第 ${ch.chapter} 章 · ${ch.title}」的正文？原正文会被替换。`, '覆盖'))) return;
  try {
    const updated = await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'PUT', {
      content: msg.revised
    });
    Object.assign(ch, updated);
    toast('已写回章节正文', 'success');
    // 写作页正在显示这一章时同步更新编辑器
    if (state.view === 'writing') {
      const editor = $('#chContent');
      const cur = typeof currentChapter === 'function' ? currentChapter() : null;
      if (editor && cur && cur.id === ch.id) {
        editor.value = ch.content;
        updateWordCount(ch.content);
        setSaveState('已保存');
      }
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ------------------------------ 系统操作：工具与提案 ------------------------------ */

const AGENT_RISK_LABELS = { high: '删除', medium: '修改', low: '只读' };
const AGENT_CHAR_FIELDS = [
  'name', 'role', 'age', 'gender', 'realm', 'personality', 'background', 'arc',
  'appearance', 'quotes', 'secrets', 'bio', 'notes', 'faction', 'factionId', 'factionPath', 'tags'
];
const AGENT_NODE_FIELDS = ['title', 'chapter', 'summary', 'detail', 'characters', 'location', 'time', 'foreshadowing', 'status'];
const AGENT_WORLD_FIELDS = ['name', 'category', 'description', 'tags', 'parent', 'parentId', 'level'];

function agentFindChar(ref) {
  const list = (state.project && state.project.characters) || [];
  return list.find((c) => c.id === ref) || list.find((c) => c.name === ref) || null;
}

function agentFindOutline(ref) {
  const list = (state.project && state.project.outlines) || [];
  return list.find((o) => o.id === ref) || list.find((o) => o.title === ref) || null;
}

function agentFindVolume(ref) {
  const list = (state.project && state.project.volumes) || [];
  return list.find((v) => v.id === ref) || list.find((v) => v.title === ref) || null;
}

function agentFindChapter(ref) {
  const list = (state.project && state.project.chapters) || [];
  const byId = list.find((c) => c.id === ref);
  if (byId) return byId;
  if (/^\d+$/.test(String(ref))) {
    const byNumber = list.filter((c) => Number(c.chapter) === Number(ref));
    if (byNumber.length === 1) return byNumber[0];
  }
  return list.find((c) => c.title === ref) || null;
}

function agentFindWorld(ref) {
  const list = (state.project && state.project.world) || [];
  return list.find((w) => w.id === ref) || list.find((w) => w.name === ref) || null;
}

function agentFindRelation(item) {
  const list = (state.project && state.project.relations) || [];
  if (item.resolved && item.resolved.relationId) {
    const byId = list.find((r) => r.id === item.resolved.relationId);
    if (byId) return byId;
  }
  const a = item.args || {};
  const from = agentFindChar(a.from);
  const to = agentFindChar(a.to);
  if (from && to) {
    return list.find(
      (r) => (r.from === from.id && r.to === to.id) || (r.from === to.id && r.to === from.id)
    ) || null;
  }
  return null;
}

function agentNodeCharacters(list) {
  return (Array.isArray(list) ? list : []).map((name) => {
    const c = agentFindChar(name);
    return c ? c.id : name;
  });
}

function agentPick(obj, fields) {
  const out = {};
  fields.forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

/** 按提案顺序调用现有接口；每一步成功后才进入下一步，失败立即抛出 */
async function executeAgentProposal(item) {
  const p = state.project;
  const base = `/api/projects/${p.id}`;
  const a = item.args || {};
  const tool = item.tool;

  if (tool === 'update_project') {
    const body = agentPick(a, ['name', 'summary', 'genre', 'coreCouple', 'lengthType', 'worldview']);
    const updated = await api(base, 'PUT', body);
    Object.assign(p, updated);
    return;
  }

  if (tool === 'create_characters') {
    const created = await api(`${base}/characters/batch`, 'POST', { characters: a.characters || [] });
    p.characters.push(...created);
    return;
  }
  if (tool === 'update_character') {
    const c = (item.resolved && item.resolved.characterId
      ? p.characters.find((x) => x.id === item.resolved.characterId)
      : null) || agentFindChar(a.character);
    if (!c) throw new Error('角色不存在或已被删除');
    const updated = await api(`${base}/characters/${c.id}`, 'PUT', agentPick(a, AGENT_CHAR_FIELDS));
    Object.assign(c, updated);
    return;
  }
  if (tool === 'delete_character') {
    const c = agentFindChar(a.character);
    if (!c) throw new Error('角色不存在或已被删除');
    await api(`${base}/characters/${c.id}`, 'DELETE');
    p.characters = p.characters.filter((x) => x.id !== c.id);
    p.relations = p.relations.filter((r) => r.from !== c.id && r.to !== c.id);
    return;
  }

  if (tool === 'create_relations') {
    const rows = (a.relations || []).map((r) => {
      const from = agentFindChar(r.from);
      const to = agentFindChar(r.to);
      if (!from || !to) throw new Error(`找不到角色「${!from ? r.from : r.to}」`);
      return {
        from: from.id,
        to: to.id,
        type: r.type || '朋友',
        description: r.description || '',
        strength: Number(r.strength) || 50
      };
    });
    const created = await api(`${base}/relations/batch`, 'POST', { relations: rows });
    p.relations.push(...created);
    return;
  }
  if (tool === 'update_relation') {
    const rel = agentFindRelation(item);
    if (!rel) throw new Error('关系不存在或已被删除');
    const body = agentPick(a, ['type', 'description', 'strength']);
    if (a.from !== undefined) {
      const c = agentFindChar(a.from);
      if (!c) throw new Error(`找不到角色「${a.from}」`);
      body.from = c.id;
    }
    if (a.to !== undefined) {
      const c = agentFindChar(a.to);
      if (!c) throw new Error(`找不到角色「${a.to}」`);
      body.to = c.id;
    }
    const updated = await api(`${base}/relations/${rel.id}`, 'PUT', body);
    Object.assign(rel, updated);
    return;
  }
  if (tool === 'delete_relation') {
    const rel = agentFindRelation(item);
    if (!rel) throw new Error('关系不存在或已被删除');
    await api(`${base}/relations/${rel.id}`, 'DELETE');
    p.relations = p.relations.filter((r) => r.id !== rel.id);
    return;
  }

  if (tool === 'create_outline') {
    const created = await api(`${base}/outlines`, 'POST', {
      type: a.type || 'custom',
      title: a.title,
      description: a.description || ''
    });
    p.outlines.push(created);
    return;
  }
  if (tool === 'update_outline') {
    const ol = agentFindOutline(a.outline);
    if (!ol) throw new Error('大纲不存在或已被删除');
    const updated = await api(`${base}/outlines/${ol.id}`, 'PUT', agentPick(a, ['type', 'title', 'description']));
    Object.assign(ol, updated);
    return;
  }
  if (tool === 'delete_outline') {
    const ol = agentFindOutline(a.outline);
    if (!ol) throw new Error('大纲不存在或已被删除');
    if (p.outlines.length <= 1) throw new Error('项目至少保留一本大纲');
    await api(`${base}/outlines/${ol.id}`, 'DELETE');
    p.outlines = p.outlines.filter((o) => o.id !== ol.id);
    return;
  }
  if (tool === 'create_outline_nodes') {
    const ol = agentFindOutline(a.outline);
    if (!ol) throw new Error(`找不到大纲「${a.outline}」`);
    const nodes = (a.nodes || []).map((n) => ({
      ...agentPick(n, AGENT_NODE_FIELDS),
      characters: agentNodeCharacters(n.characters)
    }));
    const created = await api(`${base}/outlines/${ol.id}/nodes/batch`, 'POST', { nodes });
    ol.nodes = ol.nodes || [];
    ol.nodes.push(...created);
    return;
  }
  if (tool === 'update_outline_node') {
    const ol = agentFindOutline(a.outline);
    if (!ol) throw new Error('大纲不存在或已被删除');
    const node = (ol.nodes || []).find((n) => n.id === a.node_id) ||
      (ol.nodes || []).find((n) => n.title === a.node_title);
    if (!node) throw new Error('大纲节点不存在或已被删除');
    const body = agentPick(a, AGENT_NODE_FIELDS);
    if (a.characters !== undefined) body.characters = agentNodeCharacters(a.characters);
    const updated = await api(`${base}/outlines/${ol.id}/nodes/${node.id}`, 'PUT', body);
    Object.assign(node, updated);
    return;
  }
  if (tool === 'delete_outline_node') {
    const ol = agentFindOutline(a.outline);
    if (!ol) throw new Error('大纲不存在或已被删除');
    const node = (ol.nodes || []).find((n) => n.id === a.node_id) ||
      (ol.nodes || []).find((n) => n.title === a.node_title);
    if (!node) throw new Error('大纲节点不存在或已被删除');
    await api(`${base}/outlines/${ol.id}/nodes/${node.id}`, 'DELETE');
    ol.nodes = (ol.nodes || []).filter((n) => n.id !== node.id);
    return;
  }

  if (tool === 'create_volume') {
    const created = await api(`${base}/volumes`, 'POST', { title: a.title });
    p.volumes.push(created);
    return;
  }
  if (tool === 'update_volume') {
    const vol = agentFindVolume(a.volume);
    if (!vol) throw new Error('分卷不存在或已被删除');
    const updated = await api(`${base}/volumes/${vol.id}`, 'PUT', { title: a.title });
    Object.assign(vol, updated);
    return;
  }
  if (tool === 'delete_volume') {
    const vol = agentFindVolume(a.volume);
    if (!vol) throw new Error('分卷不存在或已被删除');
    await api(`${base}/volumes/${vol.id}`, 'DELETE');
    p.volumes = p.volumes.filter((v) => v.id !== vol.id);
    p.chapters.forEach((c) => {
      if (c.volumeId === vol.id) c.volumeId = null;
    });
    return;
  }

  if (tool === 'create_chapter') {
    const vol = a.volume ? agentFindVolume(a.volume) : null;
    const created = await api(`${base}/chapters`, 'POST', {
      title: a.title,
      chapter: a.chapter,
      volumeId: vol ? vol.id : null,
      summary: a.summary || '',
      content: a.content || ''
    });
    p.chapters.push(created);
    return;
  }
  if (tool === 'update_chapter') {
    const ch = agentFindChapter(a.chapter);
    if (!ch) throw new Error('章节不存在或已被删除');
    const body = {};
    if (a.title !== undefined) body.title = a.title;
    if (a.number !== undefined) body.chapter = Number(a.number);
    if (a.summary !== undefined) body.summary = a.summary;
    if (a.content !== undefined) body.content = a.content;
    if (a.status !== undefined) body.status = a.status;
    if (a.volume !== undefined) {
      const vol = a.volume ? agentFindVolume(a.volume) : null;
      body.volumeId = vol ? vol.id : null;
    }
    const updated = await api(`${base}/chapters/${ch.id}`, 'PUT', body);
    Object.assign(ch, updated);
    return;
  }
  if (tool === 'delete_chapter') {
    const ch = agentFindChapter(a.chapter);
    if (!ch) throw new Error('章节不存在或已被删除');
    await api(`${base}/chapters/${ch.id}`, 'DELETE');
    p.chapters = p.chapters.filter((c) => c.id !== ch.id);
    return;
  }

  if (tool === 'create_world_entries') {
    const created = await api(`${base}/world/batch`, 'POST', { entries: a.entries || [] });
    p.world.push(...created);
    return;
  }
  if (tool === 'update_world_entry') {
    const entry = agentFindWorld(a.entry);
    if (!entry) throw new Error('世界观条目不存在或已被删除');
    const updated = await api(`${base}/world/${entry.id}`, 'PUT', agentPick(a, AGENT_WORLD_FIELDS));
    Object.assign(entry, updated);
    return;
  }
  if (tool === 'delete_world_entry') {
    const entry = agentFindWorld(a.entry);
    if (!entry) throw new Error('世界观条目不存在或已被删除');
    await api(`${base}/world/${entry.id}`, 'DELETE');
    p.world = p.world.filter((w) => w.id !== entry.id);
    return;
  }

  throw new Error(`不支持的操作：${tool}`);
}

/** 操作提案确认弹窗：勾选后按顺序执行，删除类默认不选 */
function openAgentProposals(msg) {
  if (!state.project || !(msg.proposals || []).length) return;
  const items = msg.proposals.map((p) => ({
    ...p,
    checked: Boolean(p.valid && p.checkedByDefault),
    done: false
  }));

  const { root, close } = openModal({
    title: 'AI 操作清单',
    wide: true,
    body: `
      <p class="hint" style="margin-top:0">勾选要执行的操作。查询类工具已自动执行；下面只列出会改动数据的操作，确认后才会写入。</p>
      <div id="agentProps"></div>
      <div class="hint" id="agentPropStatus" style="margin:8px 0 0"></div>`,
    footer: `<button class="btn" data-close>取消</button>
             <button class="btn btn-primary" id="agentPropRun" disabled>执行选中</button>`
  });

  const runBtn = $('#agentPropRun', root);
  const status = $('#agentPropStatus', root);

  const updateRun = () => {
    const n = items.filter((x) => x.checked && x.valid && !x.done).length;
    runBtn.disabled = !n;
    runBtn.textContent = n ? `执行选中（${n}）` : '执行选中';
  };

  const render = () => {
    const box = $('#agentProps', root);
    if (!box) return;
    box.innerHTML = items
      .map(
        (p, i) => `
      <div class="agent-prop ${p.done ? 'done' : ''} ${p.valid ? '' : 'invalid'}">
        <input type="checkbox" data-prop="${i}" ${p.checked ? 'checked' : ''} ${!p.valid || p.done ? 'disabled' : ''} />
        <div class="agent-prop-main">
          <div class="agent-prop-head">
            <b>${h(p.title || p.tool)}</b>
            <span class="agent-risk ${p.risk || 'medium'}">${AGENT_RISK_LABELS[p.risk] || p.risk || '修改'}</span>
            ${p.done ? '<span class="agent-risk low">已执行</span>' : ''}
          </div>
          ${p.summary ? `<div class="agent-prop-summary">${h(p.summary)}</div>` : ''}
          ${
            p.changes && p.changes.length
              ? `<div class="agent-prop-changes">${p.changes
                  .map(
                    (c) => `<div><span>${h(c.label)}</span>：${h(c.before || '（空）')} → ${h(c.after || '（空）')}</div>`
                  )
                  .join('')}</div>`
              : ''
          }
          ${
            p.warnings && p.warnings.length
              ? `<div class="agent-prop-warn">${p.warnings.map((w) => `<div>${h(w)}</div>`).join('')}</div>`
              : ''
          }
          ${p.valid ? '' : `<div class="agent-prop-warn">${h(p.error || '该操作不可执行')}</div>`}
        </div>
      </div>`
      )
      .join('');

    $$('[data-prop]', box).forEach((boxEl) => {
      boxEl.onchange = () => {
        const item = items[Number(boxEl.dataset.prop)];
        if (item) item.checked = boxEl.checked;
        updateRun();
      };
    });
    updateRun();
  };

  render();

  runBtn.onclick = async () => {
    const picked = items.filter((x) => x.checked && x.valid && !x.done);
    if (!picked.length) return;
    const highRisk = picked.filter((x) => x.risk === 'high').length;
    if (highRisk) {
      const ok = await confirmDialog(`选中包含 ${highRisk} 项删除操作，删除后无法恢复。确定执行？`, '执行');
      if (!ok) return;
    }

    runBtn.disabled = true;
    runBtn.textContent = '执行中…';
    status.textContent = '';
    if (state.view === 'writing' && window.WritingView) await window.WritingView.flushAsync();

    let doneCount = 0;
    try {
      for (const item of picked) {
        status.textContent = `正在执行：${item.title || item.tool}…`;
        await executeAgentProposal(item);
        item.done = true;
        item.checked = false;
        doneCount += 1;
        render();
      }
      close();
      msg.proposals = null;
      msg.text = `${msg.text}\n\n已执行 ${doneCount} 项操作。`;
      renderAssistantMessages();
      toast(`已执行 ${doneCount} 项操作`, 'success');
      // 写入已经成功，刷新失败只提示，不把它当成操作失败
      try {
        await refreshProject();
      } catch (err) {
        toast('数据已写入，但界面刷新失败，请手动刷新页面', 'error');
      }
    } catch (e) {
      render();
      status.textContent = `执行失败：${e.message}`;
      toast(e.message, 'error');
      try {
        await refreshProject();
      } catch (err) {
        // 刷新失败不影响错误提示
      }
    } finally {
      if (document.body.contains(root)) {
        runBtn.textContent = '执行选中';
        updateRun();
      }
    }
  };
}

/** 「工具与索引」弹窗：展示可用工具与当前作品索引，不发 AI 请求 */
async function openAgentTools() {
  if (!state.project) return;
  let data;
  try {
    data = await api(`/api/ai/agent/index?projectId=${encodeURIComponent(state.project.id)}`);
  } catch (e) {
    return toast(e.message, 'error');
  }
  const tools = data.tools || [];
  const idx = data.index || {};
  const counts = idx.counts || {};
  const readTools = tools.filter((t) => t.kind === 'read');
  const writeTools = tools.filter((t) => t.kind === 'write');
  const countRows = [
    ['角色', counts.characters],
    ['关系', counts.relations],
    ['大纲', counts.outlines],
    ['大纲节点', counts.outlineNodes],
    ['分卷', counts.volumes],
    ['章节', counts.chapters],
    ['世界观', counts.world]
  ]
    .map(([label, n]) => `<span><b>${n || 0}</b>${h(label)}</span>`)
    .join('');

  const toolHtml = (list, kind) =>
    list
      .map(
        (t) => `<div class="agent-tool">
          <div class="agent-tool-head"><b>${h(t.label)}</b>
            <span class="agent-risk ${t.risk}">${AGENT_RISK_LABELS[t.risk] || t.risk}</span>
          </div>
          <div class="agent-tool-desc">${h(t.description || '')}</div>
          <code>${h(t.name)}</code>
        </div>`
      )
      .join('');

  const body = `
    <p class="hint" style="margin-top:0">只读工具由 AI 自动调用；写工具只会生成操作清单，勾选确认后才会写入。工具由后端 lib/agent-tools.js 统一注册。</p>
    <div class="agent-tools-grid">
      <div class="panel"><div class="panel-title">只读工具（${readTools.length}）</div>${toolHtml(readTools, 'read')}</div>
      <div class="panel"><div class="panel-title">写操作（${writeTools.length}）</div>${toolHtml(writeTools, 'write')}</div>
    </div>
    <div class="panel" style="margin-top:12px">
      <div class="panel-title">当前作品索引</div>
      <div class="agent-index-counts">${countRows}</div>
      <div class="agent-index-block"><b>大纲</b>：${
        (idx.outlines || []).map((o) => `${h(o.title)}（${o.nodeCount} 节点）`).join('；') || '暂无'
      }</div>
      <div class="agent-index-block"><b>分卷</b>：${
        (idx.volumes || []).map((v) => `${h(v.title)}（${v.chapterCount} 章）`).join('；') || '暂无'
      }</div>
      <div class="agent-index-block"><b>世界观分类</b>：${
        Object.entries(idx.world && idx.world.categories ? idx.world.categories : {})
          .map(([k, v]) => `${h(k)} ${v}`)
          .join(' · ') || '暂无'
      }</div>
    </div>`;

  openModal({
    title: '工具与索引',
    wide: true,
    body,
    footer: '<button class="btn" data-close>关闭</button>'
  });
}

/* ------------------------------ 抽屉控制 ------------------------------ */

/**
 * 没有打开作品时点击 AI 助手：列出作品让用户直接进入，
 * 只弹一条 toast 很容易被忽略，看起来就像「按钮没反应」。
 */
function openAssistantProjectPicker() {
  const list = state.projects || [];
  const { root, close } = openModal({
    title: 'AI 对话',
    body: list.length
      ? `<p class="hint" style="margin-top:0">AI 对话会读取当前作品的人物、大纲与设定，请先选择要对话的作品。</p>
         <div class="assistant-project-list">
           ${list
             .map(
               (p) => `<button class="btn assistant-project-item" data-open-project="${p.id}">
                 <span>${h(p.name)}</span><em>${h(p.genre || '未设置题材')}</em>
               </button>`
             )
             .join('')}
         </div>`
      : `<p class="hint" style="margin-top:0">还没有作品。先新建一部作品，再使用 AI 对话。</p>`,
    footer: list.length
      ? `<button class="btn" data-close>取消</button>`
      : `<button class="btn" data-close>取消</button><button class="btn btn-primary" id="apNew">新建作品</button>`
  });

  $$('[data-open-project]', root).forEach((b) => {
    b.onclick = async () => {
      close();
      await openProject(b.dataset.openProject);
      Assistant.open();
    };
  });
  if ($('#apNew', root)) {
    $('#apNew', root).onclick = () => {
      close();
      if (typeof openProjectForm === 'function') openProjectForm();
    };
  }
}

const Assistant = {
  toggle() {
    if (assistantState.open) this.close();
    else this.open();
  },
  open() {
    if (!state.project) {
      openAssistantProjectPicker();
      return;
    }
    // 换作品时清空所有线程，避免上下文串到另一本书；讨论摘要与最近原文按作品分别恢复
    if (assistantState.projectId !== state.project.id) {
      if (assistantState.projectId) {
        // 旧作品的对话先落盘并记录摘要，再做切换
        ASSISTANT_MEMORY_MODES.forEach((m) => {
          saveAssistantThread(m);
          summarizeAssistantDiscussion(m);
        });
      }
      assistantState.projectId = state.project.id;
      assistantState.threads = { qa: [], help: [], revise: [], proof: [], map: [] };
      migrateLegacyOpsMemory(state.project.id);
      assistantState.memory = loadAssistantMemory(state.project.id);
      assistantState.summarizedUpTo = { qa: 0, help: 0 };
      assistantState.chapterId = null;
      assistantState.mapId = null;
      // 恢复最近 30 条对话原文，刷新页面后不会立刻「失忆」
      ASSISTANT_MEMORY_MODES.forEach((m) => {
        const saved = readAssistantThread(state.project.id, m);
        if (!saved) return;
        assistantState.threads[m] = saved.list;
        assistantState.summarizedUpTo[m] = saved.summarizedUpTo;
        saved.list.forEach((msg) => {
          assistantState.seq = Math.max(assistantState.seq, Number(msg.id) || 0);
        });
      });
    }
    assistantState.projectName = state.project.name;
    assistantState.open = true;
    $('#aiDrawer').classList.remove('hidden');
    $('#btnAssistant').classList.add('active');
    buildAssistant();
  },
  close() {
    // 关闭抽屉视为讨论结束：先保存最近原文，再对每种对话能力分别记录尚未摘要的部分。
    // 之前只摘要当前模式，切到别的标签后关闭会导致原对话永远不记录。
    ASSISTANT_MEMORY_MODES.forEach((m) => {
      saveAssistantThread(m);
      summarizeAssistantDiscussion(m);
    });
    assistantState.open = false;
    $('#aiDrawer').classList.add('hidden');
    $('#btnAssistant').classList.remove('active');
  }
};

window.Assistant = Assistant;
