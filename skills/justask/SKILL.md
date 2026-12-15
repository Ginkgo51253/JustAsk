---
name: justask
description: 使用 JustAsk 检索项目问答、核实人工决策，以及在用户明确开启 JustAsk 提问时批量发问、追问和跟进。普通聊天问题沿用当前对话渠道。
---

# JustAsk 人工决策

使用当前宿主的 `justask` MCP，注意和宿主内置的同名提问工具区分。查阅请求只读。用户明确选择 JustAsk 发问后，在本对话中沿用至用户结束。不要因工具可见、查询历史或准备计划而自动发问。

## 先查已有决定

1. 用 `list_workspaces` 核对工作域和话题组。按精确 ID 调用 `list_questions`，例如 `{"workspaceId":"export-demo","groupId":"csv","status":"all"}`。可筛选 `pending / answered / archived`。`search` 只搜标题、摘要、标签和 ID，查回答正文需读详情。
2. 调用 `get_question(workspaceId, groupId, questionId)`。读取 `question.rounds`，逐轮按 `itemId` 对应问题，按选项 ID 还原标签，保留 `otherText`、`comment` 和 `answer.overallNote`。布尔值 `false` 也是有效回答。
3. 核实 `round.answer.answeredBy`。仅 `human` 是人工答复，`agent` 和 `cli` 需单列。推荐项、问题已归档、存在某轮答案都不能代替目标项的确认。后续明确修订优先，未解决的冲突列为待确认。
4. 输出决定、影响范围、待答项和来源 `workspaceId/groupId/questionId/roundId + itemId`。传给 AIWanted 时将来源写入任务上下文或评论。只在获准长期保存时将结论和来源交给 MemoryCat。

## 新提问与追问

同一主题合并成一批。写清哪些行为受选择影响，提供可理解的选项、建议及理由。新题用 `ask_question`，`workspace` 和 `group` 可传 ID 或名称，写错可能新建。以下仅为参数示例。

```json
{
  "workspace":"export-demo",
  "group":"csv",
  "title":"没有数据时如何导出？",
  "context":"决定下载接口行为和空数据验收用例。",
  "items":[
    {"id":"empty","type":"single","prompt":"无数据行时希望得到什么？","options":[
      {"id":"header","label":"仅含表头的文件","recommended":true,"description":"保留列结构，便于导入其他工具"},
      {"id":"skip","label":"仅提示无数据，不下载"}
    ]},
    {"id":"note","type":"text","prompt":"有指定的提示文案吗？","required":false}
  ],
  "waitForAnswer":false
}
```

- `boolean / single / multi / text / scale / ranking` 分别对应是非、单选、多选、文本、评分和排序。选择和排序提供稳定的选项 `id`、`label`。只把真正阻塞的选择设为必答。
- 同一决定的后续轮次用 `ask_follow_up`，传 `workspaceId、groupId、questionId、items`。同一问题串行写入。保存返回的真实 ID 与 `roundId`，超时先回查，避免重复提交。
- 默认异步。需要短时等待可用 `waitForAnswer=true`、`timeoutSeconds=120`。等待时只推进与决定无关的工作。恢复时回读指定轮次和后续修订，不把超时视为同意。

## 人工审阅与故障

Stdio 可独立读写。人工答题需要对应网页服务。按本机配置检查 `JUSTASK_PORT` 或 `config/settings.json` 的 `serverPort`，默认 `http://127.0.0.1:4318/api/health`。核对服务名、项目与数据目录，再给用户可访问的首页、工作域、话题组和问题标题。需要启动时可用 Ginkgo 的 JustAsk 按钮或项目根的 `start.bat`。

不要冒充人工答题。只有明确委托 AI 代答才使用项目 CLI，先检查目标轮次是否已有答案。对同轮再次提交会覆盖旧答复。用 `node dist/server/cli/index.js --help` 核对用法，标明 `--by agent --actor "实际执行者"`。不要直接修改归档 JSON。
