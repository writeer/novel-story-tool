/**
 * AI 底层能力封装
 * ------------------------------------------------------------
 * 统一采用 OpenAI 的 /chat/completions 协议，因此天然兼容：
 *   DeepSeek、通义千问、智谱、Kimi、Moonshot、Ollama、vLLM、one-api 等。
 *
 * 安全约定：
 *   1. API Key 只在本文件读取与使用，永远不会原样返回给前端；
 *   2. 配置文件 config/ai-config.json 已在 .gitignore 中排除。
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');

const CONFIG_DIR = path.join(__dirname, '..', 'config');
const CONFIG_FILE = path.join(CONFIG_DIR, 'ai-config.json');
const EXAMPLE_FILE = path.join(CONFIG_DIR, 'ai-config.example.json');
const PROMPTS_FILE = path.join(CONFIG_DIR, 'prompts.json');

const DEFAULT_CONFIG = {
  enabled: false,
  provider: 'deepseek',
  base_url: 'https://api.deepseek.com/v1',
  api_key: '',
  model_name: 'deepseek-chat',
  temperature: 0.7,
  max_tokens: 8192,
  timeout_ms: 60000
};

/* --------------------------- 配置文件读写 --------------------------- */

/** 确保 config 目录与配置文件存在（首次启动自动生成空配置） */
function ensureConfig() {
  if (!fs.existsSync(CONFIG_DIR)) fs.mkdirSync(CONFIG_DIR, { recursive: true });
  if (!fs.existsSync(CONFIG_FILE)) {
    let init = { ...DEFAULT_CONFIG };
    if (fs.existsSync(EXAMPLE_FILE)) {
      try {
        init = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(EXAMPLE_FILE, 'utf8')) };
      } catch (e) {
        // 示例文件损坏时退回默认值，不影响启动
      }
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(init, null, 2), 'utf8');
  }
}

/** 读取原始配置（含明文密钥，仅供后端内部使用） */
function readConfig() {
  ensureConfig();
  try {
    const text = fs.readFileSync(CONFIG_FILE, 'utf8').trim();
    return { ...DEFAULT_CONFIG, ...(text ? JSON.parse(text) : {}) };
  } catch (err) {
    console.error('[ai] 配置文件解析失败，使用默认配置:', err.message);
    return { ...DEFAULT_CONFIG };
  }
}

/** 写入配置，只接受白名单字段，避免前端写入任意内容 */
function saveConfig(patch) {
  const current = readConfig();
  const next = { ...current };
  if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (typeof patch.provider === 'string') next.provider = patch.provider.trim();
  if (typeof patch.base_url === 'string' && patch.base_url.trim()) next.base_url = patch.base_url.trim();
  if (typeof patch.model_name === 'string' && patch.model_name.trim()) next.model_name = patch.model_name.trim();
  if (typeof patch.api_key === 'string' && patch.api_key.trim() && patch.api_key !== '******') {
    next.api_key = patch.api_key.trim();
  }
  // 传空字符串表示清空密钥
  if (patch.api_key === '') next.api_key = '';
  if (patch.temperature !== undefined && !Number.isNaN(Number(patch.temperature))) {
    next.temperature = Math.min(1, Math.max(0, Number(patch.temperature)));
  }
  if (patch.max_tokens !== undefined && !Number.isNaN(Number(patch.max_tokens))) {
    next.max_tokens = Math.min(16000, Math.max(256, Number(patch.max_tokens)));
  }
  if (patch.timeout_ms !== undefined && !Number.isNaN(Number(patch.timeout_ms))) {
    next.timeout_ms = Math.min(300000, Math.max(5000, Number(patch.timeout_ms)));
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

/** 返回给前端的脱敏配置：不包含完整密钥 */
function publicConfig() {
  const cfg = readConfig();
  return {
    enabled: cfg.enabled,
    provider: cfg.provider,
    base_url: cfg.base_url,
    model_name: cfg.model_name,
    temperature: cfg.temperature,
    max_tokens: cfg.max_tokens,
    timeout_ms: cfg.timeout_ms,
    hasApiKey: Boolean(cfg.api_key),
    apiKeyMask: maskKey(cfg.api_key),
    // 前端据此决定是否展示场景化 AI 入口
    ready: Boolean(cfg.enabled && cfg.api_key && cfg.base_url && cfg.model_name)
  };
}

/** 密钥掩码：保留前 4 位与后 4 位 */
function maskKey(key) {
  if (!key) return '';
  if (key.length <= 8) return '******';
  return `${key.slice(0, 4)}******${key.slice(-4)}`;
}

/* --------------------------- 提示词模板 --------------------------- */

function loadPrompts() {
  try {
    if (!fs.existsSync(PROMPTS_FILE)) return { version: 1, scenes: {} };
    return JSON.parse(fs.readFileSync(PROMPTS_FILE, 'utf8'));
  } catch (err) {
    console.error('[ai] 提示词模板读取失败:', err.message);
    return { version: 1, scenes: {} };
  }
}

function savePrompts(data) {
  if (!data || typeof data !== 'object' || !data.scenes) {
    throw new Error('提示词数据格式不正确，必须包含 scenes 字段');
  }
  fs.writeFileSync(PROMPTS_FILE, JSON.stringify(data, null, 2), 'utf8');
  return data;
}

/**
 * 组合某个场景的完整 system prompt
 * 统一追加 JSON 输出约束，保证结果可自动解析落库
 */
function buildSystemPrompt(scene, extra, plainText) {
  const prompts = loadPrompts();
  const item = prompts.scenes && prompts.scenes[scene];
  if (!item) {
    throw new Error(`未知的 AI 场景：${scene}`);
  }
  const parts = [item.system || ''];
  // 纯文本场景（如剧情问答）不追加强制 JSON 约束，直接输出可读回答
  if (!plainText) {
    parts.push(
      '输出要求：只能输出一个合法的 JSON 对象，禁止输出 Markdown 代码块标记、禁止输出任何解释文字。' +
        'JSON 必须严格符合下面的结构（字段可少不可多，字符串中的换行用 \\n 表示）：'
    );
    parts.push(item.schema || '{}');
  }
  if (extra) parts.push(`补充约束：${extra}`);
  return parts.join('\n\n');
}

/* --------------------------- 地址与错误处理 --------------------------- */

/** 规范化接口地址，自动补 /chat/completions */
function buildChatUrl(baseUrl) {
  let base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('接口地址为空');
  if (/\/chat\/completions$/.test(base)) return base;
  // 常见情况：https://api.deepseek.com -> 需要补 /v1
  if (!/\/v\d+$/i.test(base)) base = `${base}/v1`;
  return `${base}/chat/completions`;
}

/** 把各种异常翻译成中文友好提示 */
function friendlyError(err) {
  if (!err) return '未知错误';
  const status = err.response && err.response.status;
  const data = err.response && err.response.data;
  let detail = '';
  if (typeof data === 'string') detail = data.slice(0, 200);
  else if (data && data.error) detail = data.error.message || JSON.stringify(data.error).slice(0, 200);

  if (status === 401 || status === 403) return `API 密钥无效或没有权限，请检查密钥是否正确（${detail}）`;
  if (status === 402) return '账户余额不足，请前往模型厂商控制台充值';
  if (status === 429) return '请求过于频繁或额度超限，请稍后再试';
  if (status === 404) return `接口地址或模型名称不存在，请检查 base_url 与模型名（${detail}）`;
  if (status >= 500) return `模型服务端异常（${status}），请稍后重试`;
  if (status) return `接口返回错误（${status}）：${detail || '无详细信息'}`;

  const code = err.code || '';
  if (code === 'ECONNREFUSED') return '无法连接到接口地址，请确认本地模型服务已启动、端口正确';
  if (code === 'ENOTFOUND') return '接口域名解析失败，请检查网络或地址拼写';
  if (code === 'ETIMEDOUT' || code === 'ECONNABORTED') return '请求超时，可能是网络不稳定或模型响应过慢';
  return err.message || '调用失败';
}

/** 组装请求头与请求体 */
function buildRequest(systemPrompt, userMessage, opts = {}, stream = false) {
  const cfg = readConfig();
  if (!cfg.api_key) throw new Error('尚未配置 API 密钥，请先在「AI 设置」中填写');
  if (!cfg.base_url) throw new Error('尚未配置接口地址，请先在「AI 设置」中填写');
  if (!cfg.model_name) throw new Error('尚未配置模型名称，请先在「AI 设置」中填写');

  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  // 多轮对话：把最近几轮历史放在当前问题之前，让助手能接上下文
  const history = Array.isArray(opts.history) ? opts.history : [];
  history.slice(-8).forEach((m) => {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return;
    const content = String(m.content || '').slice(0, 4000);
    if (content) messages.push({ role: m.role, content });
  });
  // 视觉场景：把图片按 OpenAI 多模态格式附在 user 消息里
  const images = Array.isArray(opts.images) ? opts.images.filter(Boolean).slice(0, 4) : [];
  if (images.length) {
    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: userMessage },
        ...images.map((url) => ({ type: 'image_url', image_url: { url } }))
      ]
    });
  } else {
    messages.push({ role: 'user', content: userMessage });
  }

  return {
    cfg,
    url: buildChatUrl(cfg.base_url),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.api_key}`
    },
    body: {
      model: cfg.model_name,
      messages,
      temperature: opts.temperature !== undefined ? opts.temperature : cfg.temperature,
      max_tokens: opts.maxTokens || cfg.max_tokens,
      stream: Boolean(stream)
    }
  };
}

/* --------------------------- 核心调用函数 --------------------------- */

/**
 * 非流式调用，返回完整文本
 * @param {string} systemPrompt 系统提示词
 * @param {string} userMessage  用户输入
 * @param {object} opts         { temperature, maxTokens, timeout }
 * @returns {Promise<{text:string, usage:object, model:string}>}
 */
async function callAI(systemPrompt, userMessage, opts = {}) {
  const { cfg, url, headers, body } = buildRequest(systemPrompt, userMessage, opts, false);
  try {
    const res = await axios.post(url, body, {
      headers,
      timeout: Math.max(1000, opts.timeout || cfg.timeout_ms || 60000)
    });
    const choice = (res.data && res.data.choices && res.data.choices[0]) || {};
    const text = (choice.message && choice.message.content) || '';
    return {
      text,
      usage: res.data.usage || null,
      model: res.data.model || cfg.model_name,
      // 用于判断输出是否被 max_tokens 截断（length 表示没写完）
      finishReason: choice.finish_reason || ''
    };
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

/**
 * 流式调用（SSE），每拿到一段增量文本就回调 onDelta
 * 注意：流式模式下由调用方负责汇总文本
 * @returns {Promise<{text:string, usage:object|null}>}
 */
async function callAIStream(systemPrompt, userMessage, onDelta, opts = {}) {
  const { cfg, url, headers, body } = buildRequest(systemPrompt, userMessage, opts, true);
  let full = '';
  try {
    const res = await axios.post(url, body, {
      headers,
      responseType: 'stream',
      timeout: Math.max(1000, opts.timeout || cfg.timeout_ms || 60000)
    });

    return await new Promise((resolve, reject) => {
      let buffer = '';
      let finishReason = '';
      res.data.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        // SSE 以空行分隔事件，逐行解析 data: 开头的负载
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const json = JSON.parse(payload);
            const choice = (json.choices && json.choices[0]) || {};
            // 最后一个 chunk 通常带 finish_reason，用于判断是否被截断
            if (choice.finish_reason) finishReason = choice.finish_reason;
            const delta = choice.delta;
            const piece = (delta && (delta.content || delta.reasoning_content)) || '';
            if (piece) {
              full += piece;
              onDelta && onDelta(piece);
            }
          } catch (e) {
            // 单条解析失败通常是被截断的行，忽略即可
          }
        }
      });
      res.data.on('end', () => resolve({ text: full, usage: null, finishReason }));
      res.data.on('error', (err) => reject(new Error(friendlyError(err))));
    });
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

/* --------------------------- 工具调用（function calling） --------------------------- */

/**
 * 组装带 tools 的请求体。
 * 与 buildRequest 分开：工具调用需要保留 assistant.tool_calls 与 role:'tool' 消息，
 * 不能用 history 那套「只留 user/assistant 纯文本」的裁剪规则。
 */
function buildAgentRequest(systemPrompt, messages, opts = {}) {
  const cfg = readConfig();
  if (!cfg.api_key) throw new Error('尚未配置 API 密钥，请先在「AI 设置」中填写');
  if (!cfg.base_url) throw new Error('尚未配置接口地址，请先在「AI 设置」中填写');
  if (!cfg.model_name) throw new Error('尚未配置模型名称，请先在「AI 设置」中填写');

  const list = [];
  if (systemPrompt) list.push({ role: 'system', content: systemPrompt });
  (Array.isArray(messages) ? messages : []).forEach((m) => {
    if (!m || !m.role) return;
    if (m.role === 'tool') {
      list.push({
        role: 'tool',
        tool_call_id: m.tool_call_id || '',
        name: m.name || '',
        content: String(m.content || '')
      });
      return;
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      list.push({
        role: 'assistant',
        content: m.content || '',
        tool_calls: m.tool_calls
      });
      return;
    }
    if (m.role === 'user' || m.role === 'assistant') {
      list.push({ role: m.role, content: String(m.content || '') });
    }
  });

  const body = {
    model: cfg.model_name,
    messages: list,
    temperature: opts.temperature !== undefined ? opts.temperature : cfg.temperature,
    max_tokens: opts.maxTokens || cfg.max_tokens,
    stream: false
  };
  if (Array.isArray(opts.tools) && opts.tools.length) {
    body.tools = opts.tools;
    // auto 兼容性最好：由模型自己决定是否调用工具
    body.tool_choice = 'auto';
  }

  return {
    cfg,
    url: buildChatUrl(cfg.base_url),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.api_key}`
    },
    body
  };
}

/**
 * 带工具的非流式调用。
 * 返回的 toolCalls 里 args 解析失败时为 null，由上层作为工具错误回填给模型，
 * 不直接抛错，避免一次坏参数让整轮对话失败。
 */
async function callAIWithTools(systemPrompt, messages, opts = {}) {
  const { cfg, url, headers, body } = buildAgentRequest(systemPrompt, messages, opts);
  try {
    const res = await axios.post(url, body, {
      headers,
      timeout: Math.max(1000, opts.timeout || cfg.timeout_ms || 120000)
    });
    const choice = (res.data && res.data.choices && res.data.choices[0]) || {};
    const message = choice.message || {};
    const toolCalls = (Array.isArray(message.tool_calls) ? message.tool_calls : []).map((tc) => {
      const fn = tc.function || {};
      let args = null;
      let argumentsText = '';
      if (fn.arguments && typeof fn.arguments === 'object') {
        // 个别兼容接口直接返回对象，这里统一成字符串与对象两份
        args = fn.arguments;
        argumentsText = JSON.stringify(fn.arguments);
      } else {
        argumentsText = fn.arguments || '';
        try {
          args = argumentsText ? JSON.parse(argumentsText) : {};
        } catch (e) {
          args = null;
        }
      }
      return {
        id: tc.id || '',
        name: fn.name || '',
        argumentsText,
        args
      };
    });
    return {
      content: message.content || '',
      toolCalls,
      usage: res.data.usage || null,
      model: res.data.model || cfg.model_name,
      finishReason: choice.finish_reason || ''
    };
  } catch (err) {
    const msg = String((err && err.message) || '');
    // 不同厂商对不支持 tools 的报错文案差异很大，统一翻译成可操作提示
    if (/tools?|tool_choice|function.?call/i.test(msg)) {
      throw new Error('当前模型或接口不支持函数调用（tools），请更换支持工具调用的模型（如 deepseek-chat、gpt-4o）后重试');
    }
    throw new Error(friendlyError(err));
  }
}

/* --------------------------- 结果解析与估算 --------------------------- */

/**
 * 容错解析 AI 返回的 JSON
 * 兼容：带 ```json 代码块、前后夹带解释文字、尾随多余内容
 */
function parseAIJson(text) {
  if (!text) throw new Error('AI 未返回内容');
  let cleaned = String(text).trim();
  cleaned = cleaned.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();

  // 先直接尝试
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    // 再尝试截取第一个 { 到最后一个 } 之间的内容
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const sliced = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(sliced);
      } catch (e2) {
        throw new Error('AI 返回的内容不是合法 JSON，已保留原文供你手动查看');
      }
    }
    throw new Error('AI 返回的内容不是合法 JSON，已保留原文供你手动查看');
  }
}

/** 粗略估算 token：中文约 1 字 1 token，英文约 4 字符 1 token */
function estimateTokens(text) {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (const ch of String(text)) {
    if (/[\u4e00-\u9fa5]/.test(ch)) cjk += 1;
    else other += 1;
  }
  return Math.ceil(cjk + other / 4);
}

module.exports = {
  CONFIG_FILE,
  PROMPTS_FILE,
  ensureConfig,
  readConfig,
  saveConfig,
  publicConfig,
  loadPrompts,
  savePrompts,
  buildSystemPrompt,
  callAI,
  callAIStream,
  callAIWithTools,
  parseAIJson,
  estimateTokens,
  buildChatUrl,
  friendlyError
};
