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
 *
 * 另外把大纲与章节正文导出到仓库内的 works/ 目录（每部作品一个子目录），
 * 便于随 Git / GitHub 做版本管理；data/ 始终是运行时唯一数据源。
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const INDEX_FILE = path.join(DATA_DIR, 'projects-index.json');
const HISTORY_FILE = path.join(DATA_DIR, 'ai-history.json');
// works/ 面向 Git 的可读导出：每部作品一个目录，章节各自一个 Markdown 文件
const WORKS_DIR = path.join(__dirname, '..', 'works');

// 作品篇幅：长篇 / 中篇 / 短篇，供作品列表展示与后续统计使用
const LENGTH_TYPES = ['long', 'medium', 'short'];
const LENGTH_LABELS = { long: '长篇', medium: '中篇', short: '短篇' };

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

/** 把作品名 / 章节名转成安全的文件或目录名（去掉 Windows 与 Git 不友好的字符） */
function safeName(name, fallback = '未命名') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

/** 内容相同就不写盘，避免每次自动保存都刷新 mtime */
function writeIfChanged(file, content) {
  const text = String(content);
  try {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  } catch (err) {
    // 读失败时直接按新内容覆盖，不阻塞保存
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return true;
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
  return [...index.projects]
    .map((p) => ({ ...p, lengthType: LENGTH_TYPES.includes(p.lengthType) ? p.lengthType : 'long' }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

/** 创建空项目数据结构 */
function createEmptyProject({ name, summary = '', genre = '', coreCouple = '', lengthType = 'long' }) {
  const id = genId('proj');
  const now = new Date().toISOString();
  return {
    id,
    name: name || '未命名作品',
    summary,
    genre,
    coreCouple,
    // 篇幅：长篇 / 中篇 / 短篇
    lengthType: LENGTH_TYPES.includes(lengthType) ? lengthType : 'long',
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
    // 地图：势力、区域、据点都随地图存储，底图文件放在项目目录下
    maps: [],
    // 分卷：章节通过 chapter.volumeId 归属到卷，volumeId 为空表示未分卷
    volumes: [],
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
  // 错别字标记是后加字段，旧章节补空数组即可；不主动落盘，避免每次读取都重写
  project.chapters.forEach((c) => {
    if (c && !Array.isArray(c.typoMarks)) c.typoMarks = [];
  });
  if (!Array.isArray(project.world)) project.world = [];
  if (!Array.isArray(project.characters)) project.characters = [];
  if (!Array.isArray(project.relations)) project.relations = [];
  if (!Array.isArray(project.notes)) project.notes = [];
  // 旧项目没有分卷，补空数组；章节 volumeId 为空时前端归入「未分卷」
  if (!Array.isArray(project.volumes)) project.volumes = [];
  // 旧项目没有地图，补空数组
  if (!Array.isArray(project.maps)) project.maps = [];
  // 旧项目没有篇幅字段，默认按长篇处理
  if (!LENGTH_TYPES.includes(project.lengthType)) project.lengthType = 'long';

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
    lengthType: LENGTH_TYPES.includes(project.lengthType) ? project.lengthType : 'long',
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

  // 导出到 works/：导出失败不能影响正常保存，因此单独兜底
  try {
    exportProject(project);
  } catch (err) {
    console.error('[store] 导出 works 目录失败:', err.message);
  }
  return project;
}

/** 删除项目目录 */
function deleteProject(id) {
  // 先读出项目名，用于清理 works/ 下的导出目录
  const project = readProject(id);
  const dir = projectDir(id);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const index = readIndex();
  index.projects = index.projects.filter((p) => p.id !== id);
  writeIndex(index);
  if (project) {
    try {
      removeExportedDirs(project.id, null);
    } catch (err) {
      console.error('[store] 清理 works 目录失败:', err.message);
    }
  }
}

/* ------------------------------ works 导出 ------------------------------ */

/** 单章 Markdown：标题 + 分卷/状态元信息 + 正文，方便在 GitHub 上直接阅读 */
function buildChapterMarkdown(chapter, volumeTitle) {
  const status = chapter.status === 'done' ? '已完成' : chapter.status === 'revising' ? '修改中' : '草稿';
  const meta = [
    volumeTitle ? `分卷：${volumeTitle}` : '',
    `状态：${status}`,
    `${chapter.wordCount || 0} 字`,
    chapter.updatedAt ? `更新于 ${chapter.updatedAt}` : ''
  ].filter(Boolean);
  const lines = [
    `# 第 ${chapter.chapter || '?'} 章 · ${chapter.title || '未命名章节'}`,
    '',
    `> ${meta.join(' · ')}`,
    ''
  ];
  if (chapter.summary) lines.push(`**本章摘要**：${chapter.summary}`, '');
  lines.push(String(chapter.content || '').replace(/\r\n/g, '\n'));
  lines.push('');
  return lines.join('\n');
}

/** 章节文件名：001-标题.md，重名时追加序号 */
function chapterFileName(chapter, used) {
  const no = String(chapter.chapter || 0).padStart(3, '0');
  const base = `${no}-${safeName(chapter.title, '未命名章节')}`;
  let name = `${base}.md`;
  let i = 2;
  while (used.has(name)) name = `${base}-${i++}.md`;
  used.add(name);
  return name;
}

/**
 * 清理属于同一项目、但路径已经变化的旧导出目录。
 * 作品改名后目录名会变，靠 .project-id 标记识别旧目录，避免残留两份。
 */
function removeExportedDirs(projectId, exceptPath) {
  if (!fs.existsSync(WORKS_DIR)) return;
  const keep = exceptPath ? path.resolve(exceptPath) : null;
  for (const entry of fs.readdirSync(WORKS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(WORKS_DIR, entry.name);
    if (keep && path.resolve(dir) === keep) continue;
    const marker = path.join(dir, '.project-id');
    try {
      if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').trim() === projectId) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch (err) {
      // 单个目录清理失败不影响其他目录
    }
  }
}

/**
 * 把作品导出到 works/<作品名>/：
 *   .project-id        标记目录归属，作品改名时据此清理旧目录
 *   outline.md         与 data 内大纲一致的 Markdown
 *   chapters/NNN-*.md  每章一个文件，便于 Git diff
 */
function exportProject(project) {
  const target = path.join(WORKS_DIR, safeName(project.name, '未命名作品'));
  // 先清理改名前的旧目录（排除当前目标目录）
  removeExportedDirs(project.id, target);

  writeIfChanged(path.join(target, '.project-id'), project.id);
  writeIfChanged(path.join(target, 'outline.md'), buildOutlineMarkdown(project));

  const chaptersDir = path.join(target, 'chapters');
  fs.mkdirSync(chaptersDir, { recursive: true });

  const used = new Set();
  const keep = new Set();
  const volumeTitles = new Map((project.volumes || []).map((v) => [v.id, v.title]));
  [...(project.chapters || [])]
    .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
    .forEach((ch) => {
      const name = chapterFileName(ch, used);
      keep.add(name);
      writeIfChanged(path.join(chaptersDir, name), buildChapterMarkdown(ch, volumeTitles.get(ch.volumeId)));
    });

  // 删除已经不存在或已改名的章节文件，保持导出目录与项目数据一致
  fs.readdirSync(chaptersDir).forEach((f) => {
    if (f.endsWith('.md') && !keep.has(f)) {
      fs.rmSync(path.join(chaptersDir, f), { force: true });
    }
  });
}

/** 由结构化数据生成 Markdown 大纲 */
function buildOutlineMarkdown(project) {
  const lines = [];
  lines.push(`# ${project.name}`);
  lines.push('');
  if (project.summary) lines.push(`> ${project.summary}`);
  lines.push('');
  if (project.genre) lines.push(`- 题材：${project.genre}`);
  if (LENGTH_LABELS[project.lengthType]) lines.push(`- 篇幅：${LENGTH_LABELS[project.lengthType]}`);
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
        // outline.md 只做索引：长设定截断，避免上千条设定把导出文件撑到几百 KB
        const desc = String(w.description || '');
        const brief = desc.length > 120 ? `${desc.slice(0, 120)}…` : desc;
        lines.push(`- **${w.name}**${tags}：${brief}`);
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
    const volTitle = (vid) => {
      const vol = (project.volumes || []).find((v) => v.id === vid);
      return vol ? vol.title : '';
    };
    chapters.forEach((c) => {
      const status = c.status === 'done' ? '已完成' : c.status === 'revising' ? '修改中' : '草稿';
      const vol = volTitle(c.volumeId);
      lines.push(`- ${vol ? `[${vol}] ` : ''}第 ${c.chapter || '?'} 章 · ${c.title}（${c.wordCount || 0} 字，${status}）`);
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
  WORKS_DIR,
  LENGTH_TYPES,
  LENGTH_LABELS,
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
  exportProject,
  readHistory,
  appendHistory
};
