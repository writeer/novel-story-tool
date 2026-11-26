/* ============================================================
 * AI 助手抽屉：剧情问答 + 剧情修改
 * 依赖 app.js 的全局工具（state、api、streamGenerate、projectContext、h、$、$$、toast）
 * ============================================================ */

const assistantState = {
  open: false,
  tab: 'qa',
  // 问答消息只存在内存里，切换项目时清空，避免串书
  messages: [],
  projectId: null,
  reviseText: '',
  reviseResult: '',
  busy: false
};

/** 极简 Markdown 渲染：标题、列表、粗体、行内代码，够问答用即可 */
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

function buildAssistant() {
  const el = $('#aiDrawer');
  if (!el) return;
  el.innerHTML = `
    <div class="drawer-head">
      <div class="drawer-title">
        <span>AI 助手</span>
        <em>${state.project ? h(state.project.name) : ''}</em>
      </div>
      <div class="drawer-tabs">
        <button class="drawer-tab ${assistantState.tab === 'qa' ? 'active' : ''}" data-atab="qa">剧情问答</button>
        <button class="drawer-tab ${assistantState.tab === 'revise' ? 'active' : ''}" data-atab="revise">剧情修改</button>
      </div>
      <button class="drawer-close" id="drawerClose">×</button>
    </div>
    <div class="drawer-body" id="drawerBody"></div>`;

  $$('[data-atab]', el).forEach((b) => {
    b.onclick = () => {
      assistantState.tab = b.dataset.atab;
      buildAssistant();
    };
  });
  $('#drawerClose').onclick = () => Assistant.close();
  if (assistantState.tab === 'qa') renderQaTab();
  else renderReviseTab();
}

/* ------------------------------ 剧情问答 ------------------------------ */

const QA_SUGGESTIONS = [
  '帮我梳理当前主线的三个主要矛盾',
  '主角和反派的目标冲突在哪里',
  '哪些伏笔还没有回收',
  '现有势力格局是否合理，哪里容易出问题'
];

function renderQaTab() {
  const body = $('#drawerBody');
  body.innerHTML = `
    <div class="qa-messages" id="qaMessages"></div>
    <div class="qa-suggest" id="qaSuggest">
      ${QA_SUGGESTIONS.map((s) => `<button class="chip" data-qa-suggest="${h(s)}">${h(s)}</button>`).join('')}
    </div>
    <div class="qa-input">
      <textarea class="textarea" id="qaInput" rows="3" placeholder="问任何剧情问题，例如：第三章的冲突够不够，怎么加强？"></textarea>
      <div class="qa-actions">
        <span class="hint" id="qaStatus"></span>
        <button class="btn btn-sm" id="qaClear">清空</button>
        <button class="btn btn-sm btn-primary" id="qaSend">发送</button>
      </div>
    </div>`;

  renderQaMessages();

  $$('#qaSuggest .chip').forEach((b) => {
    b.onclick = () => {
      $('#qaInput').value = b.dataset.qaSuggest;
      $('#qaInput').focus();
    };
  });
  $('#qaClear').onclick = () => {
    assistantState.messages = [];
    renderQaMessages();
  };
  $('#qaSend').onclick = askQuestion;
  $('#qaInput').addEventListener('keydown', (e) => {
    // Enter 发送，Shift+Enter 换行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      askQuestion();
    }
  });
  $('#qaInput').focus();
}

function renderQaMessages() {
  const box = $('#qaMessages');
  if (!box) return;
  if (!assistantState.messages.length) {
    box.innerHTML = `<div class="qa-empty">
      基于当前作品的人物、关系、世界观、大纲与地图势力回答问题。<br/>
      拿不准的地方，AI 会直接说「现有设定没有提到」，不会编造。
    </div>`;
    return;
  }
  box.innerHTML = assistantState.messages
    .map((m) => {
      if (m.role === 'user') {
        return `<div class="qa-msg user"><div class="bubble">${h(m.text)}</div></div>`;
      }
      return `<div class="qa-msg ai"><div class="bubble">${m.pending && !m.text ? '<span class="dots">思考中…</span>' : liteMarkdown(m.text)}</div></div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;
}

async function askQuestion() {
  if (assistantState.busy) return toast('上一轮还在生成，请稍候', 'error');
  const input = $('#qaInput');
  const question = input.value.trim();
  if (!question) return toast('请先输入问题', 'error');
  input.value = '';
  assistantState.messages.push({ role: 'user', text: question });
  const answer = { role: 'ai', text: '', pending: true };
  assistantState.messages.push(answer);
  renderQaMessages();

  assistantState.busy = true;
  $('#qaStatus').textContent = '生成中…';
  $('#qaSend').disabled = true;
  try {
    const data = await streamGenerate(
      'plot_qa',
      question,
      projectContext(),
      (delta) => {
        answer.text += delta;
        answer.pending = false;
        renderQaMessages();
      },
      { plainText: true, temperature: 0.6, maxTokens: 1500 }
    );
    // 流式场景不强制 JSON；若模型仍返回 JSON，就取 content 字段
    answer.pending = false;
    if (data.parsed && data.parsed.content) answer.text = data.parsed.content;
    if (!answer.text.trim()) answer.text = data.raw || '（模型没有返回内容）';
  } catch (e) {
    answer.pending = false;
    answer.text = `生成失败：${e.message}`;
    toast(e.message, 'error');
  } finally {
    assistantState.busy = false;
    // 用户可能已切到别的标签，DOM 已被替换，这里必须判空
    const status = $('#qaStatus');
    if (status) status.textContent = '';
    const sendBtn = $('#qaSend');
    if (sendBtn) sendBtn.disabled = false;
    renderQaMessages();
  }
}

/* ------------------------------ 剧情修改 ------------------------------ */

function chapterOptions() {
  return (state.project.chapters || [])
    .slice()
    .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
    .map((c) => `<option value="${c.id}">第 ${c.chapter} 章 · ${h(c.title)}</option>`)
    .join('');
}

function renderReviseTab() {
  const chapters = state.project.chapters || [];
  const body = $('#drawerBody');
  body.innerHTML = `
    <div class="revise-form">
      <div class="field">
        <label>修改对象</label>
        <select class="select" id="rvTarget">
          ${chapters.length ? `<option value="chapter">章节正文</option>` : ''}
          <option value="manual" ${chapters.length ? '' : 'selected'}>手动粘贴文本</option>
        </select>
      </div>
      ${chapters.length ? `<div class="field" id="rvChapterField"><label>选择章节</label><select class="select" id="rvChapter">${chapterOptions()}</select></div>` : ''}
      <div class="field">
        <label>待修改原文</label>
        <textarea class="textarea" id="rvText" rows="10" placeholder="选择章节会自动带出正文，也可以直接粘贴任意片段"></textarea>
      </div>
      <div class="field">
        <label>修改要求</label>
        <div class="ai-presets">
          ${['加强冲突张力', '让对话更口语', '删减冗余描写', '调整节奏，前紧后松', '保持情节，只改文风']
            .map((p) => `<button class="chip" data-rv-preset="${h(p)}">${h(p)}</button>`)
            .join('')}
        </div>
        <textarea class="textarea" id="rvInstruction" rows="2" placeholder="例如：把这段改成两人正面摊牌，保留原有信息"></textarea>
      </div>
      <div class="qa-actions">
        <span class="hint" id="rvStatus"></span>
        <button class="btn btn-sm btn-primary" id="rvRun">开始修改</button>
      </div>
      <div class="field">
        <label>修改结果（可继续手改）</label>
        <textarea class="textarea" id="rvResult" rows="10" placeholder="等待生成…"></textarea>
      </div>
      <div class="qa-actions">
        <span class="hint" id="rvApplyHint"></span>
        <button class="btn btn-sm" id="rvCopy">复制结果</button>
        <button class="btn btn-sm btn-primary" id="rvApply">写回章节</button>
      </div>
    </div>`;

  const target = $('#rvTarget');
  const text = $('#rvText');
  const fillFromChapter = () => {
    const id = $('#rvChapter') && $('#rvChapter').value;
    const ch = (state.project.chapters || []).find((c) => c.id === id);
    text.value = ch ? ch.content || '' : '';
    assistantState.reviseText = text.value;
  };
  if (chapters.length) {
    fillFromChapter();
    $('#rvChapter').onchange = fillFromChapter;
  } else {
    text.value = assistantState.reviseText || '';
  }

  target.onchange = () => {
    const isChapter = target.value === 'chapter';
    const field = $('#rvChapterField');
    if (field) field.classList.toggle('hidden', !isChapter);
    if (isChapter) fillFromChapter();
    else {
      text.value = assistantState.reviseText || '';
      text.focus();
    }
  };

  $$('[data-rv-preset]').forEach((b) => {
    b.onclick = () => {
      const ta = $('#rvInstruction');
      ta.value = ta.value.trim() ? `${ta.value.trim()}，${b.dataset.rvPreset}` : b.dataset.rvPreset;
    };
  });

  $('#rvRun').onclick = () => runRevise();
  $('#rvCopy').onclick = async () => {
    const val = $('#rvResult').value;
    if (!val.trim()) return toast('还没有结果', 'error');
    try {
      await navigator.clipboard.writeText(val);
      toast('已复制到剪贴板', 'success');
    } catch (e) {
      toast('复制失败，请手动选中复制', 'error');
    }
  };
  $('#rvApply').onclick = () => applyRevise();
}

async function runRevise() {
  if (assistantState.busy) return toast('上一轮还在生成，请稍候', 'error');
  const textEl = $('#rvText');
  const instEl = $('#rvInstruction');
  if (!textEl || !instEl) return;
  const source = textEl.value.trim();
  const instruction = instEl.value.trim();
  if (!source) return toast('请先选择章节或粘贴要修改的文本', 'error');
  if (!instruction) return toast('请填写修改要求', 'error');

  assistantState.busy = true;
  const resultEl = $('#rvResult');
  resultEl.value = '';
  $('#rvStatus').textContent = '修改中…';
  $('#rvRun').disabled = true;
  try {
    const data = await streamGenerate(
      'plot_revise',
      `修改要求：${instruction}\n\n原文：\n${source}`,
      projectContext(),
      (delta) => {
        resultEl.value += delta;
        resultEl.scrollTop = resultEl.scrollHeight;
      },
      { temperature: 0.5, maxTokens: 4000 }
    );
    const d = (data.parsed && data.parsed.data) || {};
    const finalText = d.text || (data.parsed && data.parsed.content) || data.raw || '';
    resultEl.value = finalText;
    const hint = $('#rvApplyHint');
    if (hint) hint.textContent = (d.notes || []).length ? `改动：${(d.notes || []).join('；')}` : '';
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    assistantState.busy = false;
    // 期间可能已切标签，DOM 被替换，统一判空
    const status = $('#rvStatus');
    if (status) status.textContent = '';
    const runBtn = $('#rvRun');
    if (runBtn) runBtn.disabled = false;
  }
}

async function applyRevise() {
  const target = $('#rvTarget').value;
  const val = $('#rvResult').value;
  if (!val.trim()) return toast('还没有可写回的结果', 'error');
  if (target !== 'chapter') return toast('当前是手动文本，请用「复制结果」自行粘贴', 'error');
  const id = $('#rvChapter').value;
  const ch = (state.project.chapters || []).find((c) => c.id === id);
  if (!ch) return toast('章节不存在，请刷新后重试', 'error');
  if (!(await confirmDialog(`用修改结果覆盖「第 ${ch.chapter} 章 · ${ch.title}」的正文？原正文会被替换。`, '覆盖'))) return;
  try {
    const updated = await api(`/api/projects/${state.project.id}/chapters/${ch.id}`, 'PUT', { content: val });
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

const Assistant = {
  toggle() {
    if (assistantState.open) this.close();
    else this.open();
  },
  open() {
    if (!state.project) return toast('先打开一部作品，再使用 AI 助手', 'error');
    // 换作品时清空问答，避免上下文串到另一本书
    if (assistantState.projectId !== state.project.id) {
      assistantState.projectId = state.project.id;
      assistantState.messages = [];
      assistantState.reviseText = '';
    }
    assistantState.open = true;
    $('#aiDrawer').classList.remove('hidden');
    $('#btnAssistant').classList.add('active');
    buildAssistant();
  },
  close() {
    assistantState.open = false;
    $('#aiDrawer').classList.add('hidden');
    $('#btnAssistant').classList.remove('active');
  }
};

window.Assistant = Assistant;
