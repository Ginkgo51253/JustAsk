---
name: justask
description: Use JustAsk to persist human-in-the-loop questions, review archived JSON answers, ask follow-up rounds via MCP, or inspect/answer questions programmatically via CLI.
---

# JustAsk Agent 操作指南

**JustAsk** 是一个本地持久化的 AI ↔ 人工提问与 JSON 决策归档工作台。
项目根目录：`G:\_AI\JustAsk`
归档数据目录：`G:\_AI\JustAsk\data\workspaces\<workspace>\<group>\<question>.json`

当你需要向用户确认多个开发决策、希望将提问持久化归档，或者作为另一个 Agent 代为审阅/作答问题时，请按本指南操作。

---

## 一、触发与切换规则（避免与内置 `ask_question` 冲突）

- **默认不自动启用**：常规对话继续使用宿主自带的提问方式（如 `ask_question`），不要擅自将普通提问拦截到 JustAsk。
- **用户显式开启 / 结束**：是否通过 JustAsk 发起提问，**完全由用户在对话中明确要求开始、明确要求结束**。
- **多轮保持**：开启 JustAsk 模式后，在用户明确要求结束之前，后续多轮确认与追问应统一通过 JustAsk MCP（`ask_question` / `ask_follow_up`）发起，避免与内置 `ask_question` 块产生冲突。

## 二、通道选择

| 场景 | 推荐通道 |
| --- | --- |
| 发起提问、批量提问、追加追问、查询归档、可选阻塞等待 | **MCP**（`G:\_AI\JustAsk\dist\server\mcp\index.js`） |
| 模拟用户作答、自动化测试、脚本批量查询/记录 | **CLI**（`G:\_AI\JustAsk\dist\server\cli\index.js`） |
| 直接阅读原始决策记录 | 读取 `data\workspaces\...\*.json` |

---

## 二、MCP 工具用法

配置好 JustAsk MCP（见 `G:\_AI\JustAsk\mcp.config.example.json`）后，可用工具如下：

1. `list_workspaces` — 获取全部工作域、话题组、问题摘要与待答统计。
2. `create_workspace` — 创建新工作域。
3. `create_topic_group` — 在指定工作域下创建话题组。
4. `ask_question` — 发起新问题条目（**可一次包含多个子问题 `items`**）。
   - `workspace` / `group`：传入 ID 或标题，**不存在时会自动创建**。
   - `waitForAnswer`：默认 `false`（异步返回 `questionId` 和 `filePath`）；设为 `true` 时会阻塞等待人工提交后再返回（可传 `timeoutSeconds`，默认 `120`）。
5. `ask_follow_up` — 在已有问题条目下追加新一轮追问（`r2`、`r3`…），保留历史问答上下文。
6. `list_questions` — 按 `workspaceId`、`groupId`、`status`（`pending` / `answered` / `archived` / `all`）或 `search` 筛选问题。
7. `get_question` — 获取单个问题的完整归档 JSON（含所有轮次和回答）。
8. `rename_item` — 重命名工作域、话题组或问题标题。

### 支持的 6 种题型（`items[].type`）

- `boolean`：勾/叉布尔选择（可选 `trueLabel` / `falseLabel`）
- `single`：单选（提供 `options: [{ id, label, description?, recommended?, tag? }]`，支持 `allowOther`）
- `multi`：多选（提供 `options`，支持 `allowOther`）
- `text`：用户输入（支持 `multiline`、`placeholder`）
- `scale`：评分（`min`、`max`、`step`、`minLabel`、`maxLabel`）
- `ranking`：排序（提供 `options`，返回排序后的 option `id` 数组）

所有非 `text` 题型默认支持 `allowComment: true`（单项补充说明输入框）。

---

## 三、CLI 操作用法（供另一个 Agent 审阅 / 作答 / 记录）

在任意终端执行以下命令，**所有命令输出均为标准 JSON**：

```powershell
# 1. 查看所有工作域与问题树
node "G:\_AI\JustAsk\dist\server\cli\index.js" tree

# 2. 查看待答问题列表
node "G:\_AI\JustAsk\dist\server\cli\index.js" list --status pending

# 3. 读取某个问题的完整 JSON（了解 roundId 与 itemId）
node "G:\_AI\JustAsk\dist\server\cli\index.js" get <questionId>

# 4. 提交回答（会写入 JSON 归档并触发前端 SSE 实时刷新）
node "G:\_AI\JustAsk\dist\server\cli\index.js" answer <questionId> `
  --round r1 `
  --answers '[{"itemId":"q1","value":true,"comment":"补充说明"}]' `
  --note "本轮总体备注" `
  --actor "YourAgentName" `
  --by agent

# 5. 如果 JSON 含复杂引号/中文，推荐写入临时文件后用 --answers-file
node "G:\_AI\JustAsk\dist\server\cli\index.js" answer <questionId> --round r1 --answers-file ".\answers.json" --actor "YourAgentName" --by agent

# 6. 通过 CLI 发起新提问或追加追问
node "G:\_AI\JustAsk\dist\server\cli\index.js" ask --workspace "项目名" --group "架构决策" --title "确认缓存方案" --items-file ".\items.json"
node "G:\_AI\JustAsk\dist\server\cli\index.js" followup <questionId> --title "第 2 轮追问" --items-file ".\items.json"

# 7. 查看 JSON 文件路径或在 Windows 资源管理器中打开并选中
node "G:\_AI\JustAsk\dist\server\cli\index.js" path <questionId>
node "G:\_AI\JustAsk\dist\server\cli\index.js" open <questionId>
```

### `answers` 字段值格式速查

- `boolean`：`true` / `false`
- `single`：`"<optionId>"` 或 `"__other__"`（配合 `otherText`）
- `multi`：`["<optionId1>", "<optionId2>"]`（可选 `otherText`）
- `text`：`"用户的文字回答"`
- `scale`：数字（如 `4`）
- `ranking`：按优先级从高到低排列的 `["<optionId1>", "<optionId2>", ...]`

---

## 四、最佳实践

1. **减少聊天打断**：一次性把相关决策合并为同一个 `ask_question` 的多个 `items`，并为推荐选项设置 `recommended: true` 和简短 `description`。
2. **明确工作域**：按项目名命名 `workspace`，按模块或阶段命名 `group`（例如 `架构与开发方向`、`UI/UX`）。
3. **保留上下文**：不要反复创建重复问题条目；对同一决策的后续确认请优先使用 `ask_follow_up`。
4. **作答身份标识**：Agent 通过 CLI 代答时，务必传入 `--by agent --actor "<Agent名称>"`，以便与人工回答区分。
