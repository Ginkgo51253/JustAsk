#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { JustAskStore } from '../core/store.js'
import type { QuestionItem } from '../shared/types.js'

const store = new JustAskStore()

const OptionSchema = z.object({
  id: z.string().optional().describe('Option ID (auto-generated if omitted)'),
  label: z.string().describe('Option display text'),
  description: z.string().optional().describe('Optional helper description'),
  recommended: z.boolean().optional().describe('Whether to highlight as recommended'),
  tag: z.string().optional().describe('Optional short badge tag')
})

const QuestionItemSchema = z.object({
  id: z.string().optional().describe('Item ID (e.g. q1, arch_choice)'),
  type: z
    .enum(['boolean', 'single', 'multi', 'text', 'scale', 'ranking'])
    .describe('Answer type: boolean (check/cross), single, multi, text, scale, ranking'),
  prompt: z.string().describe('The question prompt shown to the user'),
  description: z.string().optional().describe('Additional context or explanation'),
  required: z.boolean().optional().describe('Whether required (default true)'),
  options: z.array(OptionSchema).optional().describe('Options for single/multi/ranking types'),
  allowOther: z.boolean().optional().describe('Allow custom "Other" input for single/multi'),
  otherPlaceholder: z.string().optional(),
  allowComment: z.boolean().optional().describe('Show extra comment box under this item'),
  commentPlaceholder: z.string().optional(),
  placeholder: z.string().optional().describe('Placeholder for text input'),
  multiline: z.boolean().optional().describe('Multi-line textarea for text type'),
  trueLabel: z.string().optional().describe('Label for boolean true button'),
  falseLabel: z.string().optional().describe('Label for boolean false button'),
  min: z.number().optional().describe('Min value for scale (default 1)'),
  max: z.number().optional().describe('Max value for scale (default 5)'),
  step: z.number().optional().describe('Step for scale (default 1)'),
  minLabel: z.string().optional(),
  maxLabel: z.string().optional()
})

const server = new McpServer({
  name: 'justask',
  version: '1.0.0'
})

function okJson(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }]
  }
}

function errJson(err: unknown) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: err instanceof Error ? err.message : String(err) }]
  }
}

server.tool(
  'list_workspaces',
  'List all JustAsk workspaces, topic groups, question summaries, and archive stats.',
  {},
  async () => {
    try {
      return okJson(store.getSnapshot())
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'create_workspace',
  'Create a new workspace in JustAsk.',
  {
    title: z.string().describe('Workspace title'),
    id: z.string().optional().describe('Optional slug ID'),
    description: z.string().optional(),
    color: z.string().optional().describe('Optional hex color')
  },
  async (args) => {
    try {
      const ws = store.createWorkspace(args)
      return okJson({ ok: true, workspace: ws, dirPath: store.getWorkspaceDir(ws.id) })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'create_topic_group',
  'Create a topic group inside a workspace.',
  {
    workspaceId: z.string().describe('Workspace ID'),
    title: z.string().describe('Topic group title'),
    id: z.string().optional().describe('Optional slug ID'),
    description: z.string().optional()
  },
  async (args) => {
    try {
      const group = store.createGroup(args)
      return okJson({ ok: true, group, dirPath: store.getGroupDir(args.workspaceId, group.id) })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'ask_question',
  'Create a new question entry (supporting a batch of multiple typed items) in a JustAsk workspace/topic group. Auto-creates the workspace or topic group if missing. Optionally waits for the human to answer.',
  {
    workspace: z.string().describe('Target workspace ID or title (auto-created if not found)'),
    group: z.string().describe('Target topic group ID or title (auto-created if not found)'),
    title: z.string().describe('Short title for the question entry shown in the left tree'),
    summary: z.string().optional().describe('Optional summary'),
    tags: z.array(z.string()).optional(),
    roundTitle: z.string().optional().describe('Optional title for round 1'),
    context: z.string().optional().describe('Background context shown above the questions'),
    askerName: z.string().optional().describe('Name of the AI agent asking'),
    items: z.array(QuestionItemSchema).min(1).describe('One or more question items to ask together'),
    waitForAnswer: z.boolean().optional().describe('If true, block and wait for the answer before returning'),
    timeoutSeconds: z.number().optional().describe('Max seconds to wait when waitForAnswer is true (default 120)')
  },
  async (args) => {
    try {
      const { workspace, group } = store.ensureWorkspaceAndGroup(args.workspace, args.group)
      const created = store.createQuestion({
        workspaceId: workspace.id,
        groupId: group.id,
        title: args.title,
        summary: args.summary,
        tags: args.tags,
        roundTitle: args.roundTitle,
        context: args.context,
        askedBy: 'ai',
        askerName: args.askerName ?? 'MCP Agent',
        items: args.items as Partial<QuestionItem>[]
      })

      if (args.waitForAnswer) {
        const timeoutMs = Math.max(5, Math.min(args.timeoutSeconds ?? 120, 600)) * 1000
        const waited = await store.waitForRoundAnswer(
          workspace.id,
          group.id,
          created.entry.id,
          'r1',
          timeoutMs
        )
        return okJson({
          ok: true,
          answered: waited.answered,
          filePath: created.filePath,
          question: waited.entry ?? created.entry
        })
      }

      return okJson({
        ok: true,
        answered: false,
        workspaceId: workspace.id,
        groupId: group.id,
        questionId: created.entry.id,
        roundId: 'r1',
        filePath: created.filePath,
        question: created.entry
      })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'ask_follow_up',
  'Append a new follow-up question round under an existing question entry. Optionally waits for the human answer.',
  {
    workspaceId: z.string().describe('Workspace ID'),
    groupId: z.string().describe('Topic group ID'),
    questionId: z.string().describe('Existing question entry ID'),
    title: z.string().optional().describe('Round title'),
    context: z.string().optional().describe('Context explaining the follow-up'),
    askerName: z.string().optional(),
    items: z.array(QuestionItemSchema).min(1).describe('Follow-up question items'),
    waitForAnswer: z.boolean().optional(),
    timeoutSeconds: z.number().optional()
  },
  async (args) => {
    try {
      const added = store.addRound({
        workspaceId: args.workspaceId,
        groupId: args.groupId,
        questionId: args.questionId,
        title: args.title,
        context: args.context,
        askedBy: 'ai',
        askerName: args.askerName ?? 'MCP Agent',
        items: args.items as Partial<QuestionItem>[]
      })

      if (args.waitForAnswer) {
        const timeoutMs = Math.max(5, Math.min(args.timeoutSeconds ?? 120, 600)) * 1000
        const waited = await store.waitForRoundAnswer(
          args.workspaceId,
          args.groupId,
          args.questionId,
          added.round.roundId,
          timeoutMs
        )
        return okJson({
          ok: true,
          answered: waited.answered,
          roundId: added.round.roundId,
          filePath: added.filePath,
          question: waited.entry ?? added.entry
        })
      }

      return okJson({
        ok: true,
        answered: false,
        roundId: added.round.roundId,
        filePath: added.filePath,
        question: added.entry
      })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'list_questions',
  'Query archived questions with optional workspace, topic group, status (pending/answered/archived), or keyword filter.',
  {
    workspaceId: z.string().optional(),
    groupId: z.string().optional(),
    status: z.enum(['all', 'pending', 'answered', 'archived']).optional(),
    search: z.string().optional()
  },
  async (args) => {
    try {
      const questions = store.listQuestions(args)
      return okJson({ ok: true, count: questions.length, questions })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'get_question',
  'Read the full archived JSON record (all rounds, items, and human answers) for a specific question entry.',
  {
    workspaceId: z.string().optional().describe('Workspace ID (optional if questionId is unique)'),
    groupId: z.string().optional().describe('Topic group ID (optional if questionId is unique)'),
    questionId: z.string().describe('Question entry ID')
  },
  async (args) => {
    try {
      const found =
        args.workspaceId && args.groupId
          ? store.getQuestion(args.workspaceId, args.groupId, args.questionId)
          : store.findQuestionById(args.questionId)
      if (!found) {
        return errJson(new Error(`Question not found: ${args.questionId}`))
      }
      return okJson({ ok: true, filePath: found.filePath, question: found.entry })
    } catch (err) {
      return errJson(err)
    }
  }
)

server.tool(
  'rename_item',
  'Rename a workspace, topic group, or question entry title.',
  {
    targetType: z.enum(['workspace', 'group', 'question']),
    workspaceId: z.string(),
    groupId: z.string().optional(),
    questionId: z.string().optional(),
    title: z.string()
  },
  async (args) => {
    try {
      if (args.targetType === 'workspace') {
        return okJson({ ok: true, data: store.renameWorkspace(args.workspaceId, args.title) })
      }
      if (args.targetType === 'group' && args.groupId) {
        return okJson({ ok: true, data: store.renameGroup(args.workspaceId, args.groupId, args.title) })
      }
      if (args.targetType === 'question' && args.groupId && args.questionId) {
        return okJson({
          ok: true,
          data: store.renameQuestion(args.workspaceId, args.groupId, args.questionId, args.title).entry
        })
      }
      return errJson(new Error('Missing required IDs for rename_item'))
    } catch (err) {
      return errJson(err)
    }
  }
)

async function main(): Promise<void> {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((err) => {
  console.error('[JustAsk MCP] Fatal error:', err)
  process.exit(1)
})
