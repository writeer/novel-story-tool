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
    '现有势力格局是否合理，哪里容易出问题'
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
  qa: '基于当前作品的人物、关系、世界观、大纲与地图势力回答问题。拿不准的地方，AI 会直接说「现有设定没有提到」，不会编造。',
  help: '这里回答工具本身怎么用：某个按钮在哪、某个功能怎么操作、完整流程是什么。',
  revise: '先在下方选择章节，再用一句话说明怎么改。AI 返回改写后的完整正文，点「写回章节」并确认后才会替换原稿。',
  proof: '选择章节，或把要校对的文字直接粘贴到输入框。AI 会逐条列出错别字、标点与病句，不会擅自改写全文。',
  map: '选择一张已上传底图的地图，AI 会结合现有势力、区域与据点做识图分析；模型不支持图像时会退化为按文字设定分析。'
};

const ASSISTANT_PLACEHOLDER = {
  qa: '问任何剧情问题，例如：第三章的冲突够不够，怎么加强？',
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

/** 抽屉顶部的「最近讨论记录」，默认折叠，不挤占消息区 */
function assistantMemoryHtml(mode) {
  if (!ASSISTANT_MEMORY_MODES.includes(mode)) return '';
  const list = assistantState.memory[mode] || [];
  if (!list.length) return '';
  return `<details class="qa-memory">
    <summary>最近讨论记录（${list.length}/${ASSISTANT_MEMORY_LIMIT}）· 助手已记住这些结论</summary>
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
  </details>`;
}

function refreshAssistantMemory() {
  const box = $('#qaMemory');
  if (box) box.innerHTML = assistantMemoryHtml(assistantState.mode);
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
    }
  } catch (e) {
    // 摘要失败不提示：下次结束讨论时会再次尝试
  } finally {
    assistantState.summarizing[mode] = false;
  }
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
  const mapSelect = $('#asMap');
  if (mapSelect) {
    mapSelect.onchange = () => {
      assistantState.mapId = mapSelect.value;
    };
  }

  renderAssistantMessages();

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
      const actions = m.revised
        ? `<div class="msg-actions">
             <button class="btn btn-sm" data-msg-copy="${m.id}">复制结果</button>
             <button class="btn btn-sm btn-primary" data-msg-apply="${m.id}">写回章节</button>
           </div>`
        : '';
      return `<div class="qa-msg ai"><div class="ai-block"><div class="bubble">${bubble}</div>${actions}</div></div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;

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
  if (mode === 'revise') {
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
        display: `校对第 ${ch.chapter || '?'} 章《${ch.title}》${text ? `：${text}` : ''}`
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
    if (!text) return toast(mode === 'help' ? '请描述你想了解的操作' : '请先输入问题', 'error');
    task = {
      scene: mode === 'help' ? 'app_help' : 'plot_qa',
      input: text,
      options: { plainText: true, temperature: mode === 'help' ? 0.3 : 0.6, maxTokens: 1600 },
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
    if (task.scene === 'plot_revise') {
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
    // 换作品时清空所有线程，避免上下文串到另一本书；讨论摘要按作品分别恢复
    if (assistantState.projectId !== state.project.id) {
      assistantState.projectId = state.project.id;
      assistantState.threads = { qa: [], help: [], revise: [], proof: [], map: [] };
      assistantState.memory = loadAssistantMemory(state.project.id);
      assistantState.summarizedUpTo = { qa: 0, help: 0 };
      assistantState.chapterId = null;
      assistantState.mapId = null;
    }
    assistantState.projectName = state.project.name;
    assistantState.open = true;
    $('#aiDrawer').classList.remove('hidden');
    $('#btnAssistant').classList.add('active');
    buildAssistant();
  },
  close() {
    // 关闭抽屉视为本次讨论结束，在后台记录摘要；不阻塞关闭，也允许失败
    summarizeAssistantDiscussion(assistantState.mode);
    assistantState.open = false;
    $('#aiDrawer').classList.add('hidden');
    $('#btnAssistant').classList.remove('active');
  }
};

window.Assistant = Assistant;
