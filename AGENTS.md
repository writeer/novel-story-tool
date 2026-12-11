# AGENTS.md · 项目总控

> 本文件是本仓库的「总控文档」，任何 AI Agent 或开发者接手本项目时，先读这里。
> 目标：让项目具备**自我进化**能力——每次改动都留下可复用的经验，而不是一次性交付。

---

## 一、项目定位

本地优先的小说创作工作台。核心不是「通用聊天」，而是把 AI 绑定到具体的创作动作上，并让结果能直接落库。

设计原则（改动时不得破坏）：

1. **隐私优先**：密钥、作品数据全部留在本机，无云端中转。
2. **广泛兼容**：只依赖 OpenAI `chat/completions` 协议。
3. **场景化嵌入**：不做通用聊天框，每个 AI 入口对应一个明确创作场景。
4. **结果可落库**：AI 输出必须是结构化 JSON，能自动写入角色 / 关系 / 大纲节点。
5. **可开关**：未配置 AI 时，所有 AI 入口隐藏，手动功能完全可用。
6. **人工审核**：AI 结果先展示、可编辑，确认后才写入，禁止静默覆盖。

---

## 二、技术栈与目录

```
novel-story-tool/
├── package.json            # express + axios
├── server.js               # 后端主程序：基础 API + AI 路由
├── 启动小说工具.ps1        # 双击快捷方式的入口：启服务 + 开浏览器（桌面快捷方式指向它）
├── lib/
│   ├── store.js            # 本地 JSON 存储层（项目 / 角色 / 关系 / 大纲 / 章节 / 世界观 / 历史）
│   ├── agent-tools.js      # AI 助手工具层：工具定义、作品索引、只读执行、写操作提案解析
│   └── ai.js               # AI 底层：配置读写、callAI、流式、工具调用、错误翻译、JSON 解析
├── config/
│   ├── ai-config.json      # 本地密钥（git 忽略，首次启动自动生成）
│   ├── ai-config.example.json
│   └── prompts.json        # 全部场景提示词模板（可改）
├── public/
│   ├── index.html          # 页面骨架与导航
│   ├── style.css           # 基础样式与全部颜色变量
│   ├── views.css           # 写作 / 导图 / 世界观 / 角色详情样式
│   ├── theme.css           # 白天 / 黑夜主题变量覆盖
│   ├── views.js            # 扩展视图：写作工作台、多本大纲（列表/导图）、世界观、角色详情
│   ├── guide.js            # 使用教程页：快速上手、示例模板一键创建、AI 与数据说明
│   ├── templates/
│   │   └── xiuxian.js      # 「诸国之上」修仙设定模板数据（1400+ 条世界观），挂到 window.GUIDE_TEMPLATE_XIUXIAN
│   ├── assistant.js        # AI 助手抽屉：剧情问答 / 使用说明 / 改正文 / 查错别字 / 分析地图（多模式聊天）
│   └── app.js              # 前端通用框架：项目、角色、关系、AI 面板、大纲辅助函数
├── data/                   # 运行时作品数据（git 忽略）
├── works/                  # 章节与大纲的 Markdown 导出（需提交仓库，不忽略）
├── agents/                 # 专项子 Agent 规范
└── AGENTS.md               # 本文件
```

---

## 三、数据模型

`project.json`：

```json
{
  "id": "proj-xxxx",
  "name": "", "summary": "", "genre": "", "coreCouple": "",
  "lengthType": "long|medium|short", "worldview": "",
  "characters": [
    { "id": "char-xxxx", "name": "", "role": "", "age": "", "gender": "",
      "personality": "", "background": "", "arc": "", "appearance": "",
      "quotes": [], "secrets": "", "bio": "", "notes": "",
      "realm": "", "faction": "", "factionId": "", "factionPath": [], "tags": [] }
  ],
  "relations": [
    { "id": "rel-xxxx", "from": "char-a", "to": "char-b",
      "type": "", "description": "", "strength": 50 }
  ],
  "outlines": [
    { "id": "ol-xxxx", "type": "master|plot|detail|character|bio|setting|custom",
      "title": "", "description": "", "createdAt": "", "updatedAt": "",
      "nodes": [
        { "id": "node-xxxx", "title": "", "chapter": 1, "summary": "", "detail": "",
          "characters": ["char-a"], "location": "", "time": "",
          "foreshadowing": "", "status": "planned" }
      ] }
  ],
  "volumes": [
    { "id": "vol-xxxx", "title": "", "order": 1, "createdAt": "" }
  ],
  "chapters": [
    { "id": "chap-xxxx", "title": "", "chapter": 1, "volumeId": "vol-xxxx | null",
      "content": "", "summary": "", "status": "draft", "wordCount": 0, "updatedAt": "",
      "typoMarks": [
        { "id": "typo-xxxx", "original": "", "suggestion": "", "kind": "typo",
          "reason": "", "occurrence": 1, "status": "open|applied|ignored" }
      ] }
  ],
  "world": [
    { "id": "world-xxxx", "name": "", "category": "地理|势力|历史|规则|战力|物品|其他",
      "description": "", "tags": [],
      "parent": "", "parentId": "", "level": 1 }
  ],
  "maps": [
    { "id": "map-xxxx", "name": "", "image": "map-xxxx.png", "imageVersion": 0,
      "width": 1200, "height": 800, "analysis": "",
      "factions": [{ "id": "fac-xxxx", "name": "", "color": "#3b82f6", "note": "" }],
      "regions": [{ "id": "rg-xxxx", "name": "", "factionId": "fac-xxxx",
                    "x": 10, "y": 10, "w": 30, "h": 30 }],
      "markers": [{ "id": "mk-xxxx", "name": "", "factionId": "fac-xxxx",
                    "x": 40, "y": 55, "note": "" }] }
  ],
  "notes": []
}
```

约定：

- 关系两端存**角色 ID**，AI 上下文里转换成姓名，落库时再映射回 ID。
- 人物小传承放在 `character.bio`（长文本，可换行），由角色页「人物小传」模式编辑；角色详情、关系图节点、写作侧栏「出场角色」都复用 `openCharacterDetail()` 展示，不另存副本。
- 大纲可以有**多本**，用 `type` 区分：`master` 剧情总纲、`plot` 剧情大纲、`detail` 细纲、`character` 人物大纲、`bio` 小传、`setting` 设定大纲、`custom` 自定义。
- 每本大纲的 `nodes` 独立存储，节点按 `chapter`（或序号）排序，缺省时追加到该大纲末尾。
- `chapters` 与剧情大纲通过 `chapter` 序号关联：写作时按当前章节号筛选「本章大纲」。
- 章节按分卷组织：`volumes` 独立存储，章节用 `volumeId` 归属；`volumeId` 为空归入「未分卷」。删除分卷只把章节移回未分卷，不删正文。章节排序 = 分卷 `order` → 章节号。
- 「未分卷」是前端虚拟分组，不是真实分卷，不能删除；把章节归入其他分卷或删除章节后，这个分组会自动消失。分卷头提供「?」说明与悬停提示，避免误解。
- `chapter.typoMarks` 存错别字标记：只存原文片段 `original`、第几次出现 `occurrence`、建议 `suggestion` 与状态，不存字符 offset；正文改动后由前端重新定位，找不到即标记失效。
- 地图坐标（`regions` / `markers`）统一用**百分比 0-100** 存储，换底图尺寸或缩放时标记不会错位。底图文件存 `data/<项目ID>/map-<地图ID>.<ext>`，`project.json` 只存文件名与 `imageVersion`（用于突破浏览器缓存）。
- 世界观条目用 `parentId` 表达上级（`parent` 只存上级名称，供展示与导出；`level` 供排序与默认展开）。同名势力可能出现在不同上级下（多个国家都有「度支司」），因此**禁止只按名称建树或反查上级**；只有 `parentId` 缺失的旧数据才回退按 `parent` 名称匹配。
- 角色用 `factionId` 精确归属到世界观条目，`factionPath` 是从大陆到直属势力的名称链（如 `五宗三阁一斋 > 丹鼎宗 > 丹火阁`），用于分组标题、搜索与关系图。`faction` 只存直属势力名称，不能代替 `factionId` 做关联。
- 世界观「层级」视图与关系图的「势力层级」模式共用同一棵势力树：作品为根 → 大陆 → 势力分级 → 角色叶子。两处都必须用 `parentId` 构树，角色挂在 `factionId` 对应节点下，找不到归属时集中到「未归属」。
- `wordCount` 由后端按「去除空白字符后的长度」计算，前端不自行写入。
- 旧项目文件缺少 `chapters` / `world` / `outlines` 时，`readProject()` 会自动补齐；旧 `timeline` 会一次性迁移为第一本 `plot` 大纲并删除旧字段。
- 项目至少保留一本大纲，删除最后一本会被后端拒绝。
- `outline.md` 是 `project.json` 的只读导出，按大纲逐本输出；手改它不会反向同步。
- `lengthType` 取 `long|medium|short`（长篇 / 中篇 / 短篇），旧项目读取时按 `long` 处理；索引与详情都会带上该字段。
- `works/<作品名>/` 是面向 Git 的导出副本：`outline.md` + `chapters/NNN-标题.md`，每次 `writeProject()` 同步；作品改名或删除时清理旧目录。`data/` 始终是唯一数据源。

---

## 四、API 契约

基础：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/projects` | 项目列表 |
| POST | `/api/projects` | 新建项目（含篇幅 `lengthType`） |
| GET | `/api/projects/:id` | 项目详情 |
| PUT | `/api/projects/:id` | 更新名称/简介/题材/CP/篇幅/世界观 |
| DELETE | `/api/projects/:id` | 删除项目 |
| POST | `/api/projects/:id/characters` | 新增角色 |
| POST | `/api/projects/:id/characters/batch` | 批量新增角色 |
| PUT/DELETE | `/api/projects/:id/characters/:cid` | 更新/删除角色 |
| POST | `/api/projects/:id/relations` | 新增关系 |
| POST | `/api/projects/:id/relations/batch` | 批量新增关系 |
| PUT/DELETE | `/api/projects/:id/relations/:rid` | 更新/删除关系 |
| GET | `/api/projects/:id/outlines` | 大纲列表（多本） |
| POST | `/api/projects/:id/outlines` | 新建大纲（类型 + 标题 + 说明） |
| PUT/DELETE | `/api/projects/:id/outlines/:oid` | 更新大纲设置 / 删除大纲 |
| POST | `/api/projects/:id/outlines/:oid/nodes` | 新增大纲节点 |
| POST | `/api/projects/:id/outlines/:oid/nodes/batch` | 批量新增大纲节点 |
| PUT/DELETE | `/api/projects/:id/outlines/:oid/nodes/:nid` | 更新/删除大纲节点（所有字段可改） |
| GET | `/api/projects/:id/chapters` | 章节列表（按章节号排序） |
| POST | `/api/projects/:id/chapters` | 新建章节（可带 `volumeId`） |
| PUT/DELETE | `/api/projects/:id/chapters/:chid` | 更新/删除章节（更新时重算字数，可改 `volumeId`） |
| POST | `/api/projects/:id/volumes` | 新建分卷 |
| PUT/DELETE | `/api/projects/:id/volumes/:vid` | 重命名分卷 / 删除分卷（卷内章节回到未分卷） |
| GET | `/api/projects/:id/world` | 世界观条目列表 |
| POST | `/api/projects/:id/world` | 新增世界观条目 |
| POST | `/api/projects/:id/world/batch` | 批量新增世界观条目（`entries` 最多 800 条，一次写盘） |
| PUT/DELETE | `/api/projects/:id/world/:wid` | 更新/删除世界观条目 |
| POST | `/api/projects/:id/maps` | 新建地图 |
| PUT/DELETE | `/api/projects/:id/maps/:mid` | 更新地图（名称/势力/区域/据点/分析结论）/ 删除地图 |
| POST | `/api/projects/:id/maps/:mid/image` | 上传底图（body 为 `{ dataUrl }`，上限 8MB） |
| GET | `/api/projects/:id/maps/:mid/image` | 读取底图文件 |

AI：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/ai/config` | 脱敏配置（只返回掩码与 ready） |
| PUT | `/api/ai/config` | 更新配置 |
| POST | `/api/ai/test` | 连接测试 |
| POST | `/api/ai/generate` | 非流式生成 |
| POST | `/api/ai/generate/stream` | 流式生成（SSE） |
| POST | `/api/ai/agent` | 助手工具调用：只读自动执行，写操作只返回 proposals |
| GET | `/api/ai/agent/index` | 工具清单与当前作品索引（不触发模型） |
| GET | `/api/ai/history` | 生成历史（最近 100 条） |
| GET/PUT | `/api/ai/prompts` | 读取/保存提示词模板 |

角色接口（新增 / 批量 / 更新）额外接受 `realm`、`faction`、`factionId`、`factionPath`、`tags`；世界观接口（新增 / 批量 / 更新）额外接受 `parent`、`parentId`、`level`。字段白名单集中在 `buildCharacter()` 与 `worldPatchFields()`，新增字段只改这两处。

统一响应：`{ ok: true, data }` 或 `{ ok: false, message }`。

SSE 事件：`{"type":"delta","text":"..."}` / `{"type":"done","raw":"...","parsed":{...},"parseError":""}` / `{"type":"error","message":"..."}` / `[DONE]`。

---

## 五、AI 场景与提示词

所有场景定义在 `config/prompts.json`，键名与前端调用一致：

`outline_generate`、`worldview_expand`、`project_review`、
`character_expand`、`character_contrast`、`character_batch`、
`cp_design`、`relation_advice`、`relation_detect`、`love_triangle`、
`chapter_expand`、`chapter_continue`、`chapter_polish`、`trope_generate`、`foreshadow`、
`fragment_sort`、`consistency_check`、`outline_polish`、`timeline_continue`、
`plot_qa`、`app_help`、`proofread`、`plot_revise`、`map_analyze`、`discussion_summary`、`agent_ops`、`typo_scan`。

`plot_qa`、`app_help`、`proofread`、`discussion_summary`、`agent_ops` 是**纯文本场景**，不套 JSON 约束（前端传 `options.plainText: true`，后端 `buildSystemPrompt` 会跳过 schema 追加）；其余场景一律输出 JSON。

`map_analyze` 支持图像输入：前端把底图缩到 1024px 后以 dataURL 放进 `options.images`，后端按 OpenAI 多模态格式组装 `messages[].content`。模型不支持图像时前端会自动退回纯文字分析并提示用户。上传底图后前端会自动跑一次识图分析（结果仍需勾选确认），模型返回的 `factions` / `regions` / `markers` 带 0-100 百分比坐标，确认后可写入地图并同步生成世界观条目。

统一输出约定（`lib/ai.js` 的 `buildSystemPrompt` 自动追加）：

```json
{
  "title": "标题",
  "content": "Markdown 可读正文",
  "data": { }
}
```

`content` 给人看、可编辑；`data` 给程序落库。任何新增场景都必须同时给出这两个字段。

**新增一个 AI 场景的完整步骤**：

1. 在 `config/prompts.json` 增加 `scenes.<key>`，写 `label`、`system`、`schema`。
2. 前端 `openAIPanel({ scene: key, onSave })` 调用，实现落库逻辑。
3. 若需要新接口，在 `server.js` 增加路由，并在本文件第四节补表格。
4. 更新本文件第六节的「变更日志」。

---

## 六、开发规范

- **中文注释**：新增复杂逻辑必须写中文注释，说明「为什么」而不是「做了什么」。
- **不引入构建步骤**：前端保持原生 HTML/CSS/JS，避免 Node 版本与打包问题。
- **不引数据库**：继续使用 `data/` 下 JSON 文件，`store.js` 的 `writeJson` 已用临时文件 + rename 保证原子性。
- **密钥不外泄**：任何接口不得返回 `api_key` 明文；日志不得打印完整密钥。
- **错误必翻译**：所有模型错误统一走 `friendlyError()`，输出中文可操作提示。
- **不做静默覆盖**：AI 落库前必须有用户确认或显式点击保存。
- **改动要克制**：不新增未被要求的配置项、抽象层与「未来可能用到」的字段。
- **前端按视图分文件**：`app.js` 负责通用框架与项目/角色/关系/AI 面板；`views.js` 负责写作工作台、多本大纲（列表 + 导图）、世界观、角色详情；`guide.js` 负责独立的使用教程页。新增视图在 `renderCurrentView` 的分发表里登记，并同步在 `index.html` 加容器。
- **教程页是独立页面**：`#viewGuide` 不属于项目 tab，由 `guide.js` 的 `openGuide` / `closeGuide` 管理显隐；顶部「使用教程」按钮随时可进，退出时恢复进入前的项目或项目列表。新增示例模板时只需在 `GUIDE_TEMPLATES` 里补数据，创建流程会自动建角色、关系、分卷、章节与大纲节点。
- **大体量模板单独存放**：设定条目上千条时不要在 `guide.js` 里写字面量，放到 `public/templates/<id>.js` 挂到 `window.GUIDE_TEMPLATE_<ID>`，再由 `guide.js` 推入 `GUIDE_TEMPLATES`；导入世界观必须走 `/world/batch` 分批（每批 300 条），禁止逐条 POST。
- **长列表必须分页渲染**：世界观默认每页 20 条，可在 20 / 30 / 50 之间切换（选择存 localStorage），用「上一页 / 下一页」翻页；大纲模式只对当前页的条目按标签分组。筛选、搜索、切换页大小都要把页码重置为 1，避免上千条 DOM 卡住页面。
- **标签筛选在分页前生效**：顶部标签下拉先用标签过滤再分页，切换分类时清空标签，避免出现「分类与标签互斥导致空列表」。大型设定集统一挂在顶层「物品」下，用 `丹药 / 法宝 / 功法 / 妖兽 / 植物` 标签分类；「战力」是独立分类，不与物品混用。
- **导出文件要控体量**：`outline.md` 只做索引，世界观描述超过 120 字符截断；不要让几千条长描述撑大导出文件。
- **大纲节点统一走大纲接口**：新增/更新/删除节点必须带 `outlineId`，禁止再写入已废弃的 `timeline` 字段；AI 落库统一使用 `addOutlineNodes()` 与 `updateOutlineNode()`。
- **写作必须自动保存**：正文编辑采用 1 秒防抖自动保存，切换章节/视图/项目前调用 `WritingView.flush()`，不允许出现「切走即丢失」。
- **写作按分卷组织**：章节必须通过 `volumeId` 归属分卷（可为空 = 未分卷）；新增章节一律走章节接口并带 `volumeId`，禁止在章节对象里写死卷名字符串。
- **AI 改写正文必须走统一入口**：续写 / 扩写 / 润色分别用 `chapter_continue`、`chapter_expand`、`chapter_polish` 场景，结果统一经 `applyEditorContent()` 写回并立即保存，禁止绕过编辑器直接改 `project.json`。
- **地图坐标只用百分比**：新增区域/据点一律存 0-100 的相对坐标，禁止存像素；底图文件由后端管理，前端只通过 `/maps/:mid/image` 读取。上传底图后自动识图的结果必须经过勾选确认才写入；AI 坐标要夹紧到 0-100 并保证矩形落在图内；同步世界观按名称去重。
- **AI 助手是抽屉不是视图**：`assistant.js` 管理 `#aiDrawer`，五种能力（剧情问答、使用说明、改正文、查错别字、分析地图）共用 `assistantState`，每种能力独立线程 `threads[mode]`，避免校对/改写的长文污染剧情问答上下文；剧情问答同时承载系统操作（工具调用），不再单设「系统操作」标签。异步回调结束前 DOM 可能已被切标签或关闭，所有 `finally` 里的 DOM 操作必须判空。布局上只允许 `.qa-messages` 滚动，`.drawer-body` 必须 `overflow: hidden`，否则看建议时整个窗口会随消息上下移动。
- **多轮历史只带最近几轮**：使用说明把最近 6 条消息经 `options.history` 传给后端（`lib/ai.js` 的 `buildRequest` 会截到最后 8 条、单条 4000 字）；剧情问答改用 `/api/ai/agent`，同样只带最近 6 条纯文本消息，工具轨迹由服务端在单次请求内维护。禁止把整章正文反复塞进历史。
- **讨论记忆以摘要为主**：剧情问答与使用说明在关闭抽屉、清空对话、切换作品时，把尚未记录的对话压缩成 3-5 条要点（场景 `discussion_summary`，纯文本），按作品存在 localStorage，最多保留 3 条；新对话只把摘要放进 `context.discussionSummaries`，不再重复携带旧对话原文。另外缓存最近 30 条原文，刷新页面后恢复近期上下文；长对话累积 3 轮自动摘要，抽屉顶部提供「记录本次讨论」按钮。关闭抽屉时要对所有对话能力分别记录，不能只摘要当前标签。摘要按作品与能力隔离，生成期间切换作品只能写回原作品，禁止污染新作品。
- **AI 操作必须走「只读自动 + 写操作确认」**：`/api/ai/agent` 只执行 `READ_TOOLS`；写工具一律转成 proposals 返回，禁止服务端直接落库。写操作由前端勾选确认后调用现有 CRUD 路由，执行前先 `WritingView.flushAsync()`，删除类默认不选并二次确认。
- **工具与字段白名单分开**：工具定义、作品索引、只读执行与提案解析集中在 `lib/agent-tools.js`；落库仍由 `server.js` 的现有路由校验，不允许在工具层绕过白名单。
- **错别字标记只存片段与出现次序**：`chapter.typoMarks` 不存 offset，用 `original + occurrence` 在当前正文里定位；正文改动后找不到的标记显示失效，不能画到错误位置。采用建议必须走章节 PUT 并同步正文与标记，禁止前端直接改 `project.json`。
- **编辑器高亮用镜像层**：正文仍是 textarea，高亮由底层 `.editor-mirror` 渲染，二者字体、行高、内边距、换行必须一致；监听 textarea 滚动同步镜像，按实测滚动条宽度补偿右内边距。
- **同一时刻只允许一个 AI 生成**：`assistantState.busy` 为真时再次触发要给出中文提示，不能静默返回。
- **主题必须走变量**：颜色一律使用 `style.css` 的 CSS 变量；夜间覆盖只写在 `public/theme.css` 的 `html[data-theme="dark"]` 里，禁止在组件样式中硬编码只在浅色下成立的颜色。
- **世界观层级必须按 parentId 建树**：默认只展开到大陆层，深层按需展开；筛选/搜索时保留命中项的祖先链，不能因为筛选把父子关系截断。层级树不分页，卡片与标签视图继续按每页 20 / 30 / 50 分页。
- **角色分组只看 factionId**：角色页按直属势力分组，筛选下拉只列出真正有角色的势力；编辑角色时从世界观条目里选择归属，并同步写入 `factionPath`，禁止让用户手填势力名称。
- **关系图默认是角色网络**：角色节点按一级势力聚类着色，关系用连线表示；支持滚轮缩放、拖拽平移、拖动节点调整位置、点击角色看详情、点击连线编辑关系、点击图例按势力筛选。保留「势力层级」模式作为切换，禁止退回无分组的随机散点布局。
- **works 导出必须幂等**：写文件统一走 `writeIfChanged()` 比较内容；章节文件名按「章节号 + 标题」生成，删除/改名章节或作品时要同步清理旧文件。

---

## 七、自我进化机制

### 7.1 经验记录协议

遇到以下情况，必须在本文件 7.3 追加一条经验（格式：现象 → 根因 → 结论）：

- 模型返回的 JSON 无法解析
- 某类场景提示词效果明显变差
- 流式输出中断或乱码
- 数据落库后出现重复、错位、覆盖
- 兼容性问题（某厂商接口不遵循标准字段）

### 7.2 子 Agent 路由

| 任务类型 | 使用子 Agent | 文件 |
| --- | --- | --- |
| 章节扩写、桥段、伏笔、文风统一 | 改写扩写 Agent | `agents/expand.md` |
| 角色档案、人设一致性、配角团、关系合理化 | 人物梳理 Agent | `agents/character.md` |
| 三幕大纲、时间线节奏、续写、感情线结构 | 剧情结构 Agent | `agents/plot.md` |
| 新增场景、优化 system prompt、调整输出 schema | 提示词工程 Agent | `agents/prompt-engineering.md` |

### 7.3 经验与决策记录

> 新记录追加在表格末尾，不要删除历史。

| 日期 | 现象 | 根因 | 结论 |
| --- | --- | --- | --- |
| 2026-11-26 | 部分模型会在 JSON 外包一层 ```json 代码块 | 模型习惯性使用 Markdown 包裹 | `parseAIJson` 先剥离代码块再截取首尾大括号，保证容错 |
| 2026-11-26 | PowerShell 5 用 `Invoke-RestMethod` 传中文会变成 `????` | 默认按 Latin-1 编码 body | 本地联调接口时用 `[Text.Encoding]::UTF8.GetBytes()` 传 body；服务端本身 UTF-8 正常 |
| 2026-11-26 | `Start-Process` 启动的 node 在命令结束后被回收 | 执行环境隔离进程 | 本地长驻服务用工具的 background 方式启动，不要依赖 Start-Process |
| 2026-11-26 | 思维导图只显示章节分组，剧情节点全部丢失 | 分组时 `groupMap` 与 `groups` 各自 `[]`，节点推进了 map 中的数组，渲染读取的是另一个空数组 | 分组必须只创建一个对象，同时放进 `groups` 与 `groupMap`，避免引用不一致 |
| 2026-11-26 | 写作页在中等宽度下右侧「本章大纲」消失 | 媒体查询直接 `display:none` 隐藏侧栏 | 窄屏应把侧栏改为底部一行而非隐藏，保证核心信息始终可见 |
| 2026-11-26 | 多本大纲改造后，旧 `timeline` 数据在界面上不可见 | 数据结构从单一 timeline 改为 outlines 数组 | 读取时做一次性迁移：旧 timeline 转入第一本 `plot` 大纲并写回、删除旧字段；迁移必须幂等且落盘 |
| 2026-11-26 | 渲染后才生成的 AI 按钮在未配置时仍然显示 | `updateAiVisibility()` 只在启动时执行一次 | 每次 `renderCurrentView()` 结束后都要重新应用 AI 可见性 |
| 2026-11-26 | 自动化浏览器中「夜间模式刷新后丢失」，但本地 Chrome 复测正常 | 自动化浏览器每次导航使用隔离的临时存储上下文，localStorage 不跨导航保留 | 验证 localStorage 相关功能必须用持久化 profile（如带 `--user-data-dir` 的 CDP 会话），不能仅凭临时上下文的测试结论判定失败 |
| 2026-11-26 | 写作侧栏点击「本章大纲」节点报错，节点无法编辑 | 多本大纲改造删除了 `timeline` 字段，但该处仍用 `state.project.timeline.find(...)` | 跨模块引用大纲节点必须用 `locateOutlineNode()`；迁移旧结构后要全局搜索废弃字段名 |
| 2026-11-26 | 识图请求返回 400「invalid image / could not be decoded」 | 测试用的 1×1 像素 PNG 尺寸过小，模型侧解码拒绝 | 验证视觉能力要用真实尺寸图片（几百像素以上），1×1 占位图不能作为失败依据 |
| 2026-11-26 | AI 助手切换标签后控制台报 `Cannot set properties of null` | 流式请求结束时用户已切到另一个标签，`renderXxxTab` 重建了抽屉 DOM，旧节点引用失效 | 所有异步 `finally` 里对 DOM 的写操作都要先取元素再判空，不能缓存跨渲染的节点引用 |
| 2026-11-26 | 页面提示英文 `Failed to fetch`，用户不知道发生了什么 | 后台 node 进程已退出，浏览器 `fetch` 抛的是网络层 TypeError，未经过 `api()` 的 JSON 错误处理 | `fetch` 调用必须包 try/catch 并经 `friendlyFetchError()` 翻译为中文提示；本地服务需在用户自己的终端 `npm start` 常驻 |
| 2026-11-26 | 生成整体大纲时报「AI 返回的内容不是合法 JSON」，原文停在半截 `"background":"陆景` | 输出达到 `max_tokens`（当时 2048）被截断，JSON 天然不完整 | 必须读取 `finish_reason === 'length'` 判断截断，而不是只看解析异常；长输出场景首轮放宽上限，截断再自动重试一次 |
| 2026-11-27 | 从 docx 批量导入设定时，出现「元婴法宝」「地级法宝」这类只描述品阶的假条目 | 原文用独立一行做分级标题，按「短行 = 条目名」的规则会被误判为名称 | 解析分级标题必须先识别「等级/品质/分类标题」形态并跳过，再收条目；导入后统计空描述条目并清理碎片 |
| 2026-11-27 | AI 识图返回的区域坐标可能超出 0-100、缺少宽高，直接落库会画到图外 | 模型给的是估算值，schema 只能约束结构不能约束数值 | 落库前统一夹紧到 0-100，并把 w/h 截到 `100-x` / `100-y` 以内；缺 w/h 时给默认尺寸，面积过小则丢弃 |
| 2026-11-27 | 桌面快捷方式启动后偶尔看不到 AI 助手按钮，刷新才出现 | 浏览器打开时后端尚未监听端口，`/api/ai/config` 首次请求失败，`state.aiConfig.ready` 被永久置为 false | 启动期的配置与项目列表请求要短暂重试；AI 入口可见性不能只依赖一次加载结果 |
| 2026-11-27 | 从 Markdown 导入势力树后，「万佛古寺」「极北冰原」「冰魄殿」等整段节点消失，其下角色全部丢了归属 | 短名过滤把以「万 / 极 / 百」开头的组织名当成句子开头剔除 | 名称长度 ≤ 8 时不套用「动词开头」规则，只对长句生效；改规则后角色归属缺失从 26 个降到 0 |
| 2026-11-27 | 多个国家都有「度支司」「律政司」，按名称建树会把它们串成一个节点 | 同名条目分布在不同上级下，名称不是唯一键 | 层级关系一律存 `parentId`，`parent` 只做展示；角色用 `factionId` 关联，禁止按名称反查 |
| 2026-11-27 | Markdown 与 FreeMind 都描述同一套势力，但 Markdown 丢失了「说明子节点」，只留下部分备注 | Markdown 导出把长说明压成 `note:` 或直接变成列表项，层级与说明混在一起 | 需要完整设定时优先用 FreeMind `.mm`：节点层级与 richcontent 备注一一对应；解析时把说明性子节点并入最近实体的描述，而不是当成人物 |

### 7.4 变更日志

> 每次功能改动追加一条，注明涉及文件。

| 日期 | 版本 | 改动 | 涉及文件 |
| --- | --- | --- | --- |
| 2026-11-26 | 1.0.0 | 初始化项目：项目/角色/关系/时间线 CRUD、本地 JSON 存储、Markdown 大纲导出 | `server.js`、`lib/store.js` |
| 2026-11-26 | 1.0.0 | AI 底层：配置读写、callAI、流式 SSE、错误翻译、JSON 容错解析、Token 估算 | `lib/ai.js`、`config/ai-config.example.json` |
| 2026-11-26 | 1.0.0 | 16 个场景提示词模板 | `config/prompts.json` |
| 2026-11-26 | 1.0.0 | 前端：项目/角色/关系图/时间线 + AI 设置面板 + AI 工具箱 + 场景化 AI 面板 | `public/*` |
| 2026-11-26 | 1.0.0 | AGENTS.md 总控与 4 个专项子 Agent 规范 | `AGENTS.md`、`agents/*` |
| 2026-11-26 | 1.1.0 | 新增写作工作台：章节 CRUD、正文编辑、1 秒防抖自动保存、Ctrl+S、上下章分页、阅读模式、本章大纲与出场角色侧栏 | `server.js`、`lib/store.js`、`public/views.js`、`public/views.css` |
| 2026-11-26 | 1.1.0 | 新增大纲思维导图：作品为根、章节分组、SVG 贝塞尔连线、滚轮缩放、拖拽平移、点击节点编辑 | `public/views.js`、`public/views.css` |
| 2026-11-26 | 1.1.0 | 新增世界观条目管理：六类分类、标签、搜索筛选、卡片 CRUD | `server.js`、`public/views.js` |
| 2026-11-26 | 1.1.0 | 角色卡片新增详情弹窗；项目卡片与概览展示章节数与总字数 | `public/app.js`、`public/views.js` |
| 2026-11-26 | 1.2.0 | 大纲升级为多本：支持剧情总纲/剧情大纲/细纲/人物大纲/小传/设定大纲/自定义，独立新建、设置、删除 | `lib/store.js`、`server.js`、`public/views.js` |
| 2026-11-26 | 1.2.0 | 新增大纲列表页与编辑页：进入 / 退出、列表与导图切换、节点增删改、AI 续写与优化节奏 | `public/views.js`、`public/views.css` |
| 2026-11-26 | 1.2.0 | 节点表单扩展为全字段可改（标题/章节/状态/概述/详情/地点/时间/伏笔/角色） | `public/app.js` |
| 2026-11-26 | 1.2.0 | AI 落库目标从 timeline 改为大纲节点；旧 timeline 数据自动迁移 | `public/app.js`、`lib/store.js` |
| 2026-11-26 | 1.2.0 | 关系图增强：节点点击查看角色详情、关系列表支持删除 | `public/app.js`、`public/views.css` |
| 2026-11-26 | 1.2.0 | 写作侧栏「本章大纲」改读剧情大纲节点 | `public/views.js` |
| 2026-11-26 | 1.3.0 | 章节与大纲导出到 `works/<作品名>/`：章节独立 Markdown，随保存自动增量更新，改名/删除时清理旧文件 | `lib/store.js` |
| 2026-11-26 | 1.3.0 | 作品新增篇幅 `lengthType`（长篇/中篇/短篇）：数据模型、创建/更新接口、新建表单、概览、卡片标签 | `lib/store.js`、`server.js`、`public/app.js`、`public/style.css` |
| 2026-11-26 | 1.3.0 | 角色页新增关键词搜索：姓名/定位/年龄/性别/性格/背景/弧光/外貌/口头禅/秘密/备注，重绘网格保留输入焦点 | `public/app.js`、`public/style.css` |
| 2026-11-26 | 1.3.0 | 白天/黑夜主题：CSS 变量化硬编码颜色、新增 `theme.css`、顶部切换按钮、localStorage 记忆 | `public/index.html`、`public/style.css`、`public/views.css`、`public/theme.css`、`public/app.js` |
| 2026-11-26 | 1.4.0 | 写作升级为「分卷 + 章节」：`volumes` 数据模型、分卷 CRUD 接口、章节 `volumeId`、左侧分卷折叠与卷内新建 | `lib/store.js`、`server.js`、`public/views.js`、`public/views.css` |
| 2026-11-26 | 1.4.0 | 章节创作 AI：新增 `chapter_continue`、`chapter_polish` 场景，写作页提供续写（追加）/扩写（替换选区或整章）/润色（替换整章） | `config/prompts.json`、`public/views.js` |
| 2026-11-26 | 1.4.0 | 大纲导图：节点、章节分组、根节点均可点击编辑，分组可批量改章节号 | `public/views.js`、`public/views.css` |
| 2026-11-26 | 1.4.0 | 修复写作侧栏点击大纲节点报错（残留 `state.project.timeline` 引用） | `public/views.js` |
| 2026-11-26 | 1.5.0 | 新增使用教程页：顶部入口、六节教程内容、锚点导航、3 套示例模板（预览 + 一键创建完整项目） | `public/guide.js`、`public/index.html`、`public/app.js`、`public/views.css` |
| 2026-11-26 | 1.5.1 | 分卷入口更醒目：写作页左侧改为「分卷 / 章节」标题 + 新建分卷/新建章节按钮；概览写作进度增加分卷统计与「去写作 · 分卷管理」入口，并修正该处深色模式对比度 | `public/views.js`、`public/app.js`、`public/views.css`、`public/style.css` |
| 2026-11-26 | 1.6.0 | 新增简易势力地图：多地图、底图上传、势力配色、区域框选、据点标注，坐标按百分比存储 | `lib/store.js`、`server.js`、`public/views.js`、`public/views.css`、`public/index.html` |
| 2026-11-26 | 1.6.0 | AI 支持图像输入：`options.images` 走多模态消息；新增 `map_analyze` 场景识图分析势力并可一键落库 | `lib/ai.js`、`server.js`、`config/prompts.json`、`public/views.js` |
| 2026-11-26 | 1.6.0 | 新增 AI 助手抽屉：剧情问答（纯文本流式）与剧情修改（结果可写回章节正文） | `public/assistant.js`、`public/index.html`、`public/views.css`、`public/app.js` |
| 2026-11-26 | 1.6.1 | 网络异常中文化：`fetch` 失败统一经 `friendlyFetchError()` 提示后端未启动，不再直接显示英文 `Failed to fetch` | `public/app.js` |
| 2026-11-26 | 1.6.2 | 修复长 JSON 输出被截断导致「不是合法 JSON」：默认上限提到 8192，长输出场景强制放宽，检测到 `finish_reason=length` 时自动加长重试一次并给出中文说明 | `lib/ai.js`、`server.js`、`public/app.js`、`config/ai-config.example.json` |
| 2026-11-26 | 1.6.2 | 新增桌面启动方式：`启动小说工具.ps1` 检测端口 → 启动服务 → 打开浏览器，桌面快捷方式指向该脚本 | `启动小说工具.ps1` |
| 2026-11-27 | 1.7.0 | 教程示例模板调整为 3 套：保留「雨停之前」「第二把钥匙」，移除「长夜剑歌」，新增「诸国之上」修仙设定模板（1431 条世界观、15 角色、6 关系、3 本大纲） | `public/guide.js`、`public/templates/xiuxian.js`、`public/index.html` |
| 2026-11-27 | 1.7.0 | 新增世界观批量接口；教程一键创建改为分批导入上千条设定；世界观页改为分页渲染（120/页）；`outline.md` 描述截断到 120 字 | `server.js`、`public/guide.js`、`public/views.js`、`public/views.css`、`lib/store.js` |
| 2026-11-27 | 1.7.1 | 人物关系图对齐导图交互：滚轮缩放、拖拽平移、点击连线直接打开编辑、列表增加编辑按钮；关系表单改为手动输入角色姓名，姓名不存在时保存失败并提示 | `public/app.js`、`README.md` |
| 2026-11-27 | 1.8.0 | 角色档案新增「人物小传」：独立编辑模式（左选角色 + 右长文编辑器，1 秒防抖自动保存），卡片显示小传预览与入口；角色详情、关系图、写作侧栏出场角色均可查看小传 | `public/app.js`、`public/views.js`、`public/style.css`、`public/views.css`、`server.js` |
| 2026-11-27 | 1.9.0 | AI 助手升级为多模式聊天：剧情问答 / 使用说明 / 改正文 / 查错别字 / 分析地图，各模式独立线程；新增 `app_help`、`proofread` 场景；`options.history` 支持多轮对话；改正文改为对话式并保留「写回章节」确认；地图模式只列有底图的地图 | `public/assistant.js`、`public/views.css`、`public/index.html`、`public/app.js`、`lib/ai.js`、`config/prompts.json` |
| 2026-11-27 | 1.9.1 | 示例模板「雨停之前」替换为「生死簿上无名之人」：地府 / 神道题材中篇，6 角色、2 卷 5 章、35 条地府设定（十殿、东岳/酆都、城隍土地、黄泉路—奈何桥—孟婆、六道轮回等，虚构设定单独标注） | `public/guide.js`、`README.md` |
| 2026-11-27 | 1.10.0 | 地图据点支持列表内编辑/删除、地图上拖动移动、删除二次确认；上传底图后自动识图，`map_analyze` 返回区域/据点百分比坐标，确认后可生成区域与据点并同步世界观（重名跳过）；世界观新增「大纲」模式，按标签分组并提供标签索引 | `public/views.js`、`public/views.css`、`config/prompts.json` |
| 2026-11-27 | 1.10.1 | 修复 AI 对话入口：AI 工具箱菜单新增「AI 对话」；未打开作品时点击 AI 助手改为弹出作品选择框；启动时 `/api/ai/config` 与项目列表请求失败自动重试，避免服务未就绪导致 AI 入口被永久隐藏 | `public/assistant.js`、`public/app.js`、`public/index.html`、`public/views.css` |
| 2026-11-27 | 1.10.2 | 修复问答窗口上下移动：抽屉外层改为不可滚动，只有消息区 `.qa-messages` 独立滚动，建议快捷提示与输入框固定在底部 | `public/views.css` |
| 2026-11-27 | 1.10.3 | 世界观分页改为默认每页 20 条，可选 20 / 30 / 50（记忆在 localStorage），用上一页 / 下一页翻页；大纲模式只对当前页条目按标签分组 | `public/views.js`、`public/views.css` |
| 2026-11-27 | 1.11.0 | 势力分级：世界观条目新增 `parent` / `parentId` / `level`，角色新增 `realm` / `faction` / `factionId` / `factionPath` / `tags`；后端角色与世界观接口白名单放行新字段 | `server.js`、`lib/store.js` |
| 2026-11-27 | 1.11.0 | 世界观新增「层级」视图：按 `parentId` 渲染势力树，支持逐级折叠、展开全部/收起全部、筛选时保留祖先链；编辑表单可选择上级 | `public/views.js`、`public/views.css` |
| 2026-11-27 | 1.11.0 | 角色页按势力分组并支持势力筛选，组头显示完整势力路径；角色表单新增境界与所属势力，卡片与详情同步展示 | `public/app.js`、`public/views.js`、`public/views.css` |
| 2026-11-27 | 1.11.0 | 关系图改为思维导图式势力层级：作品 → 大陆 → 势力 → 角色，支持逐级展开/收起、展开全部、角色详情、角色关系虚线编辑 | `public/app.js`、`public/style.css` |
| 2026-11-27 | 1.11.0 | 按《角色势力分布细则.md》重建「修仙与超脱」设定：507 条世界观（7 大陆 + 500 势力节点，最深 26 级）、176 个角色，统一写入 `parentId` / `factionId` | `data/`（运行时数据，未提交） |
| 2026-11-27 | 1.11.1 | 修正解析规则后再次重建：容器节点（组织机构/皇室/七司实务）不再吞掉子级，皇室链条按「职位 → 人名」拆分，共 624 条世界观（含皇殿三十国及其机构）、555 个具名角色；补齐姬云、明烨、魏鲨、凌沧、杨修等 | `data/`（运行时数据，未提交） |
| 2026-11-27 | 1.11.2 | 改用 FreeMind `.mm` 源文件重建：2539 个节点、1155 条节点备注全部读取，导入 1068 条世界观（新增四海龙王、地府阴司、三十国机构、功法/法宝/规则）与 382 个具名角色；职位/规则/物品分别落到「其他 / 规则 / 物品」分类，备注并入实体描述 | `data/`（运行时数据，未提交） |
| 2026-11-27 | 1.11.3 | 导入 6 个设定集：丹药 412、法宝 552、功法 658、妖兽 94、植物 186 条，统一挂在顶层「物品」下并按类型打标签；战力系统新增「战力」分类，11 个大境界各成一条。世界观工具栏新增标签筛选，分类切换时自动清空标签 | `public/views.js`、`public/views.css`、`server.js`、`AGENTS.md`、`data/`（运行时数据，未提交） |
| 2026-11-28 | 1.12.0 | 关系图新增「角色网络」模式并设为默认：角色按一级势力力导向聚类、颜色分组、图例筛选，支持缩放/平移/拖动节点、点击角色看详情、点击连线编辑关系；原势力思维导图保留为「势力层级」模式 | `public/app.js`、`public/style.css`、`README.md` |
| 2026-11-30 | 1.12.1 | 关系图新增「AI 识别关系」：基于角色卡、剧情大纲/章节摘要与势力归属生成关系候选（from/to/type/摘要/依据/强度），候选清单勾选确认后走 `relations/batch` 落库；与已有关系重复（不分方向）的候选自动标注并默认不选，姓名对不上或两端相同的候选直接剔除；上下文只带角色短字段与剧情摘要，避免几百角色时撑爆上下文 | `config/prompts.json`、`public/app.js`、`public/style.css`、`README.md` |
| 2026-11-30 | 1.12.2 | AI 助手新增讨论记忆：剧情问答/使用说明在关闭抽屉、清空对话、切换作品时自动生成 3-5 条讨论摘要（`discussion_summary` 场景），按作品保存在 localStorage，最多保留最近 3 条；抽屉顶部可展开查看，后续提问只把摘要放进上下文，刷新页面后仍能继续上次结论 | `config/prompts.json`、`public/assistant.js`、`public/views.css`、`README.md` |
| 2026-12-01 | 1.13.0 | AI 助手新增「系统操作」模式：后端 `/api/ai/agent` 用 function calling 循环执行只读工具（作品索引、搜索、角色/关系/大纲/章节/世界观查询），写工具只返回 proposals；前端勾选确认后调用现有 CRUD 落库。新增「工具与索引」弹窗。写作页新增错别字行内高亮：`typo_scan` 返回原文片段，`chapter.typoMarks` 持久化，textarea 镜像层高亮，支持定位/采用/忽略/清除 | `lib/ai.js`、`lib/agent-tools.js`、`server.js`、`lib/store.js`、`config/prompts.json`、`public/assistant.js`、`public/views.js`、`public/views.css`、`public/style.css`、`public/theme.css`、`README.md` |
| 2026-12-01 | 1.13.1 | 修复讨论记忆「看起来没运行」：关闭抽屉时对所有对话能力统一记录摘要（原来只记录当前标签）；额外缓存最近 30 条对话原文，刷新页面后可恢复近期上下文；长对话累积 3 轮自动摘要；抽屉顶部显示「本次讨论尚未记录」并提供「记录本次讨论」按钮，记录完成后即时刷新状态 | `public/assistant.js`、`public/views.css`、`AGENTS.md`、`README.md` |
| 2026-12-01 | 1.14.0 | 剧情问答与系统操作融合：删除独立「系统操作」标签，剧情问答直接走 `/api/ai/agent`，同一个对话里既能查数据回答问题，也能提出增删改清单；讨论摘要随请求带给 agent；模型不支持 function calling 时自动退回普通剧情问答；新增 `get_character`、`get_world_entry` 只读工具，作品索引补充地图数量 | `public/assistant.js`、`public/index.html`、`server.js`、`lib/agent-tools.js`、`config/prompts.json`、`README.md` |
| 2026-12-09 | 1.14.1 | 写作页分卷体验：新建分卷后自动滚动到新分卷并短暂高亮，空卷显示「新建第一章」按钮；分卷头的「+ 章节 / 改名 / 删除」改为始终可见的按钮，删除仍有二次确认 | `public/views.js`、`public/views.css`、`README.md` |
| 2026-12-09 | 1.14.2 | 明确「未分卷」是虚拟分组：分卷头增加「?」说明按钮与悬停提示，说明它不能直接删除；把章节归入其他分卷或删除章节后自动消失 | `public/views.js`、`AGENTS.md` |
| 2026-12-11 | 1.15.0 | 仓库转为公开并补齐文档：重写 README（界面截图、使用方法、AI 配置、局域网 / PM2 / Docker 部署与安全提示），新增 `docs/images` 截图与 Docker 部署文件；确认 `config/ai-config.json` 未跟踪、不在历史中 | `README.md`、`docs/images/*`、`Dockerfile`、`docker-compose.yml`、`.dockerignore`、`AGENTS.md` |

---

## 八、验收清单

改动完成后逐项自检：

- [ ] `npm install && npm start` 能正常启动
- [ ] 未配置 AI 时，AI 入口全部隐藏，手动功能正常
- [ ] 保存配置后，`GET /api/ai/config` 不返回明文密钥
- [ ] 连接测试成功 / 失败都能给出中文提示
- [ ] 角色扩写结果能写回角色档案
- [ ] 感情线结果能写入剧情大纲并关联两个角色
- [ ] 碎片整理能同时创建角色、关系、大纲节点
- [ ] 大纲生成能创建新项目并填充角色与节点
- [ ] 流式输出中断时前端有错误提示，不静默失败
- [ ] `data/` 与 `config/ai-config.json` 未进入 git 暂存区
- [ ] 写作页编辑后 1 秒自动保存，切换章节/视图前不丢失正文
- [ ] 写作页右侧「本章大纲」按当前章节号从剧情大纲筛选节点
- [ ] 思维导图能显示大纲根节点、分组与全部节点
- [ ] 世界观条目增删改后卡片与 `outline.md` 同步更新
- [ ] 旧项目文件缺少 `chapters` / `world` 字段时仍能正常打开
- [ ] 旧 `timeline` 项目首次打开能自动迁移为剧情大纲，且不重复迁移
- [ ] 多本大纲可分别新建、进入、退出、导图切换，退出后回到列表
- [ ] 删除最后一本大纲时后端拒绝并返回中文提示
- [ ] 保存章节后 `works/<作品名>/chapters/NNN-标题.md` 自动出现，改名/删除章节后旧文件被清理
- [ ] 作品可设置篇幅，新建表单、概览、项目卡片三处显示一致
- [ ] 角色搜索能按姓名/性格/背景过滤，无匹配时有空态提示且输入框不丢焦点
- [ ] 切换夜间模式后刷新页面仍为夜间，且写作页、导图、弹窗无白底残留
- [ ] 写作页可新建分卷、折叠分卷、在指定卷内新建章节，章节可改所属分卷
- [ ] 新建分卷后列表自动滚动到新分卷并短暂高亮，空卷可直接点「新建第一章」
- [ ] 分卷头的「+ 章节 / 改名 / 删除」始终可见，改名与删除有明确反馈
- [ ] 删除分卷后卷内章节回到「未分卷」且正文不丢
- [ ] 章节正文的 AI 续写会追加到末尾，扩写/润色结果写回编辑器并立即保存
- [ ] 大纲导图中节点、章节分组、根节点点击后都能打开对应编辑表单
- [ ] 写作侧栏「本章大纲」点击节点能打开节点编辑，不报错
- [ ] 顶部「使用教程」能打开教程页，六个小节锚点可跳转，退出后回到原页面
- [ ] 教程里的示例模板可预览，并能一键创建出带角色、关系、分卷、章节与大纲的作品
- [ ] 「诸国之上」模板一键创建后世界观条目完整（1431 条），默认每页 20 条，可切换 20 / 30 / 50 并翻页
- [ ] 上千条世界观的项目保存后，`outline.md` 体积仍在可接受范围（描述已截断）
- [ ] 教程页在夜间模式下没有白底或低对比度残留
- [ ] 地图可新建、上传底图、添加势力、单击加据点、拖拽框选区域，刷新后位置不变
- [ ] 地图「AI 识图分析势力」能读到底图；模型不支持图像时自动退化为文字分析并提示
- [ ] AI 助手的剧情问答基于人物/大纲/地图势力回答，上下文缺失时明确说明而不编造
- [ ] AI 助手剧情修改结果可写回指定章节，写作页正在显示该章时编辑器同步更新
- [ ] 删除地图会同时删除项目目录下的底图文件
- [ ] 人物关系图默认显示角色网络：按势力聚类着色、图例可筛选、节点可拖动，滚轮缩放与拖拽平移正常
- [ ] 关系网络图点击角色打开详情，点击关系连线打开编辑；「势力层级」模式可切换并保持原有展开/收起
- [ ] 人物关系图可滚轮缩放、拖拽平移，点击连线直接打开关系编辑，列表行有编辑/删除按钮
- [ ] 新增/编辑关系时手动输入角色姓名，姓名不存在会提示失败且不写入数据
- [ ] 角色页「人物小传」可选中角色写长文，输入后 1 秒自动保存，返回列表后卡片显示小传预览
- [ ] 角色详情（含关系图节点、写作侧栏出场角色入口）能查看小传，并可跳转「写小传」
- [ ] AI 助手五个模式可切换，各自保留独立对话；剧情问答/使用说明可接上一轮继续追问
- [ ] 「改正文」返回结果后必须点「写回章节」并二次确认才覆盖原稿，取消后正文不变
- [ ] 「查错别字」能按所选章节或输入框文本返回逐条校对清单
- [ ] 「分析地图」只列出已上传底图的地图；无底图时给出明确引导而不是让用户选中空地图
- [ ] 地图据点可在列表内编辑 / 删除，地图上可拖动移动，刷新后位置保持
- [ ] 上传底图后自动弹出识图结果，勾选后可生成势力 / 区域 / 据点，并同步生成世界观条目（重名跳过）
- [ ] 世界观「大纲」模式按标签分组，分类筛选与搜索同样生效，点击条目可编辑
- [ ] 世界观分类包含「战力」，战力系统按大境界展开；丹药 / 法宝 / 功法 / 妖兽 / 植物挂在顶层「物品」下
- [ ] 世界观顶部标签下拉能在分页前过滤（如选「丹药」只显示丹药条目），切换分类会自动清空标签
- [ ] 未打开作品时点击「AI 助手」会先弹出作品选择，选完自动打开对应作品与对话抽屉
- [ ] AI 工具箱菜单里的「AI 对话」可以直接打开对话抽屉
- [ ] AI 对话发消息后输入框与建议不位移，消息区独立滚动
- [ ] 世界观「层级」视图按上级展开 / 收起，点整行也能折叠；筛选分类或关键词后仍保留命中项的祖先链
- [ ] 编辑世界观条目能选择上级，保存后条目移动到新的父级下，且不能选择自己的下级
- [ ] 角色页按势力分组，组头显示完整路径与人数；选择某个势力后只显示该势力角色
- [ ] 角色表单能选择境界与所属势力，保存后卡片与详情显示「大陆 > 宗门 > 分阁」路径
- [ ] 「势力层级」模式默认显示作品根与大陆层，点击势力节点展开下级与角色，点角色打开详情
- [ ] 角色之间的关系在层级图中以虚线连接，点击虚线能编辑关系
- [ ] 关系图两种模式都能打开「AI 识别关系」，生成候选后需勾选确认才写入
- [ ] AI 识别关系不会产生与已有关系重复（含反向）的记录，也不会写入不存在的角色姓名
- [ ] 剧情问答/使用说明关闭抽屉或清空后会自动生成讨论摘要，抽屉顶部可查看，最多 3 条
- [ ] 刷新页面后讨论摘要仍在，继续提问时能引用上次结论而不是要求重新粘贴
- [ ] 刷新页面后最近 30 条对话原文仍可恢复，不会立刻「不记得上一轮」
- [ ] 抽屉顶部能显示「本次讨论尚未记录」，点「记录本次讨论」后立即变为已记录
- [ ] 在剧情问答里聊过之后切到其他标签再关闭抽屉，重新打开仍能看到该段摘要
- [ ] 剧情问答能自动执行只读查询（列出章节大纲、搜索角色），不弹出写操作清单
- [ ] 剧情问答与系统操作已合并为一个模式，不再出现独立「系统操作」标签
- [ ] 要求新增/修改/删除时只生成操作清单，取消后 `project.json` 不变；勾选执行后数据正确落库
- [ ] 同一批操作里「先建角色再建关系」能按顺序解析姓名并成功写入
- [ ] 删除最后一本大纲被拒绝；删除角色提示关联关系一并删除；删除分卷提示章节回到未分卷
- [ ] 「工具与索引」弹窗能显示读/写工具与当前作品数量统计，夜间模式对比度正常
- [ ] 写作页「错字检查」能返回预览、标记后正文出现行内高亮，刷新后标记仍在
- [ ] 错字标记可定位选中、采用后正文与标记同时保存；正文改动后失效标记有明确提示

---

## 九、已知边界

- 上下文是**全量拼接**：角色与节点极多的项目可能超出模型上下文，后续可加摘要或分段策略。
- 生成历史只保留最近 100 条，且是**临时缓存**，不作为正式数据。
- `outline.md` 为单向导出，编辑它不会回写 `project.json`。
- 正文编辑器为**纯文本**，暂不支持富文本与 Markdown 实时渲染；阅读模式按空行分段。
- 思维导图为**自动布局**，暂不支持拖拽调整节点位置；节点位置由章节号与节点顺序决定。
- 大纲节点的「章节号」在人物大纲/小传中用作**序号**，不做语义区分。
- 章节与剧情大纲通过 `chapter` 序号弱关联，移动章节号不会自动迁移正文。
- 旧的 `renderLegacyTimeline` / `renderLegacyMindmap` 视图代码保留但不再挂载导航，后续清理时需一并删除对应 AI 入口。
- `works/` 是单向导出副本，手改其中的 Markdown 不会回写 `data/`；章节正文仍以 `project.json` 为准。
- 主题偏好保存在浏览器 localStorage，换浏览器或清缓存后回到默认白天模式。
- 讨论摘要保存在浏览器 localStorage（按作品与能力隔离），换浏览器或清缓存后丢失；每个能力最多保留 3 条，超出后自动丢弃最旧的摘要。
- 对话原文只缓存最近 30 条（每条约 6000 字上限），用于刷新后恢复近期上下文；更早的内容依赖摘要，摘要未覆盖的细节仍会丢失。
- 剧情问答的系统操作依赖 OpenAI function calling：模型或兼容接口不支持 tools 时自动退回普通剧情问答（不再查询或修改数据），需要工具能力时请换用支持函数调用的模型。
- 单次剧情问答的工具调用最多 6 轮；模型一次提交的写操作最多 20 条，超出会截断，需要分批执行。
- 错别字标记按「原文片段 + 出现次序」定位，正文被大幅改写后旧标记会失效；不会自动跟随文本移动。
- 势力层级以 `parentId` 为准：修改上级后，下级条目的 `level` 数值不会级联重算（界面按树的实际深度显示），需要精确层级时应重新保存对应条目。
- 关系图「展开全部」会一次渲染约 700 个节点，低配设备上滚动与缩放会变慢，日常应逐级展开。
- 角色名单从设定文档导入时会过滤明显的职位 / 单位名（如「左队」「影卫」「关税」），但仍可能有少量非人物条目混入，需要在角色页手工清理。
- 当前无多用户与鉴权，仅适合本机单用户使用。
