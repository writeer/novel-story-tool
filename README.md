# novel-story-tool

本地优先的小说创作辅助工具：项目管理、角色档案、人物关系图谱、剧情时间线，以及深度嵌入创作场景的 AI 能力。

所有作品数据保存在本机 `data/` 目录，AI 密钥保存在本机 `config/ai-config.json`，不经过任何云端中转。

## 功能一览

**手动创作**

- 多作品管理，一键新建 / 删除
- 角色档案：姓名、定位、年龄、性格、背景、人物弧光、备注
- 人物关系图谱：SVG 可视化，点击连线查看与编辑关系
- 剧情时间线：按章节排序，支持概述、详情、伏笔、关联角色
- 自动生成 `data/proj-xxx/outline.md`，可直接阅读或导出

**AI 创作（需配置模型）**

| 层级 | 能力 |
| --- | --- |
| 全局 | 一键生成整体大纲并创建新项目、世界观扩写、项目整体优化建议、碎片一键整理、人设一致性校验 |
| 角色 | 人设扩写、人物反差设计、批量生成配角团 |
| 关系 | CP 感情线设计（自动写入时间线）、关系合理化建议、多角恋拉扯设计 |
| 剧情 | 单章扩写、桥段生成、伏笔埋设、续写节点、一键优化节奏 |

AI 生成结果先以可编辑文本 + 结构化 JSON 双栏展示，确认后才写入项目，不会直接覆盖原有内容。

## 快速开始

```bash
npm install
npm start
```

打开 http://localhost:3000

首次启动会自动生成空配置文件 `config/ai-config.json`。不配置 AI 时，所有 AI 入口自动隐藏，纯手动功能不受影响。

## 配置 AI

点击右上角「AI 设置」，填写三项即可启用：

| 项目 | DeepSeek | 本地 Ollama 示例 |
| --- | --- | --- |
| 接口地址 | `https://api.deepseek.com/v1` | `http://localhost:11434/v1` |
| API 密钥 | 在 DeepSeek 官网申请 | 填任意非空字符串 |
| 模型名称 | `deepseek-chat` 或 `deepseek-reasoner` | `qwen2.5:7b` 等已拉取的模型 |

所有兼容 OpenAI `chat/completions` 协议的服务都可以接入，例如通义千问、智谱 AI、Kimi、vLLM、one-api 等。

点击「连接测试」可先验证配置是否可用，成功后再保存。

## 数据与隐私

```
config/ai-config.json     # AI 密钥（已加入 .gitignore）
config/prompts.json       # 各场景提示词模板，可自行修改
data/projects-index.json  # 项目索引
data/proj-xxxxxx/
  ├── project.json        # 结构化项目数据
  └── outline.md          # 自动生成的 Markdown 大纲
data/ai-history.json      # 最近 100 条 AI 生成记录
```

- API 密钥只在后端读取，前端接口永远只返回掩码（如 `sk-t******cdef`）
- `config/ai-config.json` 与 `data/` 均不纳入版本管理
- 无网络或配置失败时，工具仍可正常手动使用

## 常见错误提示

| 提示 | 含义与处理 |
| --- | --- |
| API 密钥无效或没有权限 | 检查 Key 是否复制完整、是否已过期 |
| 账户余额不足 | 前往模型厂商控制台充值 |
| 请求过于频繁或额度超限 | 稍后重试或降低调用频率 |
| 接口地址或模型名称不存在 | 检查 base_url 是否包含 `/v1`、模型名是否拼写正确 |
| 无法连接到接口地址 | 本地模型未启动或端口不对 |
| 请求超时 | 网络不稳定或模型响应过慢，可调大超时时间 |

## 技术栈

- 后端：Node.js + Express，本地 JSON 文件存储
- 前端：原生 HTML / CSS / JavaScript，无构建步骤
- AI：axios 调用 OpenAI 兼容协议，支持流式（SSE）与非流式

## 项目文档

- [AGENTS.md](AGENTS.md)：项目总控，包含架构约定、开发规范与经验记录
- [agents/](agents/)：各专项子 Agent 的工作规范

## 许可

私人项目，未授权公开分发。
