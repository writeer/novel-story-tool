/**
 * AI 助手工具层
 * ------------------------------------------------------------
 * 只读工具在这里直接执行；写工具只做「解析 + 预览」，绝不落库。
 * 真正的写入由前端确认后调用现有 CRUD 接口完成，保证不会静默改数据。
 */

const MAX_LIST = 100;
const MAX_INDEX_CHARS = 6000;
const MAX_CHAPTER_CONTENT = 8000;

const CHARACTER_FIELDS = {
  role: { type: 'string', description: '定位，如主角/配角/反派' },
  age: { type: 'string' },
  gender: { type: 'string' },
  realm: { type: 'string', description: '境界或等级' },
  personality: { type: 'string' },
  background: { type: 'string' },
  arc: { type: 'string', description: '人物弧光' },
  appearance: { type: 'string' },
  quotes: { type: 'array', items: { type: 'string' } },
  secrets: { type: 'string' },
  bio: { type: 'string', description: '人物小传' },
  notes: { type: 'string' },
  faction: { type: 'string', description: '直属势力名称' },
  factionId: { type: 'string', description: '世界观条目 ID，优先使用索引里的值' },
  factionPath: { type: 'array', items: { type: 'string' }, description: '从大陆到直属势力的名称链' },
  tags: { type: 'array', items: { type: 'string' } }
};

const OUTLINE_NODE_FIELDS = {
  title: { type: 'string' },
  chapter: { type: 'number' },
  summary: { type: 'string' },
  detail: { type: 'string' },
  characters: { type: 'array', items: { type: 'string' }, description: '角色姓名或 ID' },
  location: { type: 'string' },
  time: { type: 'string' },
  foreshadowing: { type: 'string' },
  status: { type: 'string', enum: ['planned', 'writing', 'done'] }
};

const WORLD_FIELDS = {
  name: { type: 'string' },
  category: { type: 'string', enum: ['地理', '势力', '历史', '规则', '战力', '物品', '其他'] },
  description: { type: 'string' },
  tags: { type: 'array', items: { type: 'string' } },
  parent: { type: 'string', description: '上级名称，用于展示' },
  parentId: { type: 'string', description: '上级条目 ID，优先使用' },
  level: { type: 'number' }
};

function fn(name, description, properties, required) {
  return {
    type: 'function',
    function: {
      name,
      description,
      parameters: {
        type: 'object',
        properties: properties || {},
        required: required || []
      }
    }
  };
}

const TOOL_DEFS = [
  fn(
    'get_project_index',
    '获取当前作品的紧凑索引：作品信息、数量统计、大纲、分卷、章节、世界观分类与角色清单。开始任何操作前应先调用它了解现状。',
    {},
    []
  ),
  fn(
    'search_entities',
    '按关键词跨角色、关系、大纲、章节、世界观搜索。适合在不确定名称或 ID 时定位目标。',
    {
      query: { type: 'string', description: '关键词，可为空表示不筛选' },
      kinds: {
        type: 'array',
        items: { type: 'string', enum: ['characters', 'relations', 'outlines', 'chapters', 'world'] }
      }
    },
    ['query']
  ),
  fn(
    'list_characters',
    '列出角色，可按姓名/定位/性格关键词或势力筛选。',
    {
      query: { type: 'string' },
      faction: { type: 'string', description: '势力名称或 factionId' },
      limit: { type: 'number', description: '默认 30，最多 100' }
    },
    []
  ),
  fn(
    'get_character',
    '读取单个角色的完整档案（性格、背景、小传、秘密、外貌、势力等）。character 传姓名或 ID。',
    { character: { type: 'string' } },
    ['character']
  ),
  fn('list_relations', '列出人物关系。', { limit: { type: 'number' } }, []),
  fn('list_outlines', '列出所有大纲（含类型、标题、节点数）。', {}, []),
  fn(
    'get_outline',
    '读取一本大纲的节点。outline 可传大纲 ID 或标题。',
    {
      outline: { type: 'string' },
      chapter: { type: 'number', description: '只看某一章号时传入' },
      include_detail: { type: 'boolean', description: '是否带节点详情，默认 false' }
    },
    ['outline']
  ),
  fn('list_chapters', '列出章节（章节号、标题、所属分卷、字数、状态）。', {}, []),
  fn(
    'get_chapter',
    '读取单章详情。chapter 可传章节 ID、章节号或标题；需要正文时 include_content=true。',
    {
      chapter: { type: 'string' },
      include_content: { type: 'boolean' }
    },
    ['chapter']
  ),
  fn(
    'list_world',
    '列出世界观条目，可按分类或关键词筛选。',
    {
      category: { type: 'string', enum: ['地理', '势力', '历史', '规则', '战力', '物品', '其他'] },
      query: { type: 'string' },
      limit: { type: 'number' }
    },
    []
  ),
  fn(
    'get_world_entry',
    '读取单个世界观条目的完整描述与下级条目。entry 传条目 ID 或名称。',
    { entry: { type: 'string' } },
    ['entry']
  ),

  fn(
    'update_project',
    '修改作品基础信息（名称、简介、题材、核心 CP、篇幅、世界观）。',
    {
      name: { type: 'string' },
      summary: { type: 'string' },
      genre: { type: 'string' },
      coreCouple: { type: 'string' },
      lengthType: { type: 'string', enum: ['long', 'medium', 'short'] },
      worldview: { type: 'string' }
    },
    []
  ),
  fn(
    'create_characters',
    '批量新增角色。姓名必须填写；其余字段可留空。',
    {
      characters: {
        type: 'array',
        items: {
          type: 'object',
          properties: { name: { type: 'string' }, ...CHARACTER_FIELDS },
          required: ['name']
        }
      }
    },
    ['characters']
  ),
  fn(
    'update_character',
    '修改角色卡。character 传角色姓名或 ID，只填写需要修改的字段。',
    { character: { type: 'string' }, ...CHARACTER_FIELDS },
    ['character']
  ),
  fn('delete_character', '删除角色，会同时删除与其相关的所有关系。', { character: { type: 'string' } }, ['character']),
  fn(
    'create_relations',
    '批量新增人物关系。from/to 必须是已有角色姓名（同批新建的角色也可以，执行时会按顺序解析）。',
    {
      relations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            from: { type: 'string' },
            to: { type: 'string' },
            type: { type: 'string' },
            description: { type: 'string' },
            strength: { type: 'number' }
          },
          required: ['from', 'to']
        }
      }
    },
    ['relations']
  ),
  fn(
    'update_relation',
    '修改关系。relation_id 优先；也可用 from/to 姓名定位。',
    {
      relation_id: { type: 'string' },
      from: { type: 'string' },
      to: { type: 'string' },
      type: { type: 'string' },
      description: { type: 'string' },
      strength: { type: 'number' }
    },
    []
  ),
  fn('delete_relation', '删除关系。relation_id 优先；也可用 from/to 姓名定位。', {
    relation_id: { type: 'string' },
    from: { type: 'string' },
    to: { type: 'string' }
  }, []),
  fn(
    'create_outline',
    '新建一本大纲。type 取 master/plot/detail/character/bio/setting/custom。',
    {
      type: { type: 'string', enum: ['master', 'plot', 'detail', 'character', 'bio', 'setting', 'custom'] },
      title: { type: 'string' },
      description: { type: 'string' }
    },
    ['title']
  ),
  fn(
    'update_outline',
    '修改大纲设置（标题、类型、说明）。outline 传大纲 ID 或标题。',
    {
      outline: { type: 'string' },
      type: { type: 'string', enum: ['master', 'plot', 'detail', 'character', 'bio', 'setting', 'custom'] },
      title: { type: 'string' },
      description: { type: 'string' }
    },
    ['outline']
  ),
  fn('delete_outline', '删除一本大纲（不能删除最后一本）。outline 传大纲 ID 或标题。', {
    outline: { type: 'string' }
  }, ['outline']),
  fn(
    'create_outline_nodes',
    '在指定大纲里批量新增节点。outline 传大纲 ID 或标题。',
    {
      outline: { type: 'string' },
      nodes: {
        type: 'array',
        items: {
          type: 'object',
          properties: OUTLINE_NODE_FIELDS,
          required: ['title']
        }
      }
    },
    ['outline', 'nodes']
  ),
  fn(
    'update_outline_node',
    '修改大纲节点。outline 传大纲 ID 或标题；node_id 或 node_title 定位节点。',
    { outline: { type: 'string' }, node_id: { type: 'string' }, node_title: { type: 'string' }, ...OUTLINE_NODE_FIELDS },
    ['outline']
  ),
  fn('delete_outline_node', '删除大纲节点。', {
    outline: { type: 'string' },
    node_id: { type: 'string' },
    node_title: { type: 'string' }
  }, ['outline']),
  fn('create_volume', '新建分卷。', { title: { type: 'string' } }, ['title']),
  fn('update_volume', '重命名分卷。volume 传分卷 ID 或标题。', {
    volume: { type: 'string' },
    title: { type: 'string' }
  }, ['volume', 'title']),
  fn('delete_volume', '删除分卷，卷内章节会回到未分卷，正文不删除。', {
    volume: { type: 'string' }
  }, ['volume']),
  fn(
    'create_chapter',
    '新建章节。volume 可传分卷 ID 或标题；chapter 为章节号，缺省追加到末尾。',
    {
      title: { type: 'string' },
      chapter: { type: 'number' },
      volume: { type: 'string' },
      summary: { type: 'string' },
      content: { type: 'string' }
    },
    ['title']
  ),
  fn(
    'update_chapter',
    '修改章节。chapter 传章节 ID、章节号或标题；正文、摘要、标题、分卷、状态均可改。',
    {
      chapter: { type: 'string' },
      title: { type: 'string' },
      number: { type: 'number', description: '新章节号' },
      volume: { type: 'string' },
      summary: { type: 'string' },
      content: { type: 'string' },
      status: { type: 'string', enum: ['draft', 'revising', 'done'] }
    },
    ['chapter']
  ),
  fn('delete_chapter', '删除章节，正文会一并删除。', { chapter: { type: 'string' } }, ['chapter']),
  fn(
    'create_world_entries',
    '批量新增世界观条目。parent 为上级名称，parentId 优先使用索引里的 ID。',
    {
      entries: {
        type: 'array',
        items: {
          type: 'object',
          properties: { name: { type: 'string' }, ...WORLD_FIELDS },
          required: ['name']
        }
      }
    },
    ['entries']
  ),
  fn(
    'update_world_entry',
    '修改世界观条目。entry 传条目 ID 或名称。',
    { entry: { type: 'string' }, ...WORLD_FIELDS },
    ['entry']
  ),
  fn('delete_world_entry', '删除世界观条目。entry 传条目 ID 或名称。', {
    entry: { type: 'string' }
  }, ['entry'])
];

const READ_TOOLS = new Set([
  'get_project_index',
  'search_entities',
  'list_characters',
  'get_character',
  'list_relations',
  'list_outlines',
  'get_outline',
  'list_chapters',
  'get_chapter',
  'list_world',
  'get_world_entry'
]);

const TOOL_LABELS = {
  get_project_index: '读取作品索引',
  search_entities: '搜索作品内容',
  list_characters: '列出角色',
  get_character: '读取角色档案',
  list_relations: '列出人物关系',
  list_outlines: '列出大纲',
  get_outline: '读取大纲节点',
  list_chapters: '列出章节',
  get_chapter: '读取章节',
  list_world: '列出世界观',
  get_world_entry: '读取世界观条目',
  update_project: '修改作品信息',
  create_characters: '新增角色',
  update_character: '修改角色',
  delete_character: '删除角色',
  create_relations: '新增人物关系',
  update_relation: '修改人物关系',
  delete_relation: '删除人物关系',
  create_outline: '新建大纲',
  update_outline: '修改大纲',
  delete_outline: '删除大纲',
  create_outline_nodes: '新增大纲节点',
  update_outline_node: '修改大纲节点',
  delete_outline_node: '删除大纲节点',
  create_volume: '新建分卷',
  update_volume: '重命名分卷',
  delete_volume: '删除分卷',
  create_chapter: '新建章节',
  update_chapter: '修改章节',
  delete_chapter: '删除章节',
  create_world_entries: '新增世界观条目',
  update_world_entry: '修改世界观条目',
  delete_world_entry: '删除世界观条目'
};

/* ------------------------------ 通用工具 ------------------------------ */

function str(v) {
  return String(v == null ? '' : v).trim();
}

function clip(text, max) {
  const s = String(text == null ? '' : text);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function isHighRisk(tool) {
  return /^delete_/.test(tool);
}

function charName(project, id) {
  const c = (project.characters || []).find((x) => x.id === id);
  return c ? c.name : '';
}

function matchCharacter(project, ref) {
  const key = str(ref);
  if (!key) return { item: null, matches: [] };
  const byId = (project.characters || []).find((c) => c.id === key);
  if (byId) return { item: byId, matches: [byId] };
  const matches = (project.characters || []).filter((c) => c.name === key);
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

function matchOutline(project, ref) {
  const key = str(ref);
  if (!key) return { item: null, matches: [] };
  const byId = (project.outlines || []).find((o) => o.id === key);
  if (byId) return { item: byId, matches: [byId] };
  const matches = (project.outlines || []).filter((o) => o.title === key);
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

function matchVolume(project, ref) {
  const key = str(ref);
  if (!key) return { item: null, matches: [] };
  const byId = (project.volumes || []).find((v) => v.id === key);
  if (byId) return { item: byId, matches: [byId] };
  const matches = (project.volumes || []).filter((v) => v.title === key);
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

function matchChapter(project, ref) {
  const key = str(ref);
  if (!key) return { item: null, matches: [] };
  const byId = (project.chapters || []).find((c) => c.id === key);
  if (byId) return { item: byId, matches: [byId] };
  if (/^\d+$/.test(key)) {
    const byNumber = (project.chapters || []).filter((c) => Number(c.chapter) === Number(key));
    if (byNumber.length === 1) return { item: byNumber[0], matches: byNumber };
  }
  const matches = (project.chapters || []).filter((c) => c.title === key);
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

function matchWorld(project, ref) {
  const key = str(ref);
  if (!key) return { item: null, matches: [] };
  const byId = (project.world || []).find((w) => w.id === key);
  if (byId) return { item: byId, matches: [byId] };
  const matches = (project.world || []).filter((w) => w.name === key);
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

function matchRelation(project, args) {
  const id = str(args.relation_id);
  if (id) {
    const item = (project.relations || []).find((r) => r.id === id);
    return { item: item || null, matches: item ? [item] : [] };
  }
  const from = str(args.from);
  const to = str(args.to);
  if (!from || !to) return { item: null, matches: [] };
  const matches = (project.relations || []).filter((r) => {
    const a = charName(project, r.from);
    const b = charName(project, r.to);
    return (a === from && b === to) || (a === to && b === from);
  });
  return { item: matches.length === 1 ? matches[0] : null, matches };
}

/* ------------------------------ 作品索引 ------------------------------ */

const WORLD_CATEGORIES = ['地理', '势力', '历史', '规则', '战力', '物品', '其他'];

/**
 * 生成给模型看的紧凑索引。
 * 角色/关系过多时只给计数与少量样本，模型需要时再用 list_* / search_entities 查。
 */
function buildProjectIndex(project) {
  const characters = project.characters || [];
  const relations = project.relations || [];
  const chapters = project.chapters || [];
  const volumes = project.volumes || [];
  const outlines = project.outlines || [];
  const world = project.world || [];

  const index = {
    works: {
      id: project.id,
      name: project.name,
      genre: project.genre || '',
      lengthType: project.lengthType || 'long',
      coreCouple: project.coreCouple || '',
      summary: clip(project.summary || '', 200)
    },
    counts: {
      characters: characters.length,
      relations: relations.length,
      outlines: outlines.length,
      outlineNodes: outlines.reduce((sum, o) => sum + (o.nodes || []).length, 0),
      volumes: volumes.length,
      chapters: chapters.length,
      world: world.length
    },
    outlines: outlines.map((o) => {
      const nums = (o.nodes || []).map((n) => Number(n.chapter) || 0).filter(Boolean);
      return {
        id: o.id,
        type: o.type,
        title: o.title,
        nodeCount: (o.nodes || []).length,
        chapterRange: nums.length ? `${Math.min(...nums)}-${Math.max(...nums)}` : ''
      };
    }),
    volumes: volumes
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((v) => ({
        id: v.id,
        title: v.title,
        chapterCount: chapters.filter((c) => c.volumeId === v.id).length
      })),
    maps: (project.maps || []).map((m) => ({
      id: m.id,
      name: m.name,
      hasImage: Boolean(m.image),
      factions: (m.factions || []).length,
      regions: (m.regions || []).length,
      markers: (m.markers || []).length
    })),
    chapters: chapters
      .slice()
      .sort((a, b) => (a.chapter || 0) - (b.chapter || 0))
      .slice(0, 120)
      .map((c) => ({
        id: c.id,
        chapter: c.chapter,
        title: c.title,
        volumeId: c.volumeId || '',
        status: c.status || 'draft',
        wordCount: c.wordCount || 0
      })),
    world: {
      categories: WORLD_CATEGORIES.reduce((acc, cat) => {
        acc[cat] = world.filter((w) => w.category === cat).length;
        return acc;
      }, {}),
      top: world
        .filter((w) => !w.parentId)
        .slice(0, 30)
        .map((w) => ({ id: w.id, name: w.name, category: w.category }))
    }
  };

  if (characters.length <= 120) {
    index.characters = characters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role || '',
      factionId: c.factionId || ''
    }));
  } else {
    index.characters = {
      truncated: true,
      note: `角色共 ${characters.length} 个，未全部列出；请用 list_characters 或 search_entities 查询`,
      sample: characters.slice(0, 30).map((c) => ({ id: c.id, name: c.name, role: c.role || '' }))
    };
  }

  if (relations.length <= 80) {
    index.relations = relations.map((r) => ({
      id: r.id,
      from: charName(project, r.from),
      to: charName(project, r.to),
      type: r.type || ''
    }));
  } else {
    index.relations = { truncated: true, count: relations.length };
  }

  // 控制体积：超限时逐步丢掉次要信息
  if (JSON.stringify(index).length > MAX_INDEX_CHARS) {
    index.chapters = index.chapters.slice(0, 40);
    index.world.top = index.world.top.slice(0, 10);
    index.relations = { truncated: true, count: relations.length };
  }
  if (JSON.stringify(index).length > MAX_INDEX_CHARS && Array.isArray(index.characters)) {
    index.characters = {
      truncated: true,
      note: '角色较多，请用 search_entities 或 list_characters 查询',
      count: characters.length
    };
  }
  return index;
}

function toolCatalog() {
  return TOOL_DEFS.map((t) => {
    const name = t.function.name;
    return {
      name,
      label: TOOL_LABELS[name] || name,
      kind: READ_TOOLS.has(name) ? 'read' : 'write',
      risk: READ_TOOLS.has(name) ? 'low' : isHighRisk(name) ? 'high' : 'medium',
      description: t.function.description
    };
  });
}

/* ------------------------------ 只读工具执行 ------------------------------ */

function listResult(items, total) {
  const list = items.slice(0, MAX_LIST);
  return { total, items: list, truncated: list.length < total };
}

function execReadTool(project, name, args) {
  const a = args || {};
  if (name === 'get_project_index') return buildProjectIndex(project);

  if (name === 'search_entities') {
    const q = str(a.query).toLowerCase();
    const kinds = Array.isArray(a.kinds) && a.kinds.length ? a.kinds : ['characters', 'relations', 'outlines', 'chapters', 'world'];
    const hits = [];
    const hit = (kind, id, title, extra) => {
      if (hits.length >= 40) return;
      if (q && !String(title + ' ' + (extra || '')).toLowerCase().includes(q)) return;
      hits.push({ kind, id, title, extra: clip(extra || '', 100) });
    };
    if (kinds.includes('characters')) {
      (project.characters || []).forEach((c) =>
        hit('character', c.id, c.name, [c.role, c.realm, c.faction, c.personality, c.background, c.bio].filter(Boolean).join(' '))
      );
    }
    if (kinds.includes('relations')) {
      (project.relations || []).forEach((r) =>
        hit('relation', r.id, `${charName(project, r.from)} → ${charName(project, r.to)}`, `${r.type || ''} ${r.description || ''}`)
      );
    }
    if (kinds.includes('outlines')) {
      (project.outlines || []).forEach((o) => {
        hit('outline', o.id, o.title, `${o.type} ${o.description || ''}`);
        (o.nodes || []).forEach((n) => hit('outline_node', n.id, n.title, `${n.summary || ''} ${n.detail || ''}`));
      });
    }
    if (kinds.includes('chapters')) {
      (project.chapters || []).forEach((c) => hit('chapter', c.id, `第 ${c.chapter} 章 · ${c.title}`, c.summary || ''));
    }
    if (kinds.includes('world')) {
      (project.world || []).forEach((w) => hit('world', w.id, w.name, `${w.category || ''} ${w.description || ''}`));
    }
    return { query: a.query || '', count: hits.length, items: hits };
  }

  if (name === 'list_characters') {
    const q = str(a.query).toLowerCase();
    const faction = str(a.faction);
    const all = (project.characters || []).filter((c) => {
      if (faction && c.factionId !== faction && c.faction !== faction && !(c.factionPath || []).includes(faction)) return false;
      if (!q) return true;
      return [c.name, c.role, c.realm, c.personality, c.background, c.bio, c.notes, (c.factionPath || []).join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    const limit = Math.max(1, Math.min(MAX_LIST, Number(a.limit) || 30));
    return {
      total: all.length,
      items: all.slice(0, limit).map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role || '',
        realm: c.realm || '',
        faction: (c.factionPath || []).join(' > ') || c.faction || '',
        personality: clip(c.personality || '', 60),
        background: clip(c.background || '', 80)
      })),
      truncated: all.length > limit
    };
  }

  if (name === 'get_character') {
    const found = matchCharacter(project, a.character);
    if (!found.item) {
      throw new Error(found.matches.length > 1 ? '同名角色不止一个，请改用角色 ID' : `找不到角色「${a.character}」`);
    }
    const c = found.item;
    return {
      id: c.id,
      name: c.name,
      role: c.role || '',
      age: c.age || '',
      gender: c.gender || '',
      realm: c.realm || '',
      faction: c.faction || '',
      factionPath: c.factionPath || [],
      personality: clip(c.personality || '', 300),
      background: clip(c.background || '', 500),
      arc: clip(c.arc || '', 300),
      appearance: clip(c.appearance || '', 300),
      quotes: c.quotes || [],
      secrets: clip(c.secrets || '', 300),
      bio: clip(c.bio || '', 1200),
      notes: clip(c.notes || '', 300),
      tags: c.tags || []
    };
  }

  if (name === 'list_relations') {
    const limit = Math.max(1, Math.min(MAX_LIST, Number(a.limit) || MAX_LIST));
    const all = project.relations || [];
    return {
      total: all.length,
      items: all.slice(0, limit).map((r) => ({
        id: r.id,
        from: charName(project, r.from),
        to: charName(project, r.to),
        type: r.type || '',
        description: clip(r.description || '', 80),
        strength: r.strength
      })),
      truncated: all.length > limit
    };
  }

  if (name === 'list_outlines') {
    return (project.outlines || []).map((o) => ({
      id: o.id,
      type: o.type,
      title: o.title,
      description: clip(o.description || '', 80),
      nodeCount: (o.nodes || []).length
    }));
  }

  if (name === 'get_outline') {
    const found = matchOutline(project, a.outline);
    if (!found.item) {
      throw new Error(found.matches.length > 1 ? '大纲标题重复，请改用大纲 ID' : `找不到大纲「${a.outline}」`);
    }
    const ol = found.item;
    const chapter = Number(a.chapter);
    const nodes = (ol.nodes || [])
      .filter((n) => !chapter || Number(n.chapter) === chapter)
      .sort((x, y) => (x.chapter || 0) - (y.chapter || 0))
      .slice(0, MAX_LIST)
      .map((n) => ({
        id: n.id,
        title: n.title,
        chapter: n.chapter,
        summary: clip(n.summary || '', 120),
        characters: (n.characters || []).map((id) => charName(project, id) || id),
        location: n.location || '',
        time: n.time || '',
        foreshadowing: clip(n.foreshadowing || '', 80),
        status: n.status || 'planned',
        detail: a.include_detail ? clip(n.detail || '', 500) : undefined
      }));
    return {
      id: ol.id,
      type: ol.type,
      title: ol.title,
      description: ol.description || '',
      total: (ol.nodes || []).length,
      nodes,
      truncated: (ol.nodes || []).length > nodes.length
    };
  }

  if (name === 'list_chapters') {
    const volumes = project.volumes || [];
    return (project.chapters || [])
      .slice()
      .sort((x, y) => (x.chapter || 0) - (y.chapter || 0))
      .map((c) => ({
        id: c.id,
        chapter: c.chapter,
        title: c.title,
        volume: (volumes.find((v) => v.id === c.volumeId) || {}).title || '未分卷',
        volumeId: c.volumeId || '',
        status: c.status || 'draft',
        wordCount: c.wordCount || 0,
        summary: clip(c.summary || '', 80)
      }));
  }

  if (name === 'get_chapter') {
    const found = matchChapter(project, a.chapter);
    if (!found.item) {
      throw new Error(found.matches.length > 1 ? '匹配到多个章节，请改用章节 ID' : `找不到章节「${a.chapter}」`);
    }
    const c = found.item;
    return {
      id: c.id,
      chapter: c.chapter,
      title: c.title,
      volumeId: c.volumeId || '',
      status: c.status || 'draft',
      wordCount: c.wordCount || 0,
      summary: c.summary || '',
      content: a.include_content ? clip(c.content || '', MAX_CHAPTER_CONTENT) : undefined,
      contentTruncated: a.include_content ? (c.content || '').length > MAX_CHAPTER_CONTENT : false
    };
  }

  if (name === 'list_world') {
    const category = str(a.category);
    const q = str(a.query).toLowerCase();
    const limit = Math.max(1, Math.min(MAX_LIST, Number(a.limit) || 30));
    const all = (project.world || []).filter((w) => {
      if (category && w.category !== category) return false;
      if (!q) return true;
      return String(w.name + ' ' + (w.description || '')).toLowerCase().includes(q);
    });
    return {
      total: all.length,
      items: all.slice(0, limit).map((w) => ({
        id: w.id,
        name: w.name,
        category: w.category,
        parent: w.parent || '',
        parentId: w.parentId || '',
        tags: w.tags || [],
        description: clip(w.description || '', 100)
      })),
      truncated: all.length > limit
    };
  }

  if (name === 'get_world_entry') {
    const found = matchWorld(project, a.entry);
    if (!found.item) {
      throw new Error(found.matches.length > 1 ? '同名条目不止一个，请改用条目 ID' : `找不到世界观条目「${a.entry}」`);
    }
    const w = found.item;
    return {
      id: w.id,
      name: w.name,
      category: w.category || '',
      parent: w.parent || '',
      parentId: w.parentId || '',
      tags: w.tags || [],
      level: w.level || 1,
      description: clip(w.description || '', 1200),
      children: (project.world || [])
        .filter((x) => x.parentId === w.id)
        .slice(0, 30)
        .map((x) => ({ id: x.id, name: x.name }))
    };
  }

  throw new Error(`未知的只读工具：${name}`);
}

/* ------------------------------ 写操作提案 ------------------------------ */

const CHARACTER_LABELS = {
  name: '姓名',
  role: '定位',
  age: '年龄',
  gender: '性别',
  realm: '境界',
  personality: '性格',
  background: '背景',
  arc: '人物弧光',
  appearance: '外貌',
  quotes: '台词',
  secrets: '秘密',
  bio: '人物小传',
  notes: '备注',
  faction: '直属势力',
  factionId: '势力 ID',
  factionPath: '势力路径',
  tags: '标签'
};

const OUTLINE_LABELS = { type: '类型', title: '标题', description: '说明' };
const NODE_LABELS = {
  title: '标题',
  chapter: '章节号',
  summary: '概述',
  detail: '详情',
  characters: '关联角色',
  location: '地点',
  time: '时间',
  foreshadowing: '伏笔',
  status: '状态'
};
const WORLD_LABELS = {
  name: '名称',
  category: '分类',
  description: '描述',
  tags: '标签',
  parent: '上级名称',
  parentId: '上级 ID',
  level: '层级'
};
const PROJECT_LABELS = {
  name: '作品名',
  summary: '一句话梗概',
  genre: '题材',
  coreCouple: '核心 CP',
  lengthType: '篇幅',
  worldview: '世界观'
};
const VOLUME_LABELS = { title: '分卷名' };
const CHAPTER_LABELS = {
  title: '标题',
  chapter: '章节号',
  volumeId: '所属分卷',
  summary: '摘要',
  content: '正文',
  status: '状态'
};

function invalid(message, extra) {
  return Object.assign(
    {
      valid: false,
      error: message,
      risk: 'medium',
      warnings: extra && extra.warnings ? extra.warnings : [],
      changes: [],
      resolved: {},
      checkedByDefault: false
    },
    extra || {}
  );
}

function fmt(v) {
  if (Array.isArray(v)) return v.join('、');
  if (v == null) return '';
  return clip(String(v), 120);
}

/** 生成 before → after 差异；只比较 args 里真正出现的字段 */
function diffFields(current, args, labels) {
  const changes = [];
  Object.keys(labels).forEach((key) => {
    if (args[key] === undefined) return;
    const before = current ? current[key] : '';
    const after = args[key];
    if (JSON.stringify(before == null ? '' : before) === JSON.stringify(after == null ? '' : after)) return;
    changes.push({ field: key, label: labels[key], before: fmt(before), after: fmt(after) });
  });
  return changes;
}

function pickFields(args, labels) {
  const out = {};
  Object.keys(labels).forEach((key) => {
    if (args[key] !== undefined) out[key] = args[key];
  });
  return out;
}

function resolveProposal(project, tool, args) {
  const a = args || {};
  const risk = isHighRisk(tool) ? 'high' : 'medium';
  const base = {
    tool,
    risk,
    valid: true,
    error: '',
    warnings: [],
    changes: [],
    resolved: {},
    checkedByDefault: risk !== 'high'
  };

  if (tool === 'update_project') {
    const fields = pickFields(a, PROJECT_LABELS);
    if (!Object.keys(fields).length) return invalid('没有需要修改的作品字段');
    if (fields.lengthType && !['long', 'medium', 'short'].includes(fields.lengthType)) {
      return invalid('篇幅只能是 long / medium / short');
    }
    return {
      ...base,
      title: `修改作品信息 · ${project.name}`,
      summary: Object.keys(fields).map((k) => PROJECT_LABELS[k]).join('、'),
      changes: diffFields(project, fields, PROJECT_LABELS),
      resolved: { projectId: project.id },
      checkedByDefault: true
    };
  }

  if (tool === 'create_characters') {
    const list = Array.isArray(a.characters) ? a.characters : [];
    if (!list.length) return invalid('没有提供角色');
    const warnings = [];
    const names = [];
    list.forEach((c) => {
      const name = str(c && c.name);
      if (!name) return;
      if ((project.characters || []).some((x) => x.name === name)) warnings.push(`角色「${name}」已存在，可能重名`);
      if (names.includes(name)) warnings.push(`本次提交里重复出现「${name}」`);
      names.push(name);
    });
    if (!names.length) return invalid('角色姓名不能为空');
    return {
      ...base,
      title: `新增 ${names.length} 个角色`,
      summary: names.join('、'),
      warnings,
      resolved: { names }
    };
  }

  if (tool === 'update_character') {
    const found = matchCharacter(project, a.character);
    if (!found.item) {
      if (found.matches.length > 1) return invalid('同名角色不止一个，请改用角色 ID');
      return invalid(`找不到角色「${a.character}」，如果是要新建请使用 create_characters`);
    }
    const fields = pickFields(a, CHARACTER_LABELS);
    delete fields.name; // 改名单独校验
    const nextName = str(a.name);
    if (nextName) {
      if ((project.characters || []).some((c) => c.id !== found.item.id && c.name === nextName)) {
        return invalid(`角色名「${nextName}」已被占用`);
      }
      fields.name = nextName;
    }
    if (!Object.keys(fields).length) return invalid('没有需要修改的角色字段');
    return {
      ...base,
      title: `修改角色 · ${found.item.name}`,
      summary: Object.keys(fields).map((k) => CHARACTER_LABELS[k]).join('、'),
      changes: diffFields(found.item, fields, CHARACTER_LABELS),
      resolved: { characterId: found.item.id }
    };
  }

  if (tool === 'delete_character') {
    const found = matchCharacter(project, a.character);
    if (!found.item) return invalid(`找不到角色「${a.character}」`);
    const related = (project.relations || []).filter((r) => r.from === found.item.id || r.to === found.item.id);
    return {
      ...base,
      title: `删除角色 · ${found.item.name}`,
      summary: `将同时删除 ${related.length} 条相关关系`,
      warnings: related.length ? [`关联关系会被一并删除：${related.map((r) => `${charName(project, r.from)}→${charName(project, r.to)}`).join('；')}`] : [],
      resolved: { characterId: found.item.id },
      checkedByDefault: false
    };
  }

  if (tool === 'create_relations') {
    const list = Array.isArray(a.relations) ? a.relations : [];
    if (!list.length) return invalid('没有提供关系');
    const warnings = [];
    const rows = [];
    let duplicate = false;
    list.forEach((r) => {
      const fromName = str(r && r.from);
      const toName = str(r && r.to);
      if (!fromName || !toName) return;
      if (fromName === toName) {
        warnings.push(`「${fromName}」不能与自己建立关系`);
        return;
      }
      const from = matchCharacter(project, fromName).item;
      const to = matchCharacter(project, toName).item;
      if (!from || !to) warnings.push(`「${!from ? fromName : toName}」暂不存在，执行时若同批创建会自动解析`);
      if (from && to) {
        const exists = (project.relations || []).some(
          (x) =>
            (x.from === from.id && x.to === to.id) || (x.from === to.id && x.to === from.id)
        );
        if (exists) {
          duplicate = true;
          warnings.push(`「${fromName} → ${toName}」与已有关系重复`);
        }
      }
      rows.push({ from: fromName, to: toName, type: str(r.type) || '朋友', description: str(r.description), strength: Number(r.strength) || 50 });
    });
    if (!rows.length) return invalid('关系两端角色不能为空');
    return {
      ...base,
      title: `新增 ${rows.length} 条人物关系`,
      summary: rows.map((r) => `${r.from}→${r.to}（${r.type}）`).join('；'),
      warnings,
      resolved: { rows },
      checkedByDefault: !duplicate
    };
  }

  if (tool === 'update_relation') {
    const found = matchRelation(project, a);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '匹配到多条关系，请改用 relation_id' : '找不到要修改的关系，请先用 list_relations 查询');
    }
    const fields = {};
    ['type', 'description', 'strength'].forEach((k) => {
      if (a[k] !== undefined) fields[k] = a[k];
    });
    if (a.from !== undefined) {
      const c = matchCharacter(project, a.from).item;
      if (!c) return invalid(`找不到角色「${a.from}」`);
      fields.from = c.id;
    }
    if (a.to !== undefined) {
      const c = matchCharacter(project, a.to).item;
      if (!c) return invalid(`找不到角色「${a.to}」`);
      fields.to = c.id;
    }
    if (!Object.keys(fields).length) return invalid('没有需要修改的关系字段');
    return {
      ...base,
      title: `修改关系 · ${charName(project, found.item.from)} → ${charName(project, found.item.to)}`,
      summary: Object.keys(fields).join('、'),
      changes: diffFields(
        { ...found.item, from: charName(project, found.item.from), to: charName(project, found.item.to) },
        { ...fields, from: fields.from ? charName(project, fields.from) : undefined, to: fields.to ? charName(project, fields.to) : undefined },
        { from: '从', to: '到', type: '类型', description: '描述', strength: '强度' }
      ),
      resolved: { relationId: found.item.id }
    };
  }

  if (tool === 'delete_relation') {
    const found = matchRelation(project, a);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '匹配到多条关系，请改用 relation_id' : '找不到要删除的关系');
    }
    return {
      ...base,
      title: `删除关系 · ${charName(project, found.item.from)} → ${charName(project, found.item.to)}`,
      summary: found.item.type || '',
      resolved: { relationId: found.item.id },
      checkedByDefault: false
    };
  }

  if (tool === 'create_outline') {
    const title = str(a.title);
    if (!title) return invalid('大纲标题不能为空');
    return {
      ...base,
      title: `新建大纲 · ${title}`,
      summary: `${a.type || 'custom'}${a.description ? ` · ${clip(a.description, 60)}` : ''}`,
      resolved: { title },
      checkedByDefault: true
    };
  }

  if (tool === 'update_outline') {
    const found = matchOutline(project, a.outline);
    if (!found.item) return invalid(found.matches.length > 1 ? '大纲标题重复，请改用大纲 ID' : `找不到大纲「${a.outline}」`);
    const fields = pickFields(a, OUTLINE_LABELS);
    if (!Object.keys(fields).length) return invalid('没有需要修改的大纲字段');
    return {
      ...base,
      title: `修改大纲 · ${found.item.title}`,
      summary: Object.keys(fields).map((k) => OUTLINE_LABELS[k]).join('、'),
      changes: diffFields(found.item, fields, OUTLINE_LABELS),
      resolved: { outlineId: found.item.id }
    };
  }

  if (tool === 'delete_outline') {
    const found = matchOutline(project, a.outline);
    if (!found.item) return invalid(found.matches.length > 1 ? '大纲标题重复，请改用大纲 ID' : `找不到大纲「${a.outline}」`);
    if ((project.outlines || []).length <= 1) return invalid('项目至少保留一本大纲，不能删除最后一本');
    return {
      ...base,
      title: `删除大纲 · ${found.item.title}`,
      summary: `将删除其下 ${(found.item.nodes || []).length} 个节点`,
      resolved: { outlineId: found.item.id },
      checkedByDefault: false
    };
  }

  if (tool === 'create_outline_nodes') {
    const found = matchOutline(project, a.outline);
    const nodes = Array.isArray(a.nodes) ? a.nodes : [];
    if (!nodes.length) return invalid('没有提供大纲节点');
    const titles = nodes.map((n) => str(n && n.title)).filter(Boolean);
    if (!titles.length) return invalid('节点标题不能为空');
    return {
      ...base,
      title: `新增大纲节点 · ${titles.length} 个`,
      summary: `${a.outline || '指定大纲'}：${titles.join('、')}`,
      warnings: found.item ? [] : [`大纲「${a.outline}」暂不存在，执行时若同批新建会自动解析`],
      resolved: found.item ? { outlineId: found.item.id } : {},
      checkedByDefault: true
    };
  }

  if (tool === 'update_outline_node' || tool === 'delete_outline_node') {
    const found = matchOutline(project, a.outline);
    if (!found.item) {
      return invalid(`找不到大纲「${a.outline}」，请先用 list_outlines 查询`);
    }
    const nodes = found.item.nodes || [];
    let node = null;
    if (a.node_id) node = nodes.find((n) => n.id === a.node_id) || null;
    if (!node && a.node_title) {
      const matches = nodes.filter((n) => n.title === a.node_title);
      if (matches.length > 1) return invalid('同名节点不止一个，请改用 node_id');
      node = matches[0] || null;
    }
    if (!node) return invalid('找不到要操作的大纲节点');
    if (tool === 'delete_outline_node') {
      return {
        ...base,
        title: `删除大纲节点 · ${node.title}`,
        summary: `第 ${node.chapter || '?'} 章`,
        resolved: { outlineId: found.item.id, nodeId: node.id },
        checkedByDefault: false
      };
    }
    const fields = pickFields(a, NODE_LABELS);
    if (!Object.keys(fields).length) return invalid('没有需要修改的节点字段');
    return {
      ...base,
      title: `修改大纲节点 · ${node.title}`,
      summary: Object.keys(fields).map((k) => NODE_LABELS[k]).join('、'),
      changes: diffFields(node, fields, NODE_LABELS),
      resolved: { outlineId: found.item.id, nodeId: node.id }
    };
  }

  if (tool === 'create_volume') {
    const title = str(a.title);
    if (!title) return invalid('分卷名不能为空');
    return { ...base, title: `新建分卷 · ${title}`, summary: title, resolved: { title }, checkedByDefault: true };
  }

  if (tool === 'update_volume') {
    const found = matchVolume(project, a.volume);
    if (!found.item) return invalid(`找不到分卷「${a.volume}」`);
    const title = str(a.title);
    if (!title) return invalid('分卷名不能为空');
    return {
      ...base,
      title: `重命名分卷 · ${found.item.title} → ${title}`,
      summary: title,
      changes: diffFields(found.item, { title }, VOLUME_LABELS),
      resolved: { volumeId: found.item.id }
    };
  }

  if (tool === 'delete_volume') {
    const found = matchVolume(project, a.volume);
    if (!found.item) return invalid(`找不到分卷「${a.volume}」`);
    const count = (project.chapters || []).filter((c) => c.volumeId === found.item.id).length;
    return {
      ...base,
      title: `删除分卷 · ${found.item.title}`,
      summary: count ? `卷内 ${count} 个章节会回到「未分卷」` : '空分卷',
      warnings: count ? [`删除后 ${count} 个章节的 volumeId 会被清空，正文不会删除`] : [],
      resolved: { volumeId: found.item.id },
      checkedByDefault: false
    };
  }

  if (tool === 'create_chapter') {
    const title = str(a.title);
    if (!title) return invalid('章节标题不能为空');
    let volumeId = '';
    if (a.volume !== undefined && str(a.volume)) {
      const found = matchVolume(project, a.volume);
      if (found.item) volumeId = found.item.id;
    }
    return {
      ...base,
      title: `新建章节 · ${title}`,
      summary: a.chapter ? `第 ${a.chapter} 章` : '追加到末尾',
      resolved: { volumeId },
      checkedByDefault: true
    };
  }

  if (tool === 'update_chapter') {
    const found = matchChapter(project, a.chapter);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '匹配到多个章节，请改用章节 ID' : `找不到章节「${a.chapter}」`);
    }
    const fields = {};
    if (a.title !== undefined) fields.title = str(a.title);
    if (a.number !== undefined) fields.chapter = Number(a.number);
    if (a.summary !== undefined) fields.summary = str(a.summary);
    if (a.content !== undefined) fields.content = String(a.content);
    if (a.status !== undefined) fields.status = str(a.status);
    if (a.volume !== undefined) {
      if (!str(a.volume)) fields.volumeId = null;
      else {
        const v = matchVolume(project, a.volume).item;
        if (!v) return invalid(`找不到分卷「${a.volume}」`);
        fields.volumeId = v.id;
      }
    }
    if (!Object.keys(fields).length) return invalid('没有需要修改的章节字段');
    return {
      ...base,
      title: `修改章节 · 第 ${found.item.chapter} 章 ${found.item.title}`,
      summary: Object.keys(fields).map((k) => CHAPTER_LABELS[k]).join('、'),
      changes: diffFields(
        { ...found.item, volumeId: (project.volumes || []).find((v) => v.id === found.item.volumeId)?.title || '未分卷' },
        {
          ...fields,
          volumeId:
            fields.volumeId === null
              ? '未分卷'
              : fields.volumeId
                ? (project.volumes || []).find((v) => v.id === fields.volumeId)?.title || fields.volumeId
                : undefined
        },
        CHAPTER_LABELS
      ),
      resolved: { chapterId: found.item.id }
    };
  }

  if (tool === 'delete_chapter') {
    const found = matchChapter(project, a.chapter);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '匹配到多个章节，请改用章节 ID' : `找不到章节「${a.chapter}」`);
    }
    return {
      ...base,
      title: `删除章节 · 第 ${found.item.chapter} 章 ${found.item.title}`,
      summary: '正文会一并删除，无法恢复',
      warnings: [`${found.item.wordCount || 0} 字的正文会被删除`],
      resolved: { chapterId: found.item.id },
      checkedByDefault: false
    };
  }

  if (tool === 'create_world_entries') {
    const list = Array.isArray(a.entries) ? a.entries : [];
    if (!list.length) return invalid('没有提供世界观条目');
    const names = list.map((x) => str(x && x.name)).filter(Boolean);
    if (!names.length) return invalid('条目名称不能为空');
    const warnings = [];
    names.forEach((name) => {
      if ((project.world || []).some((w) => w.name === name)) warnings.push(`已存在同名条目「${name}」，可能重复`);
    });
    return {
      ...base,
      title: `新增 ${names.length} 条世界观`,
      summary: names.join('、'),
      warnings,
      resolved: { names }
    };
  }

  if (tool === 'update_world_entry') {
    const found = matchWorld(project, a.entry);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '同名条目不止一个，请改用条目 ID' : `找不到世界观条目「${a.entry}」`);
    }
    const fields = pickFields(a, WORLD_LABELS);
    if (!Object.keys(fields).length) return invalid('没有需要修改的世界观字段');
    if (fields.parentId && fields.parentId === found.item.id) return invalid('不能把条目的上级设置为自己');
    return {
      ...base,
      title: `修改世界观 · ${found.item.name}`,
      summary: Object.keys(fields).map((k) => WORLD_LABELS[k]).join('、'),
      changes: diffFields(found.item, fields, WORLD_LABELS),
      resolved: { entryId: found.item.id }
    };
  }

  if (tool === 'delete_world_entry') {
    const found = matchWorld(project, a.entry);
    if (!found.item) {
      return invalid(found.matches.length > 1 ? '同名条目不止一个，请改用条目 ID' : `找不到世界观条目「${a.entry}」`);
    }
    const children = (project.world || []).filter((w) => w.parentId === found.item.id).length;
    return {
      ...base,
      title: `删除世界观 · ${found.item.name}`,
      summary: children ? `有 ${children} 个下级条目，删除后它们会失去上级` : '无下级条目',
      warnings: children ? [`${children} 个下级条目的 parentId 将指向不存在的条目`] : [],
      resolved: { entryId: found.item.id },
      checkedByDefault: false
    };
  }

  return invalid(`不支持的写操作：${tool}`);
}

module.exports = {
  TOOL_DEFS,
  READ_TOOLS,
  toolCatalog,
  buildProjectIndex,
  execReadTool,
  resolveProposal
};
