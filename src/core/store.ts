import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type {
  ItemAnswer,
  QuestionEntry,
  QuestionItem,
  QuestionRound,
  QuestionStatus,
  QuestionSummary,
  RoundAnswer,
  StoreSnapshot,
  TopicGroupMeta,
  TopicGroupTreeNode,
  WorkspaceMeta,
  WorkspaceTreeNode
} from '../shared/types.js'
import { getDataDir } from './paths.js'

const WORKSPACE_META_FILE = 'workspace.json'
const GROUP_META_FILE = 'group.json'

function nowIso(): string {
  return new Date().toISOString()
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true })
}

function safeId(raw: string, prefix: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9\-\u4e00-\u9fa5]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  if (cleaned) return cleaned
  const short = crypto.randomBytes(4).toString('hex')
  return `${prefix}-${short}`
}

function uniqueId(desired: string, existsFn: (id: string) => boolean): string {
  if (!existsFn(desired)) return desired
  let counter = 2
  while (existsFn(`${desired}-${counter}`)) {
    counter++
  }
  return `${desired}-${counter}`
}

function assertSafeSegment(segment: string, label: string): void {
  if (!segment || segment.includes('..') || segment.includes('/') || segment.includes('\\') || segment.includes('\0')) {
    throw new Error(`Invalid ${label}: "${segment}"`)
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath))
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
  fs.renameSync(tmp, filePath)
}

function readJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T
  } catch {
    return null
  }
}

function computeStatus(entry: QuestionEntry): QuestionStatus {
  if (entry.status === 'archived') return 'archived'
  const hasPending = entry.rounds.some((r) => !r.answer)
  return hasPending ? 'pending' : 'answered'
}

export class JustAskStore {
  public readonly dataDir: string

  constructor(dataDir?: string) {
    this.dataDir = path.resolve(dataDir ?? getDataDir())
    ensureDir(this.dataDir)
  }

  public getWorkspaceDir(workspaceId: string): string {
    assertSafeSegment(workspaceId, 'workspaceId')
    return path.join(this.dataDir, workspaceId)
  }

  public getGroupDir(workspaceId: string, groupId: string): string {
    assertSafeSegment(groupId, 'groupId')
    return path.join(this.getWorkspaceDir(workspaceId), groupId)
  }

  public getQuestionFilePath(workspaceId: string, groupId: string, questionId: string): string {
    assertSafeSegment(questionId, 'questionId')
    return path.join(this.getGroupDir(workspaceId, groupId), `${questionId}.json`)
  }

  public getSnapshot(): StoreSnapshot {
    ensureDir(this.dataDir)
    const wsEntries = fs.readdirSync(this.dataDir, { withFileTypes: true }).filter((d) => d.isDirectory())

    const workspaces: WorkspaceTreeNode[] = []
    let totalGroups = 0
    let totalQuestions = 0
    let totalPending = 0
    let totalAnswered = 0

    for (const wsDirEntry of wsEntries) {
      const wsId = wsDirEntry.name
      const wsDir = path.join(this.dataDir, wsId)
      const meta = readJson<WorkspaceMeta>(path.join(wsDir, WORKSPACE_META_FILE))
      if (!meta) continue

      const groupEntries = fs.readdirSync(wsDir, { withFileTypes: true }).filter((d) => d.isDirectory())
      const groups: TopicGroupTreeNode[] = []

      for (const gDirEntry of groupEntries) {
        const gId = gDirEntry.name
        const gDir = path.join(wsDir, gId)
        const gMeta = readJson<TopicGroupMeta>(path.join(gDir, GROUP_META_FILE))
        if (!gMeta) continue

        const qFiles = fs
          .readdirSync(gDir, { withFileTypes: true })
          .filter((f) => f.isFile() && f.name.endsWith('.json') && f.name !== GROUP_META_FILE && !f.name.endsWith('.tmp'))

        const questions: QuestionSummary[] = []
        for (const qFile of qFiles) {
          const fullPath = path.join(gDir, qFile.name)
          const q = readJson<QuestionEntry>(fullPath)
          if (!q || !q.id) continue
          const pendingRounds = q.rounds.filter((r) => !r.answer).length
          const status = computeStatus(q)
          const itemCount = q.rounds.reduce((acc, r) => acc + (r.items?.length ?? 0), 0)
          questions.push({
            id: q.id,
            workspaceId: wsId,
            groupId: gId,
            title: q.title,
            summary: q.summary,
            tags: q.tags,
            status,
            roundCount: q.rounds.length,
            pendingRounds,
            itemCount,
            filePath: fullPath,
            createdAt: q.createdAt,
            updatedAt: q.updatedAt
          })
          totalQuestions++
          if (status === 'pending') totalPending++
          else if (status === 'answered') totalAnswered++
        }

        questions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        groups.push({
          ...gMeta,
          id: gId,
          workspaceId: wsId,
          dirPath: gDir,
          questions
        })
        totalGroups++
      }

      groups.sort((a, b) => (a.order - b.order) || a.createdAt.localeCompare(b.createdAt))
      workspaces.push({
        ...meta,
        id: wsId,
        dirPath: wsDir,
        groups
      })
    }

    workspaces.sort((a, b) => (a.order - b.order) || a.createdAt.localeCompare(b.createdAt))

    return {
      dataDir: this.dataDir,
      workspaces,
      stats: {
        workspaces: workspaces.length,
        groups: totalGroups,
        questions: totalQuestions,
        pending: totalPending,
        answered: totalAnswered
      }
    }
  }

  public createWorkspace(input: {
    title: string
    id?: string
    description?: string
    icon?: string
    color?: string
  }): WorkspaceMeta {
    const title = input.title.trim()
    if (!title) throw new Error('Workspace title cannot be empty')
    const baseId = safeId(input.id || title, 'ws')
    const id = uniqueId(baseId, (cand) => fs.existsSync(path.join(this.dataDir, cand)))
    const snapshot = this.getSnapshot()
    const ts = nowIso()
    const meta: WorkspaceMeta = {
      schemaVersion: 1,
      id,
      title,
      description: input.description?.trim() || undefined,
      icon: input.icon?.trim() || undefined,
      color: input.color?.trim() || undefined,
      order: snapshot.workspaces.length,
      createdAt: ts,
      updatedAt: ts
    }
    const dir = this.getWorkspaceDir(id)
    ensureDir(dir)
    writeJsonAtomic(path.join(dir, WORKSPACE_META_FILE), meta)
    return meta
  }

  public renameWorkspace(workspaceId: string, newTitle: string, description?: string): WorkspaceMeta {
    const title = newTitle.trim()
    if (!title) throw new Error('Workspace title cannot be empty')
    const metaPath = path.join(this.getWorkspaceDir(workspaceId), WORKSPACE_META_FILE)
    const meta = readJson<WorkspaceMeta>(metaPath)
    if (!meta) throw new Error(`Workspace not found: ${workspaceId}`)
    meta.title = title
    if (description !== undefined) meta.description = description.trim() || undefined
    meta.updatedAt = nowIso()
    writeJsonAtomic(metaPath, meta)
    return meta
  }

  public deleteWorkspace(workspaceId: string): boolean {
    const dir = this.getWorkspaceDir(workspaceId)
    if (!fs.existsSync(dir)) return false
    fs.rmSync(dir, { recursive: true, force: true })
    return true
  }

  public createGroup(input: {
    workspaceId: string
    title: string
    id?: string
    description?: string
  }): TopicGroupMeta {
    const wsDir = this.getWorkspaceDir(input.workspaceId)
    if (!fs.existsSync(path.join(wsDir, WORKSPACE_META_FILE))) {
      throw new Error(`Workspace not found: ${input.workspaceId}`)
    }
    const title = input.title.trim()
    if (!title) throw new Error('Topic group title cannot be empty')
    const baseId = safeId(input.id || title, 'group')
    const id = uniqueId(baseId, (cand) => fs.existsSync(path.join(wsDir, cand)))
    const existingDirs = fs.readdirSync(wsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).length
    const ts = nowIso()
    const meta: TopicGroupMeta = {
      schemaVersion: 1,
      id,
      workspaceId: input.workspaceId,
      title,
      description: input.description?.trim() || undefined,
      order: existingDirs,
      createdAt: ts,
      updatedAt: ts
    }
    const gDir = this.getGroupDir(input.workspaceId, id)
    ensureDir(gDir)
    writeJsonAtomic(path.join(gDir, GROUP_META_FILE), meta)
    return meta
  }

  public renameGroup(workspaceId: string, groupId: string, newTitle: string, description?: string): TopicGroupMeta {
    const title = newTitle.trim()
    if (!title) throw new Error('Topic group title cannot be empty')
    const metaPath = path.join(this.getGroupDir(workspaceId, groupId), GROUP_META_FILE)
    const meta = readJson<TopicGroupMeta>(metaPath)
    if (!meta) throw new Error(`Topic group not found: ${workspaceId}/${groupId}`)
    meta.title = title
    if (description !== undefined) meta.description = description.trim() || undefined
    meta.updatedAt = nowIso()
    writeJsonAtomic(metaPath, meta)
    return meta
  }

  public deleteGroup(workspaceId: string, groupId: string): boolean {
    const dir = this.getGroupDir(workspaceId, groupId)
    if (!fs.existsSync(dir)) return false
    fs.rmSync(dir, { recursive: true, force: true })
    return true
  }

  public ensureWorkspaceAndGroup(workspaceTitleOrId: string, groupTitleOrId: string): {
    workspace: WorkspaceMeta
    group: TopicGroupMeta
  } {
    const snapshot = this.getSnapshot()
    let ws = snapshot.workspaces.find(
      (w) => w.id === workspaceTitleOrId || w.title.toLowerCase() === workspaceTitleOrId.toLowerCase()
    )
    let workspace: WorkspaceMeta
    if (ws) {
      workspace = ws
    } else {
      workspace = this.createWorkspace({ title: workspaceTitleOrId })
    }

    const refreshed = this.getSnapshot()
    const wsNode = refreshed.workspaces.find((w) => w.id === workspace.id)!
    let grp = wsNode.groups.find(
      (g) => g.id === groupTitleOrId || g.title.toLowerCase() === groupTitleOrId.toLowerCase()
    )
    const group: TopicGroupMeta = grp
      ? grp
      : this.createGroup({ workspaceId: workspace.id, title: groupTitleOrId })

    return { workspace, group }
  }

  private normalizeItems(items: Partial<QuestionItem>[]): QuestionItem[] {
    return items.map((item, idx) => {
      const id = item.id?.trim() || `q${idx + 1}`
      const type = item.type ?? 'text'
      const options = item.options?.map((opt, optIdx) => ({
        id: opt.id?.trim() || `opt${optIdx + 1}`,
        label: opt.label,
        description: opt.description,
        recommended: opt.recommended,
        tag: opt.tag
      }))
      return {
        id,
        type,
        prompt: item.prompt?.trim() || `问题 ${idx + 1}`,
        description: item.description,
        required: item.required ?? true,
        options,
        allowOther: item.allowOther,
        otherPlaceholder: item.otherPlaceholder,
        allowComment: item.allowComment ?? (type !== 'text'),
        commentPlaceholder: item.commentPlaceholder,
        placeholder: item.placeholder,
        multiline: item.multiline ?? (type === 'text'),
        defaultValue: item.defaultValue,
        trueLabel: item.trueLabel,
        falseLabel: item.falseLabel,
        min: item.min ?? (type === 'scale' ? 1 : undefined),
        max: item.max ?? (type === 'scale' ? 5 : undefined),
        step: item.step ?? (type === 'scale' ? 1 : undefined),
        minLabel: item.minLabel,
        maxLabel: item.maxLabel
      }
    })
  }

  public createQuestion(input: {
    workspaceId: string
    groupId: string
    title: string
    id?: string
    summary?: string
    tags?: string[]
    roundTitle?: string
    context?: string
    askedBy?: 'ai' | 'human'
    askerName?: string
    items: Partial<QuestionItem>[]
  }): { entry: QuestionEntry; filePath: string } {
    const gDir = this.getGroupDir(input.workspaceId, input.groupId)
    if (!fs.existsSync(path.join(gDir, GROUP_META_FILE))) {
      throw new Error(`Topic group not found: ${input.workspaceId}/${input.groupId}`)
    }
    const title = input.title.trim()
    if (!title) throw new Error('Question title cannot be empty')

    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const baseId = input.id ? safeId(input.id, 'q') : `${datePart}-${safeId(title, 'q')}`
    const id = uniqueId(baseId, (cand) => fs.existsSync(path.join(gDir, `${cand}.json`)))
    const ts = nowIso()

    const round: QuestionRound = {
      roundId: 'r1',
      index: 1,
      title: input.roundTitle?.trim() || undefined,
      context: input.context?.trim() || undefined,
      askedBy: input.askedBy ?? 'ai',
      askerName: input.askerName?.trim() || undefined,
      createdAt: ts,
      items: this.normalizeItems(input.items)
    }

    const entry: QuestionEntry = {
      schemaVersion: 1,
      id,
      workspaceId: input.workspaceId,
      groupId: input.groupId,
      title,
      summary: input.summary?.trim() || undefined,
      tags: input.tags?.filter(Boolean),
      status: 'pending',
      createdAt: ts,
      updatedAt: ts,
      rounds: [round]
    }

    const filePath = this.getQuestionFilePath(input.workspaceId, input.groupId, id)
    writeJsonAtomic(filePath, entry)
    return { entry, filePath }
  }

  public getQuestion(workspaceId: string, groupId: string, questionId: string): {
    entry: QuestionEntry
    filePath: string
  } | null {
    const filePath = this.getQuestionFilePath(workspaceId, groupId, questionId)
    const entry = readJson<QuestionEntry>(filePath)
    if (!entry) return null
    entry.status = computeStatus(entry)
    return { entry, filePath }
  }

  public findQuestionById(questionId: string): { entry: QuestionEntry; filePath: string } | null {
    const snapshot = this.getSnapshot()
    for (const ws of snapshot.workspaces) {
      for (const grp of ws.groups) {
        const hit = grp.questions.find((q) => q.id === questionId)
        if (hit) {
          return this.getQuestion(ws.id, grp.id, hit.id)
        }
      }
    }
    return null
  }

  public addRound(input: {
    workspaceId: string
    groupId: string
    questionId: string
    title?: string
    context?: string
    askedBy?: 'ai' | 'human'
    askerName?: string
    items: Partial<QuestionItem>[]
  }): { entry: QuestionEntry; round: QuestionRound; filePath: string } {
    const found = this.getQuestion(input.workspaceId, input.groupId, input.questionId)
    if (!found) {
      throw new Error(`Question not found: ${input.workspaceId}/${input.groupId}/${input.questionId}`)
    }
    const { entry, filePath } = found
    const nextIndex = entry.rounds.length + 1
    const round: QuestionRound = {
      roundId: `r${nextIndex}`,
      index: nextIndex,
      title: input.title?.trim() || undefined,
      context: input.context?.trim() || undefined,
      askedBy: input.askedBy ?? 'ai',
      askerName: input.askerName?.trim() || undefined,
      createdAt: nowIso(),
      items: this.normalizeItems(input.items)
    }
    entry.rounds.push(round)
    entry.status = computeStatus(entry)
    entry.updatedAt = nowIso()
    writeJsonAtomic(filePath, entry)
    return { entry, round, filePath }
  }

  public answerRound(input: {
    workspaceId: string
    groupId: string
    questionId: string
    roundId: string
    answers: ItemAnswer[]
    overallNote?: string
    answeredBy?: 'human' | 'cli' | 'agent'
    actorName?: string
  }): { entry: QuestionEntry; filePath: string } {
    const found = this.getQuestion(input.workspaceId, input.groupId, input.questionId)
    if (!found) {
      throw new Error(`Question not found: ${input.workspaceId}/${input.groupId}/${input.questionId}`)
    }
    const { entry, filePath } = found
    const round = entry.rounds.find((r) => r.roundId === input.roundId)
    if (!round) {
      throw new Error(`Round not found: ${input.roundId} in question ${input.questionId}`)
    }
    const answer: RoundAnswer = {
      answers: input.answers,
      overallNote: input.overallNote?.trim() || undefined,
      answeredAt: nowIso(),
      answeredBy: input.answeredBy ?? 'human',
      actorName: input.actorName?.trim() || undefined
    }
    round.answer = answer
    entry.status = computeStatus(entry)
    entry.updatedAt = nowIso()
    writeJsonAtomic(filePath, entry)
    return { entry, filePath }
  }

  public renameQuestion(workspaceId: string, groupId: string, questionId: string, newTitle: string): {
    entry: QuestionEntry
    filePath: string
  } {
    const title = newTitle.trim()
    if (!title) throw new Error('Question title cannot be empty')
    const found = this.getQuestion(workspaceId, groupId, questionId)
    if (!found) {
      throw new Error(`Question not found: ${workspaceId}/${groupId}/${questionId}`)
    }
    found.entry.title = title
    found.entry.updatedAt = nowIso()
    writeJsonAtomic(found.filePath, found.entry)
    return found
  }

  public updateQuestionStatus(
    workspaceId: string,
    groupId: string,
    questionId: string,
    status: QuestionStatus
  ): { entry: QuestionEntry; filePath: string } {
    const found = this.getQuestion(workspaceId, groupId, questionId)
    if (!found) {
      throw new Error(`Question not found: ${workspaceId}/${groupId}/${questionId}`)
    }
    found.entry.status = status
    found.entry.updatedAt = nowIso()
    writeJsonAtomic(found.filePath, found.entry)
    return found
  }

  public deleteQuestion(workspaceId: string, groupId: string, questionId: string): boolean {
    const filePath = this.getQuestionFilePath(workspaceId, groupId, questionId)
    if (!fs.existsSync(filePath)) return false
    fs.unlinkSync(filePath)
    return true
  }

  public listQuestions(filter?: {
    workspaceId?: string
    groupId?: string
    status?: QuestionStatus | 'all'
    search?: string
  }): QuestionSummary[] {
    const snapshot = this.getSnapshot()
    const results: QuestionSummary[] = []
    const q = filter?.search?.trim().toLowerCase()

    for (const ws of snapshot.workspaces) {
      if (filter?.workspaceId && ws.id !== filter.workspaceId) continue
      for (const grp of ws.groups) {
        if (filter?.groupId && grp.id !== filter.groupId) continue
        for (const item of grp.questions) {
          if (filter?.status && filter.status !== 'all' && item.status !== filter.status) continue
          if (q) {
            const hay = `${item.title} ${item.summary ?? ''} ${item.tags?.join(' ') ?? ''} ${item.id}`.toLowerCase()
            if (!hay.includes(q)) continue
          }
          results.push(item)
        }
      }
    }
    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  public async waitForRoundAnswer(
    workspaceId: string,
    groupId: string,
    questionId: string,
    roundId: string,
    timeoutMs = 120_000,
    pollMs = 1000
  ): Promise<{ answered: boolean; entry: QuestionEntry | null; filePath: string | null }> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const found = this.getQuestion(workspaceId, groupId, questionId)
      if (!found) {
        return { answered: false, entry: null, filePath: null }
      }
      const round = found.entry.rounds.find((r) => r.roundId === roundId)
      if (round?.answer) {
        return { answered: true, entry: found.entry, filePath: found.filePath }
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs))
    }
    const last = this.getQuestion(workspaceId, groupId, questionId)
    return {
      answered: false,
      entry: last?.entry ?? null,
      filePath: last?.filePath ?? null
    }
  }
}
