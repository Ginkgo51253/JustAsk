import fs from 'node:fs'
import path from 'node:path'
import express, { type Request, type Response } from 'express'
import cors from 'cors'
import { JustAskStore } from '../core/store.js'
import { seedIfEmpty } from '../core/seed.js'
import { readSettings, writeSettings, readThemeConfig, writeThemeConfig, getSettingsPath, getThemePath } from '../core/config.js'
import { revealInExplorer } from '../core/explorer.js'
import { getProjectRoot, getConfigDir } from '../core/paths.js'
import { THEME_PRESETS, getThemePreset } from '../shared/theme.js'
import type { ItemAnswer, QuestionItem, QuestionStatus, ThemeConfig } from '../shared/types.js'

const store = new JustAskStore()
seedIfEmpty(store)

const app = express()
app.use(cors())
app.use(express.json({ limit: '5mb' }))

// ---- SSE live update clients ----
const sseClients = new Set<Response>()

function broadcast(event: string, payload: unknown = {}): void {
  const data = `event: ${event}\ndata: ${JSON.stringify({ ...((payload as object) ?? {}), ts: Date.now() })}\n\n`
  for (const res of sseClients) {
    try {
      res.write(data)
    } catch {
      sseClients.delete(res)
    }
  }
}

// Debounced filesystem watcher so MCP/CLI/external edits immediately reflect in UI
let watchTimer: NodeJS.Timeout | null = null
try {
  fs.watch(store.dataDir, { recursive: true }, (_eventType, filename) => {
    if (!filename || filename.endsWith('.tmp')) return
    if (watchTimer) clearTimeout(watchTimer)
    watchTimer = setTimeout(() => {
      broadcast('store:changed', { file: filename })
    }, 120)
  })
} catch {
  // recursive watch may not be supported on some platforms
}

app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`)
  sseClients.add(res)

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n')
    } catch {
      clearInterval(keepAlive)
      sseClients.delete(res)
    }
  }, 25000)

  req.on('close', () => {
    clearInterval(keepAlive)
    sseClients.delete(res)
  })
})

function handleError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err)
  const status = /not found/i.test(message) ? 404 : /invalid|cannot be empty/i.test(message) ? 400 : 500
  res.status(status).json({ ok: false, error: message })
}

// ---- Snapshot & Info ----
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    name: 'JustAsk',
    projectRoot: getProjectRoot(),
    dataDir: store.dataDir,
    configDir: getConfigDir(),
    mcpScript: path.join(getProjectRoot(), 'dist', 'server', 'mcp', 'index.js'),
    cliScript: path.join(getProjectRoot(), 'dist', 'server', 'cli', 'index.js')
  })
})

app.get('/api/tree', (_req: Request, res: Response) => {
  try {
    res.json({ ok: true, data: store.getSnapshot() })
  } catch (err) {
    handleError(res, err)
  }
})

// ---- Settings & Theme ----
app.get('/api/settings', (_req: Request, res: Response) => {
  try {
    res.json({
      ok: true,
      data: {
        settings: readSettings(),
        theme: readThemeConfig(),
        presets: THEME_PRESETS,
        paths: {
          projectRoot: getProjectRoot(),
          dataDir: store.dataDir,
          configDir: getConfigDir(),
          settingsPath: getSettingsPath(),
          themePath: getThemePath(),
          mcpEntry: path.join(getProjectRoot(), 'dist', 'server', 'mcp', 'index.js'),
          cliEntry: path.join(getProjectRoot(), 'dist', 'server', 'cli', 'index.js')
        }
      }
    })
  } catch (err) {
    handleError(res, err)
  }
})

app.put('/api/settings', (req: Request, res: Response) => {
  try {
    const current = readSettings()
    const next = writeSettings({ ...current, ...req.body })
    broadcast('settings:changed', { settings: next })
    res.json({ ok: true, data: next })
  } catch (err) {
    handleError(res, err)
  }
})

app.put('/api/theme', (req: Request, res: Response) => {
  try {
    let nextTheme: ThemeConfig
    if (req.body.presetId && !req.body.theme) {
      nextTheme = getThemePreset(String(req.body.presetId))
      const settings = readSettings()
      writeSettings({ ...settings, themeId: nextTheme.id })
    } else {
      nextTheme = req.body.theme as ThemeConfig
    }
    const saved = writeThemeConfig(nextTheme)
    broadcast('theme:changed', { theme: saved })
    res.json({ ok: true, data: saved })
  } catch (err) {
    handleError(res, err)
  }
})

// ---- Workspaces ----
app.post('/api/workspaces', (req: Request, res: Response) => {
  try {
    const ws = store.createWorkspace({
      title: String(req.body.title ?? ''),
      id: req.body.id ? String(req.body.id) : undefined,
      description: req.body.description ? String(req.body.description) : undefined,
      color: req.body.color ? String(req.body.color) : undefined
    })
    broadcast('store:changed', { workspaceId: ws.id })
    res.status(201).json({ ok: true, data: ws })
  } catch (err) {
    handleError(res, err)
  }
})

app.patch('/api/workspaces/:workspaceId', (req: Request, res: Response) => {
  try {
    const ws = store.renameWorkspace(
      String(req.params.workspaceId),
      String(req.body.title ?? ''),
      req.body.description !== undefined ? String(req.body.description) : undefined
    )
    broadcast('store:changed', { workspaceId: ws.id })
    res.json({ ok: true, data: ws })
  } catch (err) {
    handleError(res, err)
  }
})

app.delete('/api/workspaces/:workspaceId', (req: Request, res: Response) => {
  try {
    const ok = store.deleteWorkspace(String(req.params.workspaceId))
    broadcast('store:changed', {})
    res.json({ ok })
  } catch (err) {
    handleError(res, err)
  }
})

// ---- Topic Groups ----
app.post('/api/workspaces/:workspaceId/groups', (req: Request, res: Response) => {
  try {
    const grp = store.createGroup({
      workspaceId: String(req.params.workspaceId),
      title: String(req.body.title ?? ''),
      id: req.body.id ? String(req.body.id) : undefined,
      description: req.body.description ? String(req.body.description) : undefined
    })
    broadcast('store:changed', { workspaceId: grp.workspaceId, groupId: grp.id })
    res.status(201).json({ ok: true, data: grp })
  } catch (err) {
    handleError(res, err)
  }
})

app.patch('/api/workspaces/:workspaceId/groups/:groupId', (req: Request, res: Response) => {
  try {
    const grp = store.renameGroup(
      String(req.params.workspaceId),
      String(req.params.groupId),
      String(req.body.title ?? ''),
      req.body.description !== undefined ? String(req.body.description) : undefined
    )
    broadcast('store:changed', { workspaceId: grp.workspaceId, groupId: grp.id })
    res.json({ ok: true, data: grp })
  } catch (err) {
    handleError(res, err)
  }
})

app.delete('/api/workspaces/:workspaceId/groups/:groupId', (req: Request, res: Response) => {
  try {
    const ok = store.deleteGroup(String(req.params.workspaceId), String(req.params.groupId))
    broadcast('store:changed', {})
    res.json({ ok })
  } catch (err) {
    handleError(res, err)
  }
})

// ---- Questions ----
app.get('/api/questions', (req: Request, res: Response) => {
  try {
    const list = store.listQuestions({
      workspaceId: req.query.workspaceId ? String(req.query.workspaceId) : undefined,
      groupId: req.query.groupId ? String(req.query.groupId) : undefined,
      status: req.query.status ? (String(req.query.status) as QuestionStatus | 'all') : undefined,
      search: req.query.search ? String(req.query.search) : undefined
    })
    res.json({ ok: true, data: list })
  } catch (err) {
    handleError(res, err)
  }
})

app.get('/api/workspaces/:workspaceId/groups/:groupId/questions/:questionId', (req: Request, res: Response) => {
  try {
    const found = store.getQuestion(
      String(req.params.workspaceId),
      String(req.params.groupId),
      String(req.params.questionId)
    )
    if (!found) {
      res.status(404).json({ ok: false, error: 'Question not found' })
      return
    }
    res.json({ ok: true, data: { ...found.entry, filePath: found.filePath } })
  } catch (err) {
    handleError(res, err)
  }
})

app.post('/api/workspaces/:workspaceId/groups/:groupId/questions', (req: Request, res: Response) => {
  try {
    const items: Partial<QuestionItem>[] = Array.isArray(req.body.items) && req.body.items.length > 0
      ? req.body.items
      : [
          {
            id: 'q1',
            type: 'text',
            prompt: String(req.body.prompt ?? req.body.title ?? '请提供你的意见'),
            multiline: true
          }
        ]
    const created = store.createQuestion({
      workspaceId: String(req.params.workspaceId),
      groupId: String(req.params.groupId),
      title: String(req.body.title ?? ''),
      id: req.body.id ? String(req.body.id) : undefined,
      summary: req.body.summary ? String(req.body.summary) : undefined,
      tags: Array.isArray(req.body.tags) ? req.body.tags.map(String) : undefined,
      roundTitle: req.body.roundTitle ? String(req.body.roundTitle) : undefined,
      context: req.body.context ? String(req.body.context) : undefined,
      askedBy: req.body.askedBy === 'human' ? 'human' : 'ai',
      askerName: req.body.askerName ? String(req.body.askerName) : undefined,
      items
    })
    broadcast('store:changed', {
      workspaceId: created.entry.workspaceId,
      groupId: created.entry.groupId,
      questionId: created.entry.id
    })
    res.status(201).json({ ok: true, data: { ...created.entry, filePath: created.filePath } })
  } catch (err) {
    handleError(res, err)
  }
})

app.patch('/api/workspaces/:workspaceId/groups/:groupId/questions/:questionId', (req: Request, res: Response) => {
  try {
    const wsId = String(req.params.workspaceId)
    const gId = String(req.params.groupId)
    const qId = String(req.params.questionId)
    let result
    if (req.body.title !== undefined) {
      result = store.renameQuestion(wsId, gId, qId, String(req.body.title))
    } else if (req.body.status !== undefined) {
      result = store.updateQuestionStatus(wsId, gId, qId, req.body.status as QuestionStatus)
    } else {
      res.status(400).json({ ok: false, error: 'Nothing to update' })
      return
    }
    broadcast('store:changed', { workspaceId: wsId, groupId: gId, questionId: qId })
    res.json({ ok: true, data: { ...result.entry, filePath: result.filePath } })
  } catch (err) {
    handleError(res, err)
  }
})

app.delete('/api/workspaces/:workspaceId/groups/:groupId/questions/:questionId', (req: Request, res: Response) => {
  try {
    const ok = store.deleteQuestion(
      String(req.params.workspaceId),
      String(req.params.groupId),
      String(req.params.questionId)
    )
    broadcast('store:changed', {})
    res.json({ ok })
  } catch (err) {
    handleError(res, err)
  }
})

app.post('/api/workspaces/:workspaceId/groups/:groupId/questions/:questionId/rounds', (req: Request, res: Response) => {
  try {
    const wsId = String(req.params.workspaceId)
    const gId = String(req.params.groupId)
    const qId = String(req.params.questionId)
    const result = store.addRound({
      workspaceId: wsId,
      groupId: gId,
      questionId: qId,
      title: req.body.title ? String(req.body.title) : undefined,
      context: req.body.context ? String(req.body.context) : undefined,
      askedBy: req.body.askedBy === 'human' ? 'human' : 'ai',
      askerName: req.body.askerName ? String(req.body.askerName) : undefined,
      items: Array.isArray(req.body.items) ? req.body.items : []
    })
    broadcast('store:changed', { workspaceId: wsId, groupId: gId, questionId: qId, roundId: result.round.roundId })
    res.status(201).json({ ok: true, data: { ...result.entry, filePath: result.filePath } })
  } catch (err) {
    handleError(res, err)
  }
})

app.post(
  '/api/workspaces/:workspaceId/groups/:groupId/questions/:questionId/rounds/:roundId/answer',
  (req: Request, res: Response) => {
    try {
      const wsId = String(req.params.workspaceId)
      const gId = String(req.params.groupId)
      const qId = String(req.params.questionId)
      const roundId = String(req.params.roundId)
      const answers = Array.isArray(req.body.answers) ? (req.body.answers as ItemAnswer[]) : []
      const result = store.answerRound({
        workspaceId: wsId,
        groupId: gId,
        questionId: qId,
        roundId,
        answers,
        overallNote: req.body.overallNote ? String(req.body.overallNote) : undefined,
        answeredBy: req.body.answeredBy === 'cli' || req.body.answeredBy === 'agent' ? req.body.answeredBy : 'human',
        actorName: req.body.actorName ? String(req.body.actorName) : readSettings().defaultActorName
      })
      broadcast('store:changed', { workspaceId: wsId, groupId: gId, questionId: qId, roundId })
      res.json({ ok: true, data: { ...result.entry, filePath: result.filePath } })
    } catch (err) {
      handleError(res, err)
    }
  }
)

// ---- Reveal in Explorer ----
app.post('/api/reveal', async (req: Request, res: Response) => {
  try {
    const targetPath = String(req.body.path ?? '')
    if (!targetPath) {
      res.status(400).json({ ok: false, error: 'Missing path' })
      return
    }
    // Safety: only allow revealing paths inside projectRoot or dataDir
    const resolved = path.resolve(targetPath)
    const allowedRoots = [path.resolve(getProjectRoot()), path.resolve(store.dataDir), path.resolve(getConfigDir())]
    const allowed = allowedRoots.some((root) => resolved.toLowerCase().startsWith(root.toLowerCase()))
    if (!allowed) {
      res.status(403).json({ ok: false, error: 'Refused to open path outside JustAsk directories' })
      return
    }
    const result = await revealInExplorer(resolved)
    res.json(result)
  } catch (err) {
    handleError(res, err)
  }
})

// ---- Serve built frontend if present ----
const webDist = path.join(getProjectRoot(), 'dist', 'web')
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist))
  app.get('/{*splat}', (req: Request, res: Response) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ ok: false, error: 'API route not found' })
      return
    }
    res.sendFile(path.join(webDist, 'index.html'))
  })
}

const settings = readSettings()
const port = Number(process.env.JUSTASK_PORT ?? settings.serverPort ?? 4318)
app.listen(port, '127.0.0.1', () => {
  console.log(`[JustAsk] Server listening on http://127.0.0.1:${port}`)
  console.log(`[JustAsk] Data archive directory: ${store.dataDir}`)
})
