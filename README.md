# 小说创作工作台 · novel-story-tool

本地优先的小说创作工作台：作品管理、角色档案、人物关系图谱、多本大纲、章节写作、世界观与势力地图，以及能真正读写作品数据的 AI 助手。

- 作品数据保存在本机 `data/`，AI 密钥保存在本机 `config/ai-config.json`，不经过任何自建云端中转。
- 原生 HTML / CSS / JavaScript + Express，无构建步骤，`npm install && npm start` 即可运行。
- 仓库地址：<https://github.com/writeer/novel-story-tool>

> 本文截图主要使用内置示例作品「生死簿上无名之人」演示界面；项目列表截图会显示本机已有作品的名称与一句话简介。
>
> 图片通过 jsDelivr CDN 加载；如果访问较慢，可直接查看仓库中的 [docs/images](https://github.com/writeer/novel-story-tool/tree/main/docs/images) 目录。

![写作工作台](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/03-writing.jpg)

## 目录

- [功能一览](#功能一览)
- [界面预览](#界面预览)
- [快速开始](#快速开始)
- [配置 AI](#配置-ai)
- [使用方法](#使用方法)
- [部署方式](#部署方式)
- [数据与存储格式](#数据与存储格式)
- [常见错误提示](#常见错误提示)
- [技术栈](#技术栈)
- [设计参考](#设计参考)
- [项目文档](#项目文档)
- [许可与说明](#许可与说明)

## 功能一览

**创作管理**

- 多作品管理，一键新建 / 删除，卡片显示篇幅（长篇 / 中篇 / 短篇）、角色数、章节数与总字数
- 概览页集中维护作品名、题材、篇幅、核心 CP、一句话梗概与世界观
- 角色档案：姓名、定位、境界、所属势力、年龄、性格、背景、人物弧光、口头禅、秘密、人物小传
- 角色按直属势力分组，组头显示「大陆 > 宗门 > 分阁」完整路径，支持按势力筛选与关键词搜索
- 人物关系图谱：默认「角色网络」按势力聚类着色，支持缩放、平移、拖动节点、点击角色看详情、点击连线编辑关系；可切换「势力层级」思维导图
- 多本大纲：剧情总纲、剧情大纲、细纲、人物大纲、小传、设定大纲、自定义；列表与导图双视图
- 世界观：地理 / 势力 / 历史 / 规则 / 战力 / 物品 / 其他分类；层级、卡片、标签三种视图，支持标签筛选与搜索
- 简易势力地图：上传底图，标注势力、区域与据点；据点可拖动，坐标按百分比保存；AI 识图后可一键生成区域与据点
- 写作工作台：分卷 + 章节两级结构，正文 1 秒防抖自动保存，Ctrl+S 立即保存，上下章切换，阅读模式
- 写作侧栏自动显示「本章大纲」与「出场角色」，点击角色可查看档案与小传
- 错别字检查：AI 在正文中行内高亮可疑处，支持逐条定位、采用、忽略，标记持久化到章节

**AI 能力（需配置模型）**

| 场景 | 能力 |
| --- | --- |
| 全局 | 一键生成整体大纲并创建新项目、世界观扩写、项目整体优化建议、碎片一键整理、人设一致性校验 |
| 角色 | 人设扩写、人物反差设计、批量生成配角团 |
| 关系 | AI 自动识别关系（生成候选，勾选确认后写入，自动跳过已有关系）、CP 感情线设计、关系合理化建议、多角恋拉扯设计 |
| 大纲与剧情 | 单章扩写、正文续写、章节润色、桥段生成、伏笔埋设、续写节点、一键优化节奏 |
| 剧情问答 + 系统操作 | 对话式剧情问答，自动查询角色 / 大纲 / 章节 / 世界观；也能直接让助手新增、修改、删除角色、关系、大纲节点、分卷、章节、世界观，所有写操作先生成清单、勾选确认后落库 |
| 地图与校对 | 上传底图后自动识图，识别势力、区域与据点；错别字与标点校对，可转为正文行内标记；剧情改写确认后写回章节 |

- 剧情问答会记录最近 3 次讨论摘要，并缓存最近 30 条对话原文，刷新页面后仍能接着上次结论。
- 所有 AI 结果先展示、可编辑，确认后才写入，不会静默覆盖原稿。
- 未配置 AI 时，所有 AI 入口自动隐藏，手动功能完全可用。

## 界面预览

| 项目列表 | 作品概览 |
| --- | --- |
| ![项目列表](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/01-projects.jpg) | ![作品概览](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/02-overview.jpg) |

| 角色档案 | 人物关系网络 |
| --- | --- |
| ![角色档案](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/05-characters.jpg) | ![人物关系](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/06-relations.jpg) |

| 大纲导图 | 世界观层级 |
| --- | --- |
| ![大纲导图](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/04-outline-map.jpg) | ![世界观](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/07-world.jpg) |

| AI 助手（剧情问答 + 系统操作） |
| --- |
| ![AI 助手](https://cdn.jsdelivr.net/gh/writeer/novel-story-tool@main/docs/images/08-ai-assistant.jpg) |

## 快速开始

**环境要求**

- Node.js >= 18
- Windows / macOS / Linux 均可运行
- 可选：任意兼容 OpenAI `chat/completions` 协议的模型服务

**方式一：命令行**

```bash
git clone https://github.com/writeer/novel-story-tool.git
cd novel-story-tool
npm install
npm start
```

打开 <http://localhost:3000>。

**方式二：Windows 桌面快捷方式**

项目里的 `启动小说工具.ps1` 会检测 3000 端口，未启动时以最小化窗口运行 `node server.js`，然后打开浏览器。可以把它发送到桌面作为快捷方式，双击即可启动。

首次启动会自动生成空配置文件 `config/ai-config.json`。不配置 AI 时，所有 AI 入口自动隐藏，手动创作功能不受影响。

第一次使用建议点右上角「使用教程」，里面有完整流程说明，还能一键创建 3 套示例作品：

| 模板 | 类型 | 内容 |
| --- | --- | --- |
| 生死簿上无名之人 | 神道 / 悬疑 · 中篇 | 6 个角色、2 卷 5 章示例正文、35 条地府设定 |
| 雨停之前 | 都市言情 · 短篇 | 2 个角色、3 章示例正文 |
| 诸国之上 | 修仙 / 玄幻 · 长篇 | 纯设定模板：大量世界观、角色、关系与多本大纲 |

示例中的地府、修仙等设定参考了公开的民间信仰与常见类型写法，具体条目为小说演示用途；「判官笔改寿」「借寿生意」等属于明确标注的虚构设定。

## 配置 AI

点击右上角「AI 设置」，填写三项即可启用：

| 项目 | DeepSeek | 本地 Ollama 示例 |
| --- | --- | --- |
| 接口地址 | `https://api.deepseek.com/v1` | `http://localhost:11434/v1` |
| API 密钥 | 在 DeepSeek 官网申请 | 填任意非空字符串 |
| 模型名称 | `deepseek-chat` 或 `deepseek-reasoner` | `qwen2.5:7b` 等已拉取的模型 |

所有兼容 OpenAI `chat/completions` 协议的服务都可以接入，例如通义千问、智谱 AI、Kimi、vLLM、one-api 等。

建议把「最大输出 Token」设为 8192：整体大纲、人物批量生成等结构化内容较长，上限过低容易截断。程序检测到截断时会自动加长上限重试一次并给出中文说明。

点击「连接测试」验证配置，成功后再保存。

安全说明：

- 密钥只保存在本机 `config/ai-config.json`，该文件已加入 `.gitignore`，不会提交到仓库。
- 前端接口只返回掩码（如 `sk-t******cdef`），不会返回明文密钥。
- AI 请求由本机后端直接发往你配置的模型服务，不经过本项目自己的中转服务器。

## 使用方法

### 1. 新建作品

在项目列表点「新建作品」，填写作品名、题材、篇幅和一句话梗概。进入作品后，在「概览」可以继续补充核心 CP、世界观与写作进度。

### 2. 建立世界观

「世界观」支持地理、势力、历史、规则、战力、物品、其他七类条目。可以先建大陆、国家、宗门等上层条目，再逐级建立下级势力；角色归属会用到这棵势力树。

- 层级视图按上级展开，默认展开到大陆层；
- 卡片视图适合快速浏览与编辑；
- 标签视图适合丹药、法宝、功法、妖兽、植物等大分类；
- 条目多时使用搜索与分类筛选。

### 3. 建立角色与关系

「角色」页可以新建角色，填写定位、境界、所属势力、性格、背景、人物弧光、秘密等。编辑角色时从世界观势力树中选择归属，保存后会同步势力路径。

- 「人物小传」入口可以逐个角色写长文，1 秒防抖自动保存；
- 「关系图」可以新增关系、编辑关系描述、调整强度；
- 「AI 识别关系」会基于角色卡、剧情摘要与势力归属生成候选，勾选确认后批量写入。

### 4. 规划大纲

「大纲」支持多本并存：

- 剧情总纲：整体三幕或主线结构；
- 剧情大纲：按章节推进的主要剧情；
- 细纲：单章或单段的详细事件；
- 人物大纲 / 小传：角色弧光与人物线；
- 设定大纲：世界观与规则说明；
- 自定义：按自己的习惯组织。

每本大纲都有「列表」与「导图」两种视图。导图支持滚轮缩放、拖拽平移，点击节点、章节分组或根节点都能直接编辑。

### 5. 写作

1. 先在左侧「分卷 / 章节」新建分卷；
2. 在分卷上点「+」或空卷里的「新建第一章」创建章节；
3. 在中间编辑器写正文，右侧查看本章大纲、出场角色与错字标记；
4. 编辑后 1 秒自动保存，Ctrl+S 立即保存；
5. 「错字检查」会调用 AI 扫描正文，把可疑处写进章节标记，并在正文里行内高亮；可以逐条定位、采用或忽略。

分卷支持新建、重命名、删除。分卷头右侧的「+」用于在本卷新建章节，「⋯」菜单里可以重命名或删除分卷。删除分卷只会把章节移回「未分卷」，不会删除正文。

「未分卷」是虚拟分组，用来收纳没有归入分卷的章节。它不是真实分卷，不能直接删除；把章节归入其他分卷或删除章节后，这个分组会自动消失。

### 6. 使用 AI 助手

顶部「AI 助手」打开对话抽屉，包含五种模式：

- **剧情问答**：既能问剧情，也能直接让助手操作数据。查询会自动执行；新增、修改、删除会先生成清单，勾选确认后才写入。支持「工具与索引」查看当前可用工具和作品统计。
- **使用说明**：回答工具本身怎么用，某个按钮在哪、流程是什么。
- **改正文**：选章节并说明修改要求，结果需要点「写回章节」并二次确认才覆盖原稿。
- **查错别字**：逐条列出错别字、标点与病句，可转为正文行内标记。
- **分析地图**：选择已上传底图的地图，AI 结合势力、区域与据点做分析。

剧情问答会按作品记录最近 3 次讨论摘要，并在本地缓存最近 30 条对话原文。关闭抽屉、清空对话或切换作品时自动记录；也可以点顶部的「记录本次讨论」手动保存。

### 7. 数据导出

- 每次保存后自动更新 `data/proj-xxxx/outline.md`；
- 章节正文同步导出到 `works/<作品名>/chapters/NNN-标题.md`；
- `works/` 是面向 Git 的 Markdown 副本，适合查看 diff、提交到仓库或做版本管理；
- `data/` 始终是唯一数据源，手改 `works/` 不会回写。

## 部署方式

### 方式一：本机运行

```bash
npm install
npm start
# 或指定端口
PORT=8080 npm start
```

默认监听 3000 端口，浏览器访问 <http://localhost:3000>。

### 方式二：局域网访问

Node 默认监听所有网卡。确保本机防火墙允许 Node 或 3000 端口后，同一局域网设备可通过：

```
http://<本机局域网 IP>:3000
```

适合在自己的电脑上运行、用平板或手机浏览器访问。项目当前没有登录鉴权，不建议直接暴露到公网。

### 方式三：服务器 + PM2

适合部署在自己的云服务器或家用 NAS 上：

```bash
npm install -g pm2
cd novel-story-tool
npm install --omit=dev
pm2 start server.js --name novel-story-tool
pm2 save
pm2 startup
```

建议在前面加一层 Nginx / Caddy 反向代理，并至少配置 HTTP Basic Auth 或只允许 VPN / 内网访问。Nginx 示例：

```nginx
server {
    listen 80;
    server_name your-domain.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

> 重要：本项目没有用户系统与权限控制，所有能访问端口的人都能读写作品数据。公网部署前请自行增加鉴权、HTTPS 与访问限制。

### 方式四：Docker Compose

仓库提供 `Dockerfile` 与 `docker-compose.yml`：

```bash
docker compose up -d --build
```

默认映射 `3000:3000`，并把以下目录挂载到宿主机，容器重建后数据不丢：

```
./data    -> /app/data     作品数据
./works   -> /app/works    Markdown 导出
./config  -> /app/config   提示词与 AI 密钥
```

首次启动后访问 <http://localhost:3000>，在「AI 设置」里填写模型配置即可。`config/ai-config.json` 会生成在宿主机的 `config/` 目录。

### 数据备份

需要备份的内容：

- `data/`：全部作品数据；
- `works/`：Markdown 导出副本；
- `config/ai-config.json`：AI 配置（含密钥，注意保管）；
- `config/prompts.json`：自定义提示词模板。

直接复制以上目录/文件即可迁移到另一台机器。不要把 `config/ai-config.json` 提交到公开仓库。

## 数据与存储格式

运行时数据全部是本地 JSON；`works/` 是面向 Git 的 Markdown 导出副本。

```
config/ai-config.json       # AI 密钥（已加入 .gitignore）
config/ai-config.example.json
config/prompts.json         # 各场景提示词模板，可自行修改
data/projects-index.json    # 项目索引（名称、篇幅、章节数、总字数）
data/proj-xxxxxx/
  ├── project.json          # 角色 / 关系 / 多本大纲 / 分卷 / 章节正文 / 世界观 / 地图
  ├── map-map-xxxx.png      # 地图底图
  └── outline.md            # 自动生成的 Markdown 大纲
data/ai-history.json        # 最近 100 条 AI 生成记录
works/<作品名>/
  ├── .project-id           # 目录归属标记
  ├── outline.md            # 与 data 内一致的大纲
  └── chapters/
      ├── 001-第一章标题.md
      └── 002-第二章标题.md
```

- 章节正文的主存储是 `data/proj-xxxxxx/project.json` 的 `chapters[].content`；
- 分卷存在 `project.volumes`，章节通过 `volumeId` 归属；`volumeId` 为空显示在「未分卷」；
- 错别字标记存在 `chapters[].typoMarks`，只记录原文片段与出现次序，正文改动后按片段重新定位；
- `data/` 与 `config/ai-config.json` 不纳入版本管理；
- `works/` 不在忽略列表中，是否提交到仓库由你决定；如果仓库公开，请注意其中的作品内容也会公开。

## 常见错误提示

| 提示 | 含义与处理 |
| --- | --- |
| API 密钥无效或没有权限 | 检查 Key 是否复制完整、是否已过期 |
| 账户余额不足 | 前往模型厂商控制台充值 |
| 请求过于频繁或额度超限 | 稍后重试或降低调用频率 |
| 接口地址或模型名称不存在 | 检查 base_url 是否包含 `/v1`、模型名是否拼写正确 |
| 无法连接到接口地址 | 本地模型未启动或端口不对 |
| 请求超时 | 网络不稳定或模型响应过慢，可调大超时时间 |
| 当前模型不支持函数调用 | 剧情问答的自动查询/操作需要 tools 能力，请换用支持 function calling 的模型；普通问答会自动退回纯文本模式 |

## 技术栈

- 后端：Node.js + Express，本地 JSON 文件存储
- 前端：原生 HTML / CSS / JavaScript，无构建步骤、无第三方前端依赖
- 主题：CSS 变量 + `[data-theme="dark"]` 覆盖，选择保存在 localStorage
- AI：axios 调用 OpenAI 兼容协议，支持流式（SSE）、非流式与 function calling
- 数据：临时文件 + rename 原子写入；`works/` 幂等导出

## 设计参考

信息架构参考了若干成熟写作软件，仅借鉴交互与结构，未复制其代码：

- **novelWriter / Manuskript**：章节树 + 正文编辑 + 大纲分类管理
- **Plottr**：时间线与大纲的可视化组织方式
- **Campfire**：世界观条目的分类卡片化管理
- **Obsidian Canvas**：画布式缩放、平移的交互习惯
- **Typora**：专注于文字的极简写作体验

## 项目文档

- [AGENTS.md](AGENTS.md)：项目总控，包含架构约定、开发规范与经验记录
- [agents/](agents/)：各专项子 Agent 的工作规范
- [docs/images](https://github.com/writeer/novel-story-tool/tree/main/docs/images)：README 使用的界面截图

## 许可与说明

本仓库已公开，供学习与参考。示例作品、人物与世界观均为演示内容，不代表真实历史、宗教或科学结论。

仓库未附带正式开源许可证；如需商用、二次分发或用于商业产品，请先联系作者。

AI 生成内容仍需作者自行校对与判断；使用第三方模型服务时，请同时遵守对应厂商的服务条款与隐私政策。
