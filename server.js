/**
 * novel-story-tool 后端主程序
 * ------------------------------------------------------------
 * 基础能力：项目管理、角色档案、人物关系、剧情时间线（本地 JSON 存储）
 * AI 能力：兼容 OpenAI 协议的模型调用，按场景生成结构化内容并支持落库
 *
 * 启动：npm install && npm start
 */

const path = require('path');
const fs = require('fs');
const express = require('express');
const store = require('./lib/store');
const ai = require('./lib/ai');
const agentTools = require('./lib/agent-tools');

const app = express();
const PORT = process.env.PORT || 3000;

// 地图底图以 base64 上传，放宽请求体上限（仅本机使用）
app.use(express.json({ limit: '12mb' }));
app.use(express.static(path.join(__dirname, 'public')));

store.ensureDataDir();
ai.ensureConfig();

/* ======================================================================
 * 通用响应封装
 * ==================================================================== */
function ok(res, data) {
  res.json({ ok: true, data });
}
function fail(res, status, message) {
  res.status(status).json({ ok: false, message });
}

/* ======================================================================
 * 项目级接口
 * ==================================================================== */

// 项目列表
app.get('/api/projects', (req, res) => ok(res, store.listProjects()));

// 新建项目
app.post('/api/projects', (req, res) => {
  const { name, summary, genre, coreCouple, lengthType } = req.body || {};
  if (!name || !String(name).trim()) return fail(res, 400, '作品名不能为空');
  if (lengthType !== undefined && !store.LENGTH_TYPES.includes(lengthType)) {
    return fail(res, 400, '作品篇幅只能是长篇、中篇或短篇');
  }
  const project = store.createEmptyProject({
    name: String(name).trim(),
    summary: summary || '',
    genre: genre || '',
    coreCouple: coreCouple || '',
    lengthType: lengthType || 'long'
  });
  store.writeProject(project);
  ok(res, project);
});

// 项目详情
app.get('/api/projects/:id', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  ok(res, project);
});

// 更新项目基础信息（名称、简介、题材、核心CP、篇幅、世界观）
app.put('/api/projects/:id', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const fields = ['name', 'summary', 'genre', 'coreCouple', 'worldview'];
  fields.forEach((f) => {
    if (typeof req.body[f] === 'string') project[f] = req.body[f];
  });
  if (req.body.lengthType !== undefined) {
    if (!store.LENGTH_TYPES.includes(req.body.lengthType)) {
      return fail(res, 400, '作品篇幅只能是长篇、中篇或短篇');
    }
    project.lengthType = req.body.lengthType;
  }
  store.writeProject(project);
  ok(res, project);
});

// 删除项目
app.delete('/api/projects/:id', (req, res) => {
  if (!store.projectExists(req.params.id)) return fail(res, 404, '项目不存在');
  store.deleteProject(req.params.id);
  ok(res, { id: req.params.id });
});

/* ------------------------------ 角色 ------------------------------ */

/** 角色字段白名单：新增/批量/修改共用，避免各处漏字段 */
function buildCharacter(body) {
  return {
    id: store.genId('char'),
    name: String(body.name).trim(),
    role: body.role || '配角',
    age: body.age || '',
    gender: body.gender || '',
    realm: body.realm || '',
    personality: body.personality || '',
    background: body.background || '',
    arc: body.arc || '',
    appearance: body.appearance || '',
    quotes: Array.isArray(body.quotes) ? body.quotes : [],
    secrets: body.secrets || '',
    // 人物小传：角色档案里的长文，写入后会出现在角色详情中
    bio: body.bio || '',
    notes: body.notes || '',
    // 势力归属：factionId 用来和大纲树精确关联，factionPath 是从大陆到直属势力的名称链
    faction: body.faction || '',
    factionId: body.factionId || '',
    factionPath: Array.isArray(body.factionPath) ? body.factionPath : [],
    tags: Array.isArray(body.tags) ? body.tags.filter(Boolean) : []
  };
}

// 新增角色
app.post('/api/projects/:id/characters', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const body = req.body || {};
  if (!body.name || !String(body.name).trim()) return fail(res, 400, '角色名不能为空');
  const character = buildCharacter(body);
  project.characters.push(character);
  store.writeProject(project);
  ok(res, character);
});

// 批量新增角色（AI 配角团、碎片整理使用）
app.post('/api/projects/:id/characters/batch', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const list = Array.isArray(req.body.characters) ? req.body.characters : [];
  const created = [];
  list.forEach((c) => {
    if (!c || !c.name) return;
    const character = buildCharacter(c);
    project.characters.push(character);
    created.push(character);
  });
  store.writeProject(project);
  ok(res, created);
});

// 更新角色
app.put('/api/projects/:id/characters/:cid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const character = project.characters.find((c) => c.id === req.params.cid);
  if (!character) return fail(res, 404, '角色不存在');
  const fields = ['name', 'role', 'age', 'gender', 'realm', 'personality', 'background', 'arc', 'appearance', 'secrets', 'notes', 'bio', 'faction', 'factionId'];
  fields.forEach((f) => {
    if (typeof req.body[f] === 'string') character[f] = req.body[f];
  });
  if (Array.isArray(req.body.quotes)) character.quotes = req.body.quotes;
  if (Array.isArray(req.body.factionPath)) character.factionPath = req.body.factionPath;
  if (Array.isArray(req.body.tags)) character.tags = req.body.tags.filter(Boolean);
  store.writeProject(project);
  ok(res, character);
});

// 删除角色（同时清理相关关系）
app.delete('/api/projects/:id/characters/:cid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  project.characters = project.characters.filter((c) => c.id !== req.params.cid);
  project.relations = project.relations.filter((r) => r.from !== req.params.cid && r.to !== req.params.cid);
  store.writeProject(project);
  ok(res, { id: req.params.cid });
});

/* ------------------------------ 关系 ------------------------------ */

// 新增关系
app.post('/api/projects/:id/relations', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const { from, to, type, description, strength } = req.body || {};
  if (!from || !to) return fail(res, 400, '关系两端角色不能为空');
  const relation = {
    id: store.genId('rel'),
    from,
    to,
    type: type || '朋友',
    description: description || '',
    strength: Number.isFinite(Number(strength)) ? Number(strength) : 50
  };
  project.relations.push(relation);
  store.writeProject(project);
  ok(res, relation);
});

// 批量新增关系（碎片整理使用，from/to 传角色 ID）
app.post('/api/projects/:id/relations/batch', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const list = Array.isArray(req.body.relations) ? req.body.relations : [];
  const created = [];
  list.forEach((r) => {
    if (!r || !r.from || !r.to) return;
    const relation = {
      id: store.genId('rel'),
      from: r.from,
      to: r.to,
      type: r.type || '朋友',
      description: r.description || '',
      strength: Number.isFinite(Number(r.strength)) ? Number(r.strength) : 50
    };
    project.relations.push(relation);
    created.push(relation);
  });
  store.writeProject(project);
  ok(res, created);
});

// 更新关系
app.put('/api/projects/:id/relations/:rid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const relation = project.relations.find((r) => r.id === req.params.rid);
  if (!relation) return fail(res, 404, '关系不存在');
  ['from', 'to', 'type', 'description'].forEach((f) => {
    if (typeof req.body[f] === 'string') relation[f] = req.body[f];
  });
  if (req.body.strength !== undefined && Number.isFinite(Number(req.body.strength))) {
    relation.strength = Number(req.body.strength);
  }
  store.writeProject(project);
  ok(res, relation);
});

// 删除关系
app.delete('/api/projects/:id/relations/:rid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  project.relations = project.relations.filter((r) => r.id !== req.params.rid);
  store.writeProject(project);
  ok(res, { id: req.params.rid });
});

/* ------------------------------ 大纲 ------------------------------ */

// 大纲类型预设，仅用于校验；前端可展示更友好的名称
const OUTLINE_TYPES = ['master', 'plot', 'detail', 'character', 'bio', 'setting', 'custom'];

function normalizeOutline(raw) {
  const body = raw || {};
  const now = new Date().toISOString();
  return {
    id: store.genId('ol'),
    type: OUTLINE_TYPES.includes(body.type) ? body.type : 'custom',
    title: body.title || '未命名大纲',
    description: body.description || '',
    nodes: [],
    createdAt: now,
    updatedAt: now
  };
}

/** 统一整理大纲节点字段；章节号缺省时追加到当前大纲末尾 */
function normalizeOutlineNode(raw, nodes) {
  const body = raw || {};
  const maxChapter = (nodes || []).reduce((m, n) => Math.max(m, Number(n.chapter) || 0), 0);
  return {
    id: store.genId('node'),
    title: body.title || '未命名节点',
    chapter: Number.isFinite(Number(body.chapter)) ? Number(body.chapter) : maxChapter + 1,
    summary: body.summary || '',
    detail: body.detail || '',
    characters: Array.isArray(body.characters) ? body.characters : [],
    location: body.location || '',
    time: body.time || '',
    foreshadowing: body.foreshadowing || '',
    status: body.status || 'planned'
  };
}

function findOutline(project, oid) {
  return (project.outlines || []).find((o) => o.id === oid);
}

// 大纲列表
app.get('/api/projects/:id/outlines', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  ok(res, project.outlines || []);
});

// 新建大纲
app.post('/api/projects/:id/outlines', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = normalizeOutline(req.body);
  project.outlines.push(outline);
  store.writeProject(project);
  ok(res, outline);
});

// 更新大纲本身（标题、类型、说明）
app.put('/api/projects/:id/outlines/:oid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = findOutline(project, req.params.oid);
  if (!outline) return fail(res, 404, '大纲不存在');
  const body = req.body || {};
  if (typeof body.title === 'string' && body.title.trim()) outline.title = body.title.trim();
  if (typeof body.description === 'string') outline.description = body.description;
  if (OUTLINE_TYPES.includes(body.type)) outline.type = body.type;
  outline.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, outline);
});

// 删除大纲（至少保留一本）
app.delete('/api/projects/:id/outlines/:oid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  if ((project.outlines || []).length <= 1) {
    return fail(res, 400, '至少需要保留一本大纲');
  }
  project.outlines = project.outlines.filter((o) => o.id !== req.params.oid);
  store.writeProject(project);
  ok(res, { id: req.params.oid });
});

// 新增大纲节点
app.post('/api/projects/:id/outlines/:oid/nodes', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = findOutline(project, req.params.oid);
  if (!outline) return fail(res, 404, '大纲不存在');
  const node = normalizeOutlineNode(req.body, outline.nodes);
  outline.nodes.push(node);
  outline.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, node);
});

// 批量新增大纲节点（AI 感情线、续写、碎片整理使用）
app.post('/api/projects/:id/outlines/:oid/nodes/batch', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = findOutline(project, req.params.oid);
  if (!outline) return fail(res, 404, '大纲不存在');
  const list = Array.isArray(req.body.nodes) ? req.body.nodes : [];
  const created = [];
  list.forEach((n) => {
    const node = normalizeOutlineNode(n, outline.nodes);
    outline.nodes.push(node);
    created.push(node);
  });
  outline.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, created);
});

// 更新大纲节点（所有字段均可修改）
app.put('/api/projects/:id/outlines/:oid/nodes/:nid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = findOutline(project, req.params.oid);
  if (!outline) return fail(res, 404, '大纲不存在');
  const node = (outline.nodes || []).find((n) => n.id === req.params.nid);
  if (!node) return fail(res, 404, '节点不存在');
  const body = req.body || {};
  ['title', 'summary', 'detail', 'location', 'time', 'foreshadowing', 'status'].forEach((f) => {
    if (typeof body[f] === 'string') node[f] = body[f];
  });
  if (body.chapter !== undefined && !Number.isNaN(Number(body.chapter))) {
    node.chapter = Number(body.chapter);
  }
  if (Array.isArray(body.characters)) node.characters = body.characters;
  outline.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, node);
});

// 删除大纲节点
app.delete('/api/projects/:id/outlines/:oid/nodes/:nid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const outline = findOutline(project, req.params.oid);
  if (!outline) return fail(res, 404, '大纲不存在');
  outline.nodes = (outline.nodes || []).filter((n) => n.id !== req.params.nid);
  outline.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, { id: req.params.nid });
});

/* ======================================================================
 * 分卷接口（章节按卷组织）
 * ==================================================================== */

/** 只接受项目里真实存在的分卷 ID，其余一律视为未分卷 */
function normalizeVolumeId(project, value) {
  if (!value) return null;
  return (project.volumes || []).some((v) => v.id === value) ? value : null;
}

// 新建分卷
app.post('/api/projects/:id/volumes', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const title = String((req.body || {}).title || '').trim();
  if (!title) return fail(res, 400, '分卷名称不能为空');
  const maxOrder = (project.volumes || []).reduce((m, v) => Math.max(m, Number(v.order) || 0), 0);
  const volume = {
    id: store.genId('vol'),
    title,
    order: maxOrder + 1,
    createdAt: new Date().toISOString()
  };
  project.volumes.push(volume);
  store.writeProject(project);
  ok(res, volume);
});

// 更新分卷名称 / 顺序
app.put('/api/projects/:id/volumes/:vid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const volume = (project.volumes || []).find((v) => v.id === req.params.vid);
  if (!volume) return fail(res, 404, '分卷不存在');
  const body = req.body || {};
  if (typeof body.title === 'string' && body.title.trim()) volume.title = body.title.trim();
  if (body.order !== undefined && !Number.isNaN(Number(body.order))) volume.order = Number(body.order);
  store.writeProject(project);
  ok(res, volume);
});

// 删除分卷：卷内章节回到「未分卷」，不连带删除正文
app.delete('/api/projects/:id/volumes/:vid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  if (!(project.volumes || []).some((v) => v.id === req.params.vid)) {
    return fail(res, 404, '分卷不存在');
  }
  project.volumes = project.volumes.filter((v) => v.id !== req.params.vid);
  let moved = 0;
  (project.chapters || []).forEach((c) => {
    if (c.volumeId === req.params.vid) {
      c.volumeId = null;
      moved += 1;
    }
  });
  store.writeProject(project);
  ok(res, { id: req.params.vid, movedChapters: moved });
});

/* ======================================================================
 * 章节接口（正文写作）
 * ==================================================================== */

/** 统计正文字数：忽略空白字符，中文按字计 */
function countWords(text) {
  return String(text || '').replace(/\s/g, '').length;
}

const TYPO_STATUS = ['open', 'applied', 'ignored'];

/**
 * 错别字标记只存原文片段与出现次序，不存 offset。
 * 正文被手动修改后由前端按片段重新定位，找不到就显示失效，避免标记错位。
 */
function normalizeTypoMarks(raw) {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .slice(0, 200)
    .map((item) => {
      const body = item || {};
      return {
        id: body.id || store.genId('typo'),
        original: String(body.original || '').slice(0, 40),
        suggestion: String(body.suggestion || '').slice(0, 60),
        kind: String(body.kind || 'typo').slice(0, 20),
        reason: String(body.reason || '').slice(0, 200),
        occurrence: Math.max(1, Number(body.occurrence) || 1),
        status: TYPO_STATUS.includes(body.status) ? body.status : 'open'
      };
    })
    .filter((m) => m.original);
}

function normalizeChapter(raw, project) {
  const body = raw || {};
  const maxChapter = (project.chapters || []).reduce((m, c) => Math.max(m, Number(c.chapter) || 0), 0);
  const content = typeof body.content === 'string' ? body.content : '';
  return {
    id: store.genId('chap'),
    title: body.title || `第 ${maxChapter + 1} 章`,
    chapter: Number.isFinite(Number(body.chapter)) ? Number(body.chapter) : maxChapter + 1,
    volumeId: normalizeVolumeId(project, body.volumeId),
    content,
    summary: body.summary || '',
    status: body.status || 'draft',
    wordCount: countWords(content),
    typoMarks: normalizeTypoMarks(body.typoMarks),
    updatedAt: new Date().toISOString()
  };
}

app.get('/api/projects/:id/chapters', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  ok(res, [...project.chapters].sort((a, b) => (a.chapter || 0) - (b.chapter || 0)));
});

app.post('/api/projects/:id/chapters', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const chapter = normalizeChapter(req.body, project);
  project.chapters.push(chapter);
  store.writeProject(project);
  ok(res, chapter);
});

app.put('/api/projects/:id/chapters/:chid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const chapter = project.chapters.find((c) => c.id === req.params.chid);
  if (!chapter) return fail(res, 404, '章节不存在');
  const body = req.body || {};
  if (typeof body.title === 'string') chapter.title = body.title;
  if (typeof body.summary === 'string') chapter.summary = body.summary;
  if (typeof body.status === 'string') chapter.status = body.status;
  if (typeof body.content === 'string') {
    chapter.content = body.content;
    chapter.wordCount = countWords(body.content);
  }
  if (body.chapter !== undefined && !Number.isNaN(Number(body.chapter))) {
    chapter.chapter = Number(body.chapter);
  }
  if (body.volumeId !== undefined) {
    chapter.volumeId = normalizeVolumeId(project, body.volumeId);
  }
  if (body.typoMarks !== undefined) {
    chapter.typoMarks = normalizeTypoMarks(body.typoMarks);
  }
  chapter.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, chapter);
});

app.delete('/api/projects/:id/chapters/:chid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  project.chapters = project.chapters.filter((c) => c.id !== req.params.chid);
  store.writeProject(project);
  ok(res, { id: req.params.chid });
});

/* ======================================================================
 * 世界观条目接口
 * ==================================================================== */

const WORLD_CATEGORIES = ['地理', '势力', '历史', '规则', '战力', '物品', '其他'];

function normalizeWorldEntry(raw) {
  const body = raw || {};
  return {
    id: store.genId('world'),
    name: body.name || '未命名条目',
    category: WORLD_CATEGORIES.includes(body.category) ? body.category : '其他',
    description: body.description || '',
    tags: Array.isArray(body.tags) ? body.tags.filter(Boolean) : [],
    // 势力分级：parentId 指向上级条目，parent 存名称便于阅读与导出
    parent: typeof body.parent === 'string' ? body.parent : '',
    parentId: typeof body.parentId === 'string' ? body.parentId : '',
    level: Number.isFinite(Number(body.level)) ? Number(body.level) : 0
  };
}

function worldPatchFields(entry, body) {
  if (typeof body.name === 'string') entry.name = body.name;
  if (typeof body.description === 'string') entry.description = body.description;
  if (WORLD_CATEGORIES.includes(body.category)) entry.category = body.category;
  if (Array.isArray(body.tags)) entry.tags = body.tags.filter(Boolean);
  if (typeof body.parent === 'string') entry.parent = body.parent;
  if (typeof body.parentId === 'string') entry.parentId = body.parentId;
  if (body.level !== undefined && Number.isFinite(Number(body.level))) entry.level = Number(body.level);
}

app.get('/api/projects/:id/world', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  ok(res, project.world || []);
});

app.post('/api/projects/:id/world', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const entry = normalizeWorldEntry(req.body);
  project.world.push(entry);
  store.writeProject(project);
  ok(res, entry);
});

// 批量新增世界观条目：示例模板一次要导入几百条，单条写入会把项目文件反复重写
app.post('/api/projects/:id/world/batch', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const list = Array.isArray((req.body || {}).entries) ? req.body.entries : [];
  if (!list.length) return fail(res, 400, '条目列表为空');
  const created = list.slice(0, 800).map((raw) => normalizeWorldEntry(raw));
  project.world.push(...created);
  store.writeProject(project);
  ok(res, created);
});

app.put('/api/projects/:id/world/:wid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const entry = project.world.find((w) => w.id === req.params.wid);
  if (!entry) return fail(res, 404, '条目不存在');
  worldPatchFields(entry, req.body || {});
  store.writeProject(project);
  ok(res, entry);
});

app.delete('/api/projects/:id/world/:wid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  project.world = project.world.filter((w) => w.id !== req.params.wid);
  store.writeProject(project);
  ok(res, { id: req.params.wid });
});

/* ======================================================================
 * AI 配置接口
 * ==================================================================== */

// 获取配置（脱敏）
app.get('/api/ai/config', (req, res) => ok(res, ai.publicConfig()));

// 更新配置
app.put('/api/ai/config', (req, res) => {
  try {
    ai.saveConfig(req.body || {});
    ok(res, ai.publicConfig());
  } catch (err) {
    fail(res, 400, err.message);
  }
});

// 连接测试：发一条极短的消息验证配置
app.post('/api/ai/test', async (req, res) => {
  const started = Date.now();
  try {
    const result = await ai.callAI(
      '你是连通性测试助手，请只回复「连接成功」四个字。',
      '请回复「连接成功」',
      { maxTokens: 20, temperature: 0 }
    );
    ok(res, {
      latency: Date.now() - started,
      model: result.model,
      reply: (result.text || '').slice(0, 100)
    });
  } catch (err) {
    fail(res, 400, err.message);
  }
});

/* ======================================================================
 * 地图接口（简易势力地图：底图 + 势力 + 区域 + 据点）
 * ==================================================================== */

const MAP_IMAGE_MAX = 8 * 1024 * 1024;
const MAP_ARRAY_FIELDS = ['factions', 'regions', 'markers'];

function findMap(project, mid) {
  return (project.maps || []).find((m) => m.id === mid) || null;
}

// 新建地图
app.post('/api/projects/:id/maps', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const name = String((req.body || {}).name || '').trim() || `地图 ${(project.maps || []).length + 1}`;
  const now = new Date().toISOString();
  const map = {
    id: store.genId('map'),
    name,
    image: '',
    imageVersion: 0,
    width: 1200,
    height: 800,
    factions: [],
    regions: [],
    markers: [],
    analysis: '',
    createdAt: now,
    updatedAt: now
  };
  project.maps.push(map);
  store.writeProject(project);
  ok(res, map);
});

// 更新地图：名称、势力、区域、据点、分析结论
app.put('/api/projects/:id/maps/:mid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const map = findMap(project, req.params.mid);
  if (!map) return fail(res, 404, '地图不存在');
  const body = req.body || {};
  if (typeof body.name === 'string' && body.name.trim()) map.name = body.name.trim();
  if (typeof body.analysis === 'string') map.analysis = body.analysis.slice(0, 20000);
  if (Number.isFinite(Number(body.width))) map.width = Math.min(4000, Math.max(300, Number(body.width)));
  if (Number.isFinite(Number(body.height))) map.height = Math.min(4000, Math.max(300, Number(body.height)));
  for (const field of MAP_ARRAY_FIELDS) {
    if (Array.isArray(body[field])) map[field] = body[field].slice(0, 300);
  }
  map.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, map);
});

// 删除地图（连带底图文件）
app.delete('/api/projects/:id/maps/:mid', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const map = findMap(project, req.params.mid);
  if (!map) return fail(res, 404, '地图不存在');
  if (map.image) {
    try {
      fs.unlinkSync(path.join(store.DATA_DIR, project.id, map.image));
    } catch (e) {
      // 底图可能已被手工删除，忽略
    }
  }
  project.maps = project.maps.filter((m) => m.id !== map.id);
  store.writeProject(project);
  ok(res, { id: map.id });
});

// 上传底图：前端把图片读成 dataURL 提交，后端落成项目目录下的文件
app.post('/api/projects/:id/maps/:mid/image', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const map = findMap(project, req.params.mid);
  if (!map) return fail(res, 404, '地图不存在');
  const dataUrl = String((req.body || {}).dataUrl || '');
  const matched = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i.exec(dataUrl);
  if (!matched) return fail(res, 400, '请上传 PNG / JPG / WEBP / GIF 图片');
  const ext = matched[1].toLowerCase() === 'jpeg' ? 'jpg' : matched[1].toLowerCase();
  const buffer = Buffer.from(matched[2], 'base64');
  if (!buffer.length) return fail(res, 400, '图片内容为空');
  if (buffer.length > MAP_IMAGE_MAX) return fail(res, 400, '图片不能超过 8MB，请压缩后再上传');

  const dir = path.join(store.DATA_DIR, project.id);
  fs.mkdirSync(dir, { recursive: true });
  if (map.image) {
    try {
      fs.unlinkSync(path.join(dir, map.image));
    } catch (e) {
      // 旧底图不存在时忽略
    }
  }
  const filename = `map-${map.id}.${ext}`;
  fs.writeFileSync(path.join(dir, filename), buffer);
  map.image = filename;
  map.imageVersion = Date.now();
  map.updatedAt = new Date().toISOString();
  store.writeProject(project);
  ok(res, map);
});

// 读取底图
app.get('/api/projects/:id/maps/:mid/image', (req, res) => {
  const project = store.readProject(req.params.id);
  if (!project) return fail(res, 404, '项目不存在');
  const map = findMap(project, req.params.mid);
  if (!map || !map.image) return fail(res, 404, '地图底图不存在');
  const file = path.join(store.DATA_DIR, project.id, map.image);
  if (!fs.existsSync(file)) return fail(res, 404, '地图底图文件已丢失，请重新上传');
  res.sendFile(file);
});

/* ======================================================================
 * AI 生成接口
 * ==================================================================== */

/**
 * 把场景输入组装成给模型看的用户消息
 * input：用户直接填写的内容；context：程序自动带上的项目上下文
 */
function buildUserMessage(scene, input, context) {
  const sections = [];
  if (context) {
    sections.push(`【作品上下文】\n${typeof context === 'string' ? context : JSON.stringify(context, null, 2)}`);
  }
  sections.push(`【本次需求】\n${typeof input === 'string' ? input : JSON.stringify(input, null, 2)}`);
  return sections.join('\n\n');
}

/** 记录一次生成历史（失败不影响主流程） */
function recordHistory(scene, model, raw, usage) {
  try {
    store.appendHistory({
      scene,
      model,
      raw: String(raw || '').slice(0, 20000),
      usage: usage || null
    });
  } catch (e) {
    console.error('[ai] 写入生成历史失败:', e.message);
  }
}

/** 长输出场景：结构化 JSON 体积大，默认上限极易截断，首轮就放宽 */
const HEAVY_SCENES = new Set([
  'outline_generate',
  'fragment_sort',
  'character_batch',
  'map_analyze',
  'worldview_expand',
  'outline_polish',
  'chapter_expand',
  'plot_revise'
]);
const HEAVY_MAX_TOKENS = 8192;
const ABSOLUTE_MAX_TOKENS = 16000;

/** 合并调用参数：长场景强制不低于 8192，其余沿用配置或前端传值 */
function buildAiOptions(scene, rawOptions) {
  const opts = { ...(rawOptions || {}) };
  const base = Number(opts.maxTokens) || 0;
  if (HEAVY_SCENES.has(scene) && base < HEAVY_MAX_TOKENS) opts.maxTokens = HEAVY_MAX_TOKENS;
  return opts;
}

/** 解析失败时的统一提示；截断要单独说明，否则用户只会看到「不是合法 JSON」 */
function describeParseError(err, truncated) {
  if (truncated) {
    return 'AI 输出被截断（已达到最大输出 tokens 上限），JSON 不完整。已保留原文，可在「AI 设置 → 最大输出 tokens」调大后重试。';
  }
  return err.message;
}

// 非流式生成
app.post('/api/ai/generate', async (req, res) => {
  const { scene, input, context, options } = req.body || {};
  if (!scene) return fail(res, 400, '缺少场景参数 scene');

  let systemPrompt;
  try {
    systemPrompt = ai.buildSystemPrompt(
      scene,
      options && options.extraRule,
      options && options.plainText
    );
  } catch (err) {
    return fail(res, 400, err.message);
  }

  const cfg = ai.readConfig();
  if (!cfg.enabled) return fail(res, 400, 'AI 功能未启用，请先在「AI 设置」中开启');

  const userMessage = buildUserMessage(scene, input, context);
  const estimate = ai.estimateTokens(systemPrompt + userMessage);
  const callOptions = buildAiOptions(scene, options);

  try {
    let result = await ai.callAI(systemPrompt, userMessage, callOptions);
    let parsed = null;
    let parseError = '';
    let retried = false;
    const tryParse = () => {
      try {
        parsed = ai.parseAIJson(result.text);
        parseError = '';
      } catch (err) {
        parseError = describeParseError(err, result.finishReason === 'length');
      }
    };
    tryParse();

    // 被 max_tokens 截断时自动加长一次重试，避免用户只拿到半截 JSON
    if (!parsed && result.finishReason === 'length') {
      const bigger = Math.min(
        ABSOLUTE_MAX_TOKENS,
        Math.max(HEAVY_MAX_TOKENS, (Number(callOptions.maxTokens) || 2048) * 2)
      );
      try {
        const second = await ai.callAI(systemPrompt, userMessage, { ...callOptions, maxTokens: bigger });
        const backup = result;
        result = second;
        tryParse();
        retried = true;
        // 重试仍然截断且更短时保留第一次的内容，至少别丢信息
        if (!parsed && second.text.length < backup.text.length) {
          result = backup;
          tryParse();
        }
      } catch (err) {
        // 重试失败就保留第一次结果，错误在 parseError 里已经说明
      }
    }

    recordHistory(scene, result.model, result.text, result.usage);
    ok(res, {
      scene,
      raw: result.text,
      parsed,
      parseError,
      truncated: result.finishReason === 'length',
      retried,
      usage: result.usage,
      inputTokensEstimate: estimate
    });
  } catch (err) {
    fail(res, 502, err.message);
  }
});

// 流式生成（SSE）
app.post('/api/ai/generate/stream', async (req, res) => {
  const { scene, input, context, options } = req.body || {};
  if (!scene) return fail(res, 400, '缺少场景参数 scene');

  let systemPrompt;
  try {
    systemPrompt = ai.buildSystemPrompt(
      scene,
      options && options.extraRule,
      options && options.plainText
    );
  } catch (err) {
    return fail(res, 400, err.message);
  }

  const cfg = ai.readConfig();
  if (!cfg.enabled) return fail(res, 400, 'AI 功能未启用，请先在「AI 设置」中开启');

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders && res.flushHeaders();

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const userMessage = buildUserMessage(scene, input, context);
  const callOptions = buildAiOptions(scene, options);

  try {
    const result = await ai.callAIStream(systemPrompt, userMessage, (delta) => {
      send({ type: 'delta', text: delta });
    }, callOptions);

    let parsed = null;
    let parseError = '';
    try {
      parsed = ai.parseAIJson(result.text);
    } catch (err) {
      parseError = describeParseError(err, result.finishReason === 'length');
    }
    recordHistory(scene, cfg.model_name, result.text, result.usage);
    // 流式已把增量发给前端，不能在此重试；由前端按 truncated 标记自动重跑一次
    send({
      type: 'done',
      raw: result.text,
      parsed,
      parseError,
      truncated: result.finishReason === 'length'
    });
  } catch (err) {
    send({ type: 'error', message: err.message });
  } finally {
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

/* ======================================================================
 * AI 助手工具调用（只读自动执行，写操作只返回提案）
 * ==================================================================== */

const AGENT_MAX_ROUNDS = 6;
const AGENT_MAX_CONTEXT = 120000;

// 工具与作品索引：供前端「工具与索引」弹窗展示，不触发模型调用
app.get('/api/ai/agent/index', (req, res) => {
  const project = store.readProject(req.query.projectId || '');
  if (!project) return fail(res, 404, '项目不存在');
  ok(res, {
    tools: agentTools.toolCatalog(),
    index: agentTools.buildProjectIndex(project)
  });
});

app.post('/api/ai/agent', async (req, res) => {
  const { projectId, messages, options, summaries } = req.body || {};
  if (!projectId) return fail(res, 400, '缺少项目 ID');
  const cfg = ai.readConfig();
  if (!cfg.enabled) return fail(res, 400, 'AI 功能未启用，请先在「AI 设置」中开启');
  const project = store.readProject(projectId);
  if (!project) return fail(res, 404, '项目不存在');

  // 只带纯文本对话历史；tool 消息由服务端在本次循环内维护
  const history = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-8)
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) }));
  if (!history.length) return fail(res, 400, '请输入要执行的操作');

  let systemPrompt;
  try {
    systemPrompt = ai.buildSystemPrompt('agent_ops', null, true);
  } catch (err) {
    return fail(res, 400, err.message);
  }
  systemPrompt += `\n\n【当前作品索引】\n${JSON.stringify(agentTools.buildProjectIndex(project), null, 2)}`;

  // 把浏览器里记录的讨论摘要带进来，让「上次讨论」在当前问答里仍然可用
  if (Array.isArray(summaries) && summaries.length) {
    const lines = summaries
      .slice(0, 3)
      .map((s, i) => `${i + 1}. ${s && s.date ? `(${s.date}) ` : ''}${String((s && s.summary) || '').trim()}`)
      .filter((x) => x.replace(/^\d+\.\s*/, '').trim());
    if (lines.length) systemPrompt += `\n\n【助手记录的最近讨论摘要】\n${lines.join('\n')}`;
  }

  const convo = history.slice();
  const steps = [];
  const proposals = [];
  let finalText = '';
  let usage = null;
  let model = cfg.model_name;
  let truncated = false;

  const maxRounds = Math.max(1, Math.min(AGENT_MAX_ROUNDS, Number(options && options.maxRounds) || AGENT_MAX_ROUNDS));
  const contextSize = () =>
    systemPrompt.length +
    JSON.stringify(agentTools.TOOL_DEFS).length +
    convo.reduce((sum, m) => sum + String(m.content || '').length + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0), 0);

  try {
    for (let round = 0; round < maxRounds; round += 1) {
      if (contextSize() > AGENT_MAX_CONTEXT) {
        finalText = '上下文过大，已停止。请改用更具体的查询，例如先指定某本大纲或某个角色。';
        break;
      }

      const result = await ai.callAIWithTools(systemPrompt, convo, {
        tools: agentTools.TOOL_DEFS,
        maxTokens: Math.max(4096, Number(cfg.max_tokens) || 0)
      });
      usage = result.usage || usage;
      model = result.model || model;
      if (result.finishReason === 'length') truncated = true;

      const calls = result.toolCalls || [];
      if (!calls.length) {
        finalText = result.content || '';
        break;
      }

      convo.push({
        role: 'assistant',
        content: result.content || '',
        tool_calls: calls.map((c) => ({
          id: c.id,
          type: 'function',
          function: { name: c.name, arguments: c.argumentsText || '{}' }
        }))
      });

      const readCalls = calls.filter((c) => agentTools.READ_TOOLS.has(c.name));
      const writeCalls = calls.filter((c) => !agentTools.READ_TOOLS.has(c.name));

      // 只读工具直接执行，把结果回填给模型继续推理
      readCalls.forEach((call) => {
        let content = '';
        try {
          if (!call.args) throw new Error('工具参数不是合法 JSON');
          const data = agentTools.execReadTool(project, call.name, call.args);
          content = JSON.stringify(data);
          steps.push({ tool: call.name, ok: true, summary: `读取成功（${content.length} 字符）` });
        } catch (err) {
          content = JSON.stringify({ error: err.message });
          steps.push({ tool: call.name, ok: false, summary: err.message });
        }
        convo.push({
          role: 'tool',
          tool_call_id: call.id,
          name: call.name,
          content: String(content).slice(0, 20000)
        });
      });

      // 出现写操作就不再继续：转成提案交给用户确认，绝不在这里落库
      if (writeCalls.length) {
        writeCalls.slice(0, 20).forEach((call, index) => {
          const resolved = call.args
            ? agentTools.resolveProposal(project, call.name, call.args)
            : { ...agentTools.resolveProposal(project, call.name, {}), valid: false, error: '工具参数不是合法 JSON' };
          // args 必须一起返回，前端执行时依赖它；只给出预览信息无法落库
          proposals.push({ id: `p${index + 1}`, tool: call.name, ...resolved, args: call.args || {} });
        });
        finalText = result.content || '已生成操作清单，请确认后执行。';
        break;
      }
    }

    if (!finalText && proposals.length) finalText = '已生成操作清单，请确认后执行。';
    if (!finalText) finalText = '已读取数据，但模型没有给出结论。请换一种更具体的说法，或先指定大纲/章节。';

    recordHistory('agent_ops', model, finalText, usage);
    ok(res, { reply: finalText, steps, proposals, usage, model, truncated });
  } catch (err) {
    fail(res, 502, err.message);
  }
});

/* ======================================================================
 * AI 历史与提示词管理
 * ==================================================================== */

app.get('/api/ai/history', (req, res) => ok(res, store.readHistory().items));

app.get('/api/ai/prompts', (req, res) => ok(res, ai.loadPrompts()));

app.put('/api/ai/prompts', (req, res) => {
  try {
    ok(res, ai.savePrompts(req.body));
  } catch (err) {
    fail(res, 400, err.message);
  }
});

/* ======================================================================
 * 启动
 * ==================================================================== */

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return fail(res, 404, '接口不存在');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  小说创作工具已启动：http://localhost:${PORT}\n`);
  const cfg = ai.publicConfig();
  console.log(`  AI 状态：${cfg.ready ? `已就绪（${cfg.model_name}）` : '未启用 / 未配置'}`);
  console.log(`  配置文件：${ai.CONFIG_FILE}\n`);
});
