import { JustAskStore } from './store.js'

/**
 * Populate a small, helpful sample workspace when the archive is empty,
 * demonstrating all 6 question types (boolean, single, multi, text, scale, ranking)
 * and a multi-round conversation example.
 */
export function seedIfEmpty(store: JustAskStore): void {
  const snapshot = store.getSnapshot()
  if (snapshot.workspaces.length > 0) return

  const ws = store.createWorkspace({
    title: 'JustAsk 示例项目',
    id: 'justask-demo',
    description: '用于体验 JustAsk 各类题型、多轮追问与 JSON 归档的示例工作域',
    color: '#fabd2f'
  })

  const grpArch = store.createGroup({
    workspaceId: ws.id,
    id: 'architecture',
    title: '架构与开发方向',
    description: 'AI 提问确认项目核心技术选型与优先级'
  })

  const grpUi = store.createGroup({
    workspaceId: ws.id,
    id: 'ui-ux',
    title: '界面与交互规范',
    description: '确认配色、组件与用户操作流程'
  })

  // Sample 1: Pending batch question showcasing all 6 types!
  store.createQuestion({
    workspaceId: ws.id,
    groupId: grpArch.id,
    id: 'demo-all-types',
    title: '第一期核心功能与题型确认',
    summary: 'AI 一次性汇总 6 个决策点，涵盖布尔、单选、多选、文本、评分与排序。',
    tags: ['v1.0', 'architecture', 'demo'],
    roundTitle: '第 1 轮：初始范围确认',
    context: '为了减少你在 Agent 对话窗里来回确认，我把本次迭代的关键决策汇总到了这里，你可以一次性作答并提交。',
    askedBy: 'ai',
    askerName: 'Antigravity',
    items: [
      {
        id: 'enable_auto_watch',
        type: 'boolean',
        prompt: '是否启用 JSON 归档目录实时监听（CLI 或 MCP 写入后前端自动刷新）？',
        description: '开启后，当外部 Agent 通过 CLI/MCP 提交问题或回答时，浏览器端会通过 SSE 实时更新。',
        trueLabel: '启用实时监听',
        falseLabel: '仅手动刷新',
        defaultValue: true,
        allowComment: true,
        commentPlaceholder: '如有特殊监听要求可在此补充...'
      },
      {
        id: 'archive_format',
        type: 'single',
        prompt: '归档 JSON 的组织粒度更倾向于哪种？',
        options: [
          {
            id: 'per-question',
            label: '一题一文件（推荐）',
            description: '每个问题条目独立保存为 .json，方便 Git diff 与资源管理器定位。',
            recommended: true,
            tag: '默认'
          },
          {
            id: 'per-group',
            label: '话题组单文件',
            description: '同一话题组下的问题合并存储，文件数量更少。'
          },
          {
            id: 'sqlite',
            label: 'SQLite + 导出 JSON',
            description: '数据库主存储，按需导出 JSON 文件。'
          }
        ],
        allowOther: true,
        otherPlaceholder: '填写其他归档方案...'
      },
      {
        id: 'mcp_capabilities',
        type: 'multi',
        prompt: '希望 MCP 优先暴露哪些工具能力？（可多选）',
        options: [
          { id: 'ask_question', label: '发起新提问 / 多题批次', recommended: true },
          { id: 'follow_up', label: '在同一问题下追加新一轮追问', recommended: true },
          { id: 'query_archive', label: '查阅工作域、话题组与历史 JSON 回答', recommended: true },
          { id: 'wait_answer', label: '阻塞等待人工提交回答（可选 timeout）' },
          { id: 'cli_answer', label: '未来允许另一个 AI Agent 协助作答' }
        ],
        allowComment: true
      },
      {
        id: 'priority_order',
        type: 'ranking',
        prompt: '请对以下后续增强方向按优先级排序（越靠上越优先）：',
        options: [
          { id: 'p_export', label: '导出为 Markdown 决策日志' },
          { id: 'p_shortcuts', label: '全键盘快捷键作答（1-9 选择 / Ctrl+Enter 提交）' },
          { id: 'p_search', label: '跨工作域全文检索与标签筛选' },
          { id: 'p_agent_reply', label: '内置 Agent 自动建议/草拟回答' }
        ]
      },
      {
        id: 'urgency_score',
        type: 'scale',
        prompt: '你对当前“跨 Agent CLI 协作作答”功能的需求紧迫度？',
        min: 1,
        max: 5,
        step: 1,
        minLabel: '不急',
        maxLabel: '非常紧迫',
        defaultValue: 4
      },
      {
        id: 'extra_goals',
        type: 'text',
        prompt: '关于 JustAsk 接下来的开发目标，还有哪些你想重点强调的要求？',
        placeholder: '例如：希望支持拖拽排序、或者某个特定的 MCP 客户端配置模板...',
        multiline: true,
        required: false
      }
    ]
  })

  // Sample 2: Answered round + follow-up pending round
  const { entry: themeEntry } = store.createQuestion({
    workspaceId: ws.id,
    groupId: grpUi.id,
    id: 'demo-theme-followup',
    title: '默认主题配色与设置面板风格',
    summary: '演示已作答归档后，AI 在同一问题下继续追问的效果。',
    tags: ['theme', 'gruvbox'],
    roundTitle: '第 1 轮：确认主视觉',
    context: '需要确定默认主题色板和设置弹窗布局。',
    askedBy: 'ai',
    askerName: 'Antigravity',
    items: [
      {
        id: 'theme_preset',
        type: 'single',
        prompt: '默认颜色风格使用哪一套？',
        options: [
          { id: 'gruvbox-dark', label: 'Gruvbox Dark', recommended: true },
          { id: 'gruvbox-light', label: 'Gruvbox Light' },
          { id: 'everforest-dark', label: 'Everforest Dark' }
        ]
      },
      {
        id: 'modal_style',
        type: 'boolean',
        prompt: '设置面板采用参考项目 Negative 的“独立浮窗 + 左 Tab 右页面”风格？',
        trueLabel: '是，采用浮窗',
        falseLabel: '否，内联页面'
      }
    ]
  })

  store.answerRound({
    workspaceId: ws.id,
    groupId: grpUi.id,
    questionId: themeEntry.id,
    roundId: 'r1',
    answeredBy: 'human',
    actorName: 'User',
    answers: [
      { itemId: 'theme_preset', value: 'gruvbox-dark', comment: '护眼、对比度舒适' },
      { itemId: 'modal_style', value: true }
    ],
    overallNote: '主题配置最好独立为 JSON 文件，方便后续自定义微调。'
  })

  store.addRound({
    workspaceId: ws.id,
    groupId: grpUi.id,
    questionId: themeEntry.id,
    title: '第 2 轮：主题 JSON 字段追问',
    context: '收到你的反馈！我已经把主题独立到了 config/theme.json，这里再确认一个细节：',
    askedBy: 'ai',
    askerName: 'Antigravity',
    items: [
      {
        id: 'allow_live_json_edit',
        type: 'boolean',
        prompt: '是否需要在设置面板中提供直接编辑并保存 theme.json 的代码框？',
        trueLabel: '需要',
        falseLabel: '暂不需要'
      }
    ]
  })
}
