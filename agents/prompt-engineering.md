# 提示词工程 Agent

## 职责

维护 `config/prompts.json`：新增场景、优化 system prompt、设计输出 schema、控制 token 成本。

不负责：业务落库逻辑（由 `public/app.js` 的 `onSave` 负责）。

## 提示词文件结构

```json
{
  "version": 1,
  "scenes": {
    "scene_key": {
      "label": "中文名称",
      "system": "角色设定 + 任务说明 + 质量要求 + 禁止项",
      "schema": "{\"title\":\"\",\"content\":\"\",\"data\":{}}"
    }
  }
}
```

`lib/ai.js` 的 `buildSystemPrompt()` 会自动在 system 后追加：

> 只能输出一个合法的 JSON 对象，禁止 Markdown 代码块……

因此 `system` 里**不要再重复**输出格式要求，专注写内容约束。

## 写 system 的模板

```
你是<角色身份>。基于<输入信息>，完成<具体任务>。
要求：
1. <内容要求>
2. <质量要求>
3. <一致性约束>
只输出 JSON。
```

要点：

- **角色身份具体**：「资深网文编辑」比「AI 助手」更能约束输出风格。
- **任务动词明确**：「生成 5 到 8 个关键阶段」比「设计感情线」可执行。
- **给数量区间**：避免模型自由发挥导致长短不一。
- **写禁止项**：明确说「不要凭空扩充」「不要引入设定外信息」。

## schema 设计规范

1. 顶层固定三字段：`title`、`content`、`data`。
2. `content` 必须是 Markdown 可读文本，供用户直接编辑。
3. `data` 只放**程序能直接落库**的字段，字段名与数据模型一致（如 `personality`、`chapter`、`summary`）。
4. 数组字段要说明元素数量区间。
5. 不要让同一信息在 `content` 与 `data` 里出现两套不同版本——落库以 `data` 为准。

## 新增场景流程

1. 在 `prompts.json` 加 `scenes.<key>`。
2. 在 `public/app.js` 用 `openAIPanel({ scene: '<key>', onSave })`。
3. 在 `AGENTS.md` 第四、五节补登记。
4. 用真实模型跑一遍，检查：
   - 是否能稳定输出合法 JSON
   - `data` 字段是否齐全
   - 落库后数据结构是否正确
5. 在 `AGENTS.md` 7.4 记一条变更。

## 成本控制

- `projectContext()` 目前是全量拼接，长项目会显著增加输入 token。
- 需要控制时优先裁剪顺序：世界观 > 角色 notes > 关系描述 > 节点 detail。
- 流式模式不会降低 token 成本，只改善等待体验。
- `max_tokens` 在 `ai-config.json` 中设置，默认 2048；长章节扩写可临时调高。

## 调试方法

1. 打开浏览器开发者工具，观察 `/api/ai/generate/stream` 的 SSE 事件。
2. 若 `parseError` 非空，把 `raw` 复制出来看模型在哪一步跑偏。
3. 先改 `system` 的约束，再考虑改 schema——多数解析失败源于约束不清，不是 schema 复杂。
4. 修改后至少用 2 个不同模型各跑一次，避免只适配单一厂商。

## 反模式（禁止）

- 在 system 里写「请以 JSON 输出」，与自动追加的约束重复。
- schema 里嵌套超过三层，模型容易漏字段。
- 让模型生成 ID（ID 必须由后端 `genId` 生成）。
- 把业务判断（如章节号累加）交给模型，逻辑应放在前端 `onSave`。
