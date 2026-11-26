/**
 * 本地文件存储层
 * ------------------------------------------------------------
 * 设计原则：不引入数据库，全部使用 data/ 目录下的 JSON 文件持久化，
 * 与原有「本地文件存储架构」保持一致。
 *
 * 目录结构：
 *   data/projects-index.json          项目索引
 *   data/proj-xxxxxx/project.json     单个项目的结构化数据
 *   data/proj-xxxxxx/outline.md       单个项目的 Markdown 大纲
 *   data/ai-history.json              AI 生成历史（临时缓存，最多保留 100 条）
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const INDEX_FILE = path.join(DATA_DIR, 'projects-index.json');
const HISTORY_FILE = path.join(DATA_DIR, 'ai-history.json');

/** 确保数据目录存在 */
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/** 读取 JSON 文件，文件不存在时返回默认值 */
function readJson(file, defaultValue) {
  try {
    if (!fs.existsSync(file)) return defaultValue;
    const text = fs.readFileSync(file, 'utf8').trim();
    if (!text) return defaultValue;
    return JSON.parse(text);
  } catch (err) {
    console.error(`[store] 读取文件失败 ${file}:`, err.message);
    return defaultValue;
  }
}

/** 原子写入 JSON：先写临时文件再重命名，避免写入中断导致文件损坏 */
function writeJson(file, data) {
  ensureDataDir();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/** 生成短 ID，如 proj-a1b2c3d4 */
function genId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

/* ------------------------------ 项目索引 ------------------------------ */

function readIndex() {
  return readJson(INDEX_FILE, { projects: [] });
}

function writeIndex(index) {
  writeJson(INDEX_FILE, index);
}

function listProjects() {
  const index = readIndex();
  // 按更新时间倒序，最近编辑的排前面
  return [...index.projects].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

/** 创建空项目数据结构 */
function createEmptyProject({ name, summary = '', genre = '', coreCouple = '' }) {
  const id = genId('proj');
  const now = new Date().toISOString();
  return {
    id,
    name: name || '未命名作品',
    summary,
    genre,
    coreCouple,
    worldview: '',
    createdAt: now,
    updatedAt: now,
    characters: [],
    relations: [],
    // 大纲可以有多个：剧情总纲、剧情大纲、细纲、人物大纲、小传、设定大纲等
    outlines: [
      {
        id: genId('ol'),
        type: 'plot',
        title: '剧情大纲',
        description: '',
        nodes: [],
        createdAt: now,
        updatedAt: now
      }
    ],
    // 章节：承载正文写作，与大纲节点通过 chapter 序号关联
    chapters: [],
    // 世界观条目：分类管理地理、势力、规则等设定
    world: [],
    notes: []
  };
}

/** 项目数据文件路径 */
function projectDir(id) {
  return path.join(DATA_DIR, id);
}

function projectJsonPath(id) {
  return path.join(projectDir(id), 'project.json');
}

function outlinePath(id) {
  return path.join(projectDir(id), 'outline.md');
}

function projectExists(id) {
  return fs.existsSync(projectJsonPath(id));
}

function readProject(id) {
  if (!projectExists(id)) return null;
  const project = readJson(projectJsonPath(id), null);
  if (!project) return null;
  // 兼容早期版本的项目文件：补齐后加的字段，避免前端拿到 undefined
  if (!Array.isArray(project.chapters)) project.chapters = [];
  if (!Array.isArray(project.world)) project.world = [];
  if (!Array.isArray(project.characters)) project.characters = [];
  if (!Array.isArray(project.relations)) project.relations = [];
  if (!Array.isArray(project.notes)) project.notes = [];

  // 旧版本只有一个 timeline，新版改为多本大纲，这里做一次性迁移
  if (!Array.isArray(project.outlines)) {
    const now = new Date().toISOString();
    const legacy = Array.isArray(project.timeline) ? project.timeline : [];
    project.outlines = [
      {
        id: genId('ol'),
        type: 'plot',
        title: '剧情大纲',
        description: '',
        nodes: legacy.map((n) => ({ ...n })),
        createdAt: project.createdAt || now,
        updatedAt: project.updatedAt || now
      }
    ];
    delete project.timeline;
    // 迁移后立即落盘，避免每次读取都重复构造
    writeJson(projectJsonPath(id), project);
  }
  return project;
}

/** 保存项目并同步索引与大纲文件 */
function writeProject(project) {
  project.updatedAt = new Date().toISOString();
  writeJson(projectJsonPath(project.id), project);

  // 同步项目索引
  const index = readIndex();
  const meta = {
    id: project.id,
    name: project.name,
    summary: project.summary || '',
    genre: project.genre || '',
    characterCount: (project.characters || []).length,
    timelineCount: (project.outlines || []).reduce((sum, o) => sum + (o.nodes || []).length, 0),
    outlineCount: (project.outlines || []).length,
    chapterCount: (project.chapters || []).length,
    wordCount: (project.chapters || []).reduce((sum, c) => sum + (c.wordCount || 0), 0),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt
  };
  const i = index.projects.findIndex((p) => p.id === project.id);
  if (i >= 0) index.projects[i] = meta;
  else index.projects.push(meta);
  writeIndex(index);

  // 正文大纲（用于对外导出/阅读，不参与结构化编辑）
  const outline = buildOutlineMarkdown(project);
  fs.writeFileSync(outlinePath(project.id), outline, 'utf8');
  return project;
}

/** 删除项目目录 */
function deleteProject(id) {
  const dir = projectDir(id);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const index = readIndex();
  index.projects = index.projects.filter((p) => p.id !== id);
  writeIndex(index);
}

/** 由结构化数据生成 Markdown 大纲 */
function buildOutlineMarkdown(project) {
  const lines = [];
  lines.push(`# ${project.name}`);
  lines.push('');
  if (project.summary) lines.push(`> ${project.summary}`);
  lines.push('');
  if (project.genre) lines.push(`- 题材：${project.genre}`);
  if (project.coreCouple) lines.push(`- 核心 CP：${project.coreCouple}`);
  lines.push('');
  if (project.worldview) {
    lines.push('## 世界观');
    lines.push('');
    lines.push(project.worldview);
    lines.push('');
  }
  // 结构化世界观条目按分类汇总，方便阅读时快速查阅
  const world = project.world || [];
  if (world.length) {
    lines.push('## 世界设定条目');
    lines.push('');
    const byCat = {};
    world.forEach((w) => {
      const cat = w.category || '其他';
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(w);
    });
    Object.keys(byCat).forEach((cat) => {
      lines.push(`### ${cat}`);
      byCat[cat].forEach((w) => {
        const tags = w.tags && w.tags.length ? `（${w.tags.join('、')}）` : '';
        lines.push(`- **${w.name}**${tags}：${w.description || ''}`);
      });
      lines.push('');
    });
  }
  lines.push('## 角色');
  lines.push('');
  (project.characters || []).forEach((c) => {
    lines.push(`### ${c.name}（${c.role || '角色'}）`);
    if (c.personality) lines.push(`- 性格：${c.personality}`);
    if (c.background) lines.push(`- 背景：${c.background}`);
    if (c.arc) lines.push(`- 弧光：${c.arc}`);
    if (c.notes) lines.push(`- 备注：${c.notes}`);
    lines.push('');
  });
  lines.push('## 人物关系');
  lines.push('');
  const nameOf = (cid) => {
    const c = (project.characters || []).find((x) => x.id === cid);
    return c ? c.name : cid;
  };
  (project.relations || []).forEach((r) => {
    lines.push(`- ${nameOf(r.from)} → ${nameOf(r.to)}：${r.type || ''} ${r.description || ''}`);
  });
  lines.push('');
  // 多本大纲分别导出，便于区分剧情、人物、设定等不同维度
  (project.outlines || []).forEach((outline) => {
    lines.push(`## 大纲 · ${outline.title}`);
    if (outline.description) {
      lines.push('');
      lines.push(outline.description);
    }
    lines.push('');
    const nodes = [...(outline.nodes || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
    if (!nodes.length) {
      lines.push('（暂无节点）');
      lines.push('');
      return;
    }
    nodes.forEach((n) => {
      lines.push(`### 第 ${n.chapter || '?'} 章 · ${n.title}`);
      if (n.summary) lines.push(n.summary);
      if (n.detail) {
        lines.push('');
        lines.push(n.detail);
      }
      if (n.foreshadowing) {
        lines.push('');
        lines.push(`> 伏笔：${n.foreshadowing}`);
      }
      lines.push('');
    });
  });
  // 正文章节只导出标题与字数，避免 outline.md 因正文过长而不便阅读
  const chapters = [...(project.chapters || [])].sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
  if (chapters.length) {
    lines.push('## 正文章节');
    lines.push('');
    chapters.forEach((c) => {
      const status = c.status === 'done' ? '已完成' : c.status === 'revising' ? '修改中' : '草稿';
      lines.push(`- 第 ${c.chapter || '?'} 章 · ${c.title}（${c.wordCount || 0} 字，${status}）`);
    });
    lines.push('');
  }
  return lines.join('\n');
}

/* ------------------------------ AI 历史 ------------------------------ */

function readHistory() {
  return readJson(HISTORY_FILE, { items: [] });
}

/** 追加一条 AI 生成历史，最多保留 100 条 */
function appendHistory(entry) {
  const history = readHistory();
  history.items.unshift({ ...entry, id: genId('his'), at: new Date().toISOString() });
  history.items = history.items.slice(0, 100);
  writeJson(HISTORY_FILE, history);
  return history.items[0];
}

module.exports = {
  DATA_DIR,
  genId,
  readJson,
  writeJson,
  ensureDataDir,
  listProjects,
  createEmptyProject,
  readProject,
  writeProject,
  deleteProject,
  projectExists,
  buildOutlineMarkdown,
  outlinePath,
  readHistory,
  appendHistory
};
