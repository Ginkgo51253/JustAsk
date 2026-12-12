import type {
  AppSettings,
  ItemAnswer,
  QuestionEntry,
  QuestionItem,
  StoreSnapshot,
  ThemeConfig
} from '@shared/types'

export interface SettingsPayload {
  settings: AppSettings
  theme: ThemeConfig
  presets: ThemeConfig[]
  paths: {
    projectRoot: string
    dataDir: string
    configDir: string
    settingsPath: string
    themePath: string
    mcpEntry: string
    cliEntry: string
  }
}

export interface QuestionWithPath extends QuestionEntry {
  filePath: string
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  })
  const body = (await res.json()) as { ok: boolean; data?: T; error?: string; target?: string }
  if (!res.ok || !body.ok) {
    throw new Error(body.error || `HTTP ${res.status}`)
  }
  return (body.data !== undefined ? body.data : body) as T
}

export const api = {
  getTree: () => req<StoreSnapshot>('/api/tree'),
  getSettings: () => req<SettingsPayload>('/api/settings'),
  saveSettings: (patch: Partial<AppSettings>) =>
    req<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) }),
  saveThemePreset: (presetId: string) =>
    req<ThemeConfig>('/api/theme', { method: 'PUT', body: JSON.stringify({ presetId }) }),
  saveThemeJson: (theme: ThemeConfig) =>
    req<ThemeConfig>('/api/theme', { method: 'PUT', body: JSON.stringify({ theme }) }),

  createWorkspace: (payload: { title: string; description?: string; color?: string }) =>
    req('/api/workspaces', { method: 'POST', body: JSON.stringify(payload) }),
  renameWorkspace: (workspaceId: string, title: string) =>
    req(`/api/workspaces/${encodeURIComponent(workspaceId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title })
    }),
  deleteWorkspace: (workspaceId: string) =>
    req(`/api/workspaces/${encodeURIComponent(workspaceId)}`, { method: 'DELETE' }),

  createGroup: (workspaceId: string, payload: { title: string; description?: string }) =>
    req(`/api/workspaces/${encodeURIComponent(workspaceId)}/groups`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  renameGroup: (workspaceId: string, groupId: string, title: string) =>
    req(`/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title })
    }),
  deleteGroup: (workspaceId: string, groupId: string) =>
    req(`/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}`, {
      method: 'DELETE'
    }),

  getQuestion: (workspaceId: string, groupId: string, questionId: string) =>
    req<QuestionWithPath>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions/${encodeURIComponent(questionId)}`
    ),
  createQuestion: (
    workspaceId: string,
    groupId: string,
    payload: {
      title: string
      summary?: string
      context?: string
      tags?: string[]
      askedBy?: 'ai' | 'human'
      items: Partial<QuestionItem>[]
    }
  ) =>
    req<QuestionWithPath>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  renameQuestion: (workspaceId: string, groupId: string, questionId: string, title: string) =>
    req<QuestionWithPath>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'PATCH', body: JSON.stringify({ title }) }
    ),
  deleteQuestion: (workspaceId: string, groupId: string, questionId: string) =>
    req(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'DELETE' }
    ),
  addRound: (
    workspaceId: string,
    groupId: string,
    questionId: string,
    payload: { title?: string; context?: string; askedBy?: 'ai' | 'human'; askerName?: string; items: Partial<QuestionItem>[] }
  ) =>
    req<QuestionWithPath>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions/${encodeURIComponent(questionId)}/rounds`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  answerRound: (
    workspaceId: string,
    groupId: string,
    questionId: string,
    roundId: string,
    payload: { answers: ItemAnswer[]; overallNote?: string; actorName?: string; answeredBy?: 'human' | 'cli' | 'agent' }
  ) =>
    req<QuestionWithPath>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/groups/${encodeURIComponent(groupId)}/questions/${encodeURIComponent(questionId)}/rounds/${encodeURIComponent(roundId)}/answer`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  revealPath: (targetPath: string) =>
    req<{ ok: boolean; target: string }>('/api/reveal', {
      method: 'POST',
      body: JSON.stringify({ path: targetPath })
    })
}

export function applyThemeToDocument(theme: ThemeConfig): void {
  const root = document.documentElement
  root.setAttribute('data-theme', theme.id)
  root.style.colorScheme = theme.mode
  for (const [key, value] of Object.entries(theme.vars)) {
    root.style.setProperty(key, value)
  }
  if (theme.fonts?.ui) root.style.setProperty('--font-ui', theme.fonts.ui)
  if (theme.fonts?.mono) root.style.setProperty('--font-mono', theme.fonts.mono)
  if (theme.fonts?.baseSize) root.style.setProperty('--font-size', `${theme.fonts.baseSize}px`)
  if (theme.fonts?.radius !== undefined) root.style.setProperty('--radius', `${theme.fonts.radius}px`)
}
