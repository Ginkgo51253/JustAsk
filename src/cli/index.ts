#!/usr/bin/env node
import fs from 'node:fs'
import { JustAskStore } from '../core/store.js'
import { revealInExplorer } from '../core/explorer.js'
import type { ItemAnswer, QuestionItem, QuestionStatus } from '../shared/types.js'

const store = new JustAskStore()

function parseArgs(argv: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = []
  const flags: Record<string, string | boolean> = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const eq = token.indexOf('=')
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1)
      } else {
        const key = token.slice(2)
        const next = argv[i + 1]
        if (next && !next.startsWith('--')) {
          flags[key] = next
          i++
        } else {
          flags[key] = true
        }
      }
    } else {
      positional.push(token)
    }
  }
  return { positional, flags }
}

function out(data: unknown): void {
  console.log(JSON.stringify(data, null, 2))
}

function printHelp(): void {
  console.log(`
JustAsk CLI — Agent & human command-line channel for JustAsk

Usage:
  justask tree
  justask list [--workspace <id>] [--group <id>] [--status pending|answered|archived|all] [--search <q>]
  justask get <questionId> [--workspace <id>] [--group <id>]
  justask ask --workspace <nameOrId> --group <nameOrId> --title <title> [--context <text>] [--items <json>] [--items-file <path>]
  justask followup <questionId> [--workspace <id>] [--group <id>] [--title <title>] [--context <text>] --items <json>
  justask answer <questionId> [--round <r1>] --answers <json> [--answers-file <path>] [--note <text>] [--actor <name>] [--by cli|agent|human]
  justask ws-create --title <title> [--id <id>] [--desc <text>]
  justask group-create --workspace <id> --title <title> [--id <id>] [--desc <text>]
  justask rename <workspace|group|question> --workspace <id> [--group <id>] [--question <id>] --title <newTitle>
  justask open <path-or-questionId>
  justask path <questionId>

Examples:
  justask list --status pending
  justask get demo-all-types
  justask answer demo-theme-followup --round r2 --answers '[{"itemId":"allow_live_json_edit","value":true}]' --note "Approved via CLI" --actor "ReviewAgent"
`.trim())
}

async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2))
  const cmd = positional[0]

  if (!cmd || cmd === 'help' || flags.help) {
    printHelp()
    return
  }

  switch (cmd) {
    case 'tree': {
      out(store.getSnapshot())
      return
    }
    case 'list': {
      const items = store.listQuestions({
        workspaceId: typeof flags.workspace === 'string' ? flags.workspace : undefined,
        groupId: typeof flags.group === 'string' ? flags.group : undefined,
        status: typeof flags.status === 'string' ? (flags.status as QuestionStatus | 'all') : undefined,
        search: typeof flags.search === 'string' ? flags.search : undefined
      })
      out({ count: items.length, questions: items })
      return
    }
    case 'get': {
      const qId = positional[1] || String(flags.question ?? '')
      if (!qId) throw new Error('Missing questionId')
      const found =
        typeof flags.workspace === 'string' && typeof flags.group === 'string'
          ? store.getQuestion(flags.workspace, flags.group, qId)
          : store.findQuestionById(qId)
      if (!found) throw new Error(`Question not found: ${qId}`)
      out({ filePath: found.filePath, question: found.entry })
      return
    }
    case 'path': {
      const qId = positional[1] || String(flags.question ?? '')
      if (!qId) throw new Error('Missing questionId')
      const found = store.findQuestionById(qId)
      if (!found) throw new Error(`Question not found: ${qId}`)
      console.log(found.filePath)
      return
    }
    case 'ws-create': {
      if (typeof flags.title !== 'string') throw new Error('Missing --title')
      const ws = store.createWorkspace({
        title: flags.title,
        id: typeof flags.id === 'string' ? flags.id : undefined,
        description: typeof flags.desc === 'string' ? flags.desc : undefined
      })
      out({ ok: true, workspace: ws, dirPath: store.getWorkspaceDir(ws.id) })
      return
    }
    case 'group-create': {
      if (typeof flags.workspace !== 'string' || typeof flags.title !== 'string') {
        throw new Error('Missing --workspace or --title')
      }
      const grp = store.createGroup({
        workspaceId: flags.workspace,
        title: flags.title,
        id: typeof flags.id === 'string' ? flags.id : undefined,
        description: typeof flags.desc === 'string' ? flags.desc : undefined
      })
      out({ ok: true, group: grp, dirPath: store.getGroupDir(grp.workspaceId, grp.id) })
      return
    }
    case 'ask': {
      if (typeof flags.workspace !== 'string' || typeof flags.group !== 'string' || typeof flags.title !== 'string') {
        throw new Error('Missing --workspace, --group, or --title')
      }
      let items: Partial<QuestionItem>[] = []
      if (typeof flags['items-file'] === 'string') {
        items = JSON.parse(fs.readFileSync(flags['items-file'], 'utf-8')) as Partial<QuestionItem>[]
      } else if (typeof flags.items === 'string') {
        items = JSON.parse(flags.items) as Partial<QuestionItem>[]
      } else {
        items = [{ id: 'q1', type: 'text', prompt: typeof flags.prompt === 'string' ? flags.prompt : flags.title }]
      }
      const { workspace, group } = store.ensureWorkspaceAndGroup(flags.workspace, flags.group)
      const created = store.createQuestion({
        workspaceId: workspace.id,
        groupId: group.id,
        title: flags.title,
        context: typeof flags.context === 'string' ? flags.context : undefined,
        roundTitle: typeof flags['round-title'] === 'string' ? flags['round-title'] : undefined,
        askedBy: 'ai',
        askerName: typeof flags.actor === 'string' ? flags.actor : 'CLI Agent',
        items
      })
      out({ ok: true, filePath: created.filePath, question: created.entry })
      return
    }
    case 'followup': {
      const qId = positional[1] || String(flags.question ?? '')
      if (!qId) throw new Error('Missing questionId')
      const found =
        typeof flags.workspace === 'string' && typeof flags.group === 'string'
          ? store.getQuestion(flags.workspace, flags.group, qId)
          : store.findQuestionById(qId)
      if (!found) throw new Error(`Question not found: ${qId}`)
      let items: Partial<QuestionItem>[] = []
      if (typeof flags['items-file'] === 'string') {
        items = JSON.parse(fs.readFileSync(flags['items-file'], 'utf-8')) as Partial<QuestionItem>[]
      } else if (typeof flags.items === 'string') {
        items = JSON.parse(flags.items) as Partial<QuestionItem>[]
      } else {
        throw new Error('Missing --items or --items-file')
      }
      const added = store.addRound({
        workspaceId: found.entry.workspaceId,
        groupId: found.entry.groupId,
        questionId: found.entry.id,
        title: typeof flags.title === 'string' ? flags.title : undefined,
        context: typeof flags.context === 'string' ? flags.context : undefined,
        askedBy: 'ai',
        askerName: typeof flags.actor === 'string' ? flags.actor : 'CLI Agent',
        items
      })
      out({ ok: true, roundId: added.round.roundId, filePath: added.filePath, question: added.entry })
      return
    }
    case 'answer': {
      const qId = positional[1] || String(flags.question ?? '')
      if (!qId) throw new Error('Missing questionId')
      const found =
        typeof flags.workspace === 'string' && typeof flags.group === 'string'
          ? store.getQuestion(flags.workspace, flags.group, qId)
          : store.findQuestionById(qId)
      if (!found) throw new Error(`Question not found: ${qId}`)
      let answers: ItemAnswer[] = []
      if (typeof flags['answers-file'] === 'string') {
        answers = JSON.parse(fs.readFileSync(flags['answers-file'], 'utf-8')) as ItemAnswer[]
      } else if (typeof flags.answers === 'string') {
        answers = JSON.parse(flags.answers) as ItemAnswer[]
      } else {
        throw new Error('Missing --answers or --answers-file')
      }
      const roundId =
        typeof flags.round === 'string'
          ? flags.round
          : found.entry.rounds.find((r) => !r.answer)?.roundId ?? found.entry.rounds[found.entry.rounds.length - 1].roundId
      const by = flags.by === 'agent' || flags.by === 'human' ? flags.by : 'cli'
      const result = store.answerRound({
        workspaceId: found.entry.workspaceId,
        groupId: found.entry.groupId,
        questionId: found.entry.id,
        roundId,
        answers,
        overallNote: typeof flags.note === 'string' ? flags.note : undefined,
        answeredBy: by,
        actorName: typeof flags.actor === 'string' ? flags.actor : 'CLI'
      })
      out({ ok: true, filePath: result.filePath, roundId, status: result.entry.status })
      return
    }
    case 'rename': {
      const target = positional[1]
      if (!target || typeof flags.workspace !== 'string' || typeof flags.title !== 'string') {
        throw new Error('Usage: justask rename <workspace|group|question> --workspace <id> [--group <id>] [--question <id>] --title <newTitle>')
      }
      if (target === 'workspace') {
        out({ ok: true, data: store.renameWorkspace(flags.workspace, flags.title) })
        return
      }
      if (target === 'group' && typeof flags.group === 'string') {
        out({ ok: true, data: store.renameGroup(flags.workspace, flags.group, flags.title) })
        return
      }
      if (target === 'question' && typeof flags.group === 'string' && typeof flags.question === 'string') {
        out({ ok: true, data: store.renameQuestion(flags.workspace, flags.group, flags.question, flags.title).entry })
        return
      }
      throw new Error('Invalid rename arguments')
    }
    case 'open': {
      const target = positional[1]
      if (!target) throw new Error('Missing target path or questionId')
      const maybeQ = store.findQuestionById(target)
      const pathToOpen = maybeQ ? maybeQ.filePath : target
      const res = await revealInExplorer(pathToOpen)
      out(res)
      return
    }
    default:
      throw new Error(`Unknown command: ${cmd}. Run "justask help" for usage.`)
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }))
  process.exit(1)
})
