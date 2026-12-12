import React, { useCallback, useEffect, useState } from 'react'
import type { AppSettings, ItemAnswer, QuestionItem, StoreSnapshot, ThemeConfig } from '@shared/types'
import { api, applyThemeToDocument, type QuestionWithPath, type SettingsPayload } from './api'
import { TopBar } from './components/TopBar'
import { SidebarTree, type SelectedQuestionRef } from './components/SidebarTree'
import { QuestionView } from './components/QuestionView'
import { SettingsModal } from './components/SettingsModal'
import { NewItemModal, type NewItemMode } from './components/NewItemModal'

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<StoreSnapshot>({
    dataDir: '',
    workspaces: [],
    stats: { workspaces: 0, groups: 0, questions: 0, pending: 0, answered: 0 }
  })
  const [settingsData, setSettingsData] = useState<SettingsPayload | null>(null)
  const [selected, setSelected] = useState<SelectedQuestionRef | null>(null)
  const [activeQuestion, setActiveQuestion] = useState<QuestionWithPath | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [newMode, setNewMode] = useState<NewItemMode | null>(null)
  const [connected, setConnected] = useState(false)
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null)

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind })
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 2600)
  }, [])

  const loadSettings = useCallback(async () => {
    try {
      const payload = await api.getSettings()
      setSettingsData(payload)
      applyThemeToDocument(payload.theme)
    } catch (err) {
      showToast(`加载设置失败: ${(err as Error).message}`, 'err')
    }
  }, [showToast])

  const loadTree = useCallback(async () => {
    try {
      const snap = await api.getTree()
      setSnapshot(snap)
      setSelected((prev) => {
        if (prev) {
          const exists = snap.workspaces.some(
            (w) =>
              w.id === prev.workspaceId &&
              w.groups.some(
                (g) => g.id === prev.groupId && g.questions.some((q) => q.id === prev.questionId)
              )
          )
          if (exists) return prev
        }
        // Auto-select first pending question, else first question
        for (const ws of snap.workspaces) {
          for (const g of ws.groups) {
            const pend = g.questions.find((q) => q.status === 'pending')
            if (pend) return { workspaceId: ws.id, groupId: g.id, questionId: pend.id }
          }
        }
        for (const ws of snap.workspaces) {
          for (const g of ws.groups) {
            if (g.questions[0]) {
              return { workspaceId: ws.id, groupId: g.id, questionId: g.questions[0].id }
            }
          }
        }
        return null
      })
    } catch (err) {
      showToast(`加载归档失败: ${(err as Error).message}`, 'err')
    }
  }, [showToast])

  const loadQuestion = useCallback(async (ref: SelectedQuestionRef | null) => {
    if (!ref) {
      setActiveQuestion(null)
      return
    }
    try {
      const q = await api.getQuestion(ref.workspaceId, ref.groupId, ref.questionId)
      setActiveQuestion(q)
    } catch {
      setActiveQuestion(null)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
    void loadTree()
  }, [loadSettings, loadTree])

  useEffect(() => {
    void loadQuestion(selected)
  }, [selected, loadQuestion])

  // Keyboard shortcut Ctrl+, for settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        setSettingsOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // SSE live updates
  useEffect(() => {
    if (settingsData && !settingsData.settings.autoRefresh) {
      setConnected(false)
      return
    }
    const es = new EventSource('/api/events')
    es.addEventListener('connected', () => setConnected(true))
    es.addEventListener('store:changed', () => {
      void loadTree()
      if (selected) void loadQuestion(selected)
    })
    es.addEventListener('theme:changed', () => void loadSettings())
    es.addEventListener('settings:changed', () => void loadSettings())
    es.onerror = () => setConnected(false)
    return () => {
      es.close()
      setConnected(false)
    }
  }, [settingsData?.settings.autoRefresh, loadTree, loadQuestion, loadSettings, selected])

  const handleReveal = async (targetPath: string) => {
    try {
      await api.revealPath(targetPath)
      showToast('已在资源管理器打开')
    } catch (err) {
      showToast(`打开失败: ${(err as Error).message}`, 'err')
    }
  }

  const handleCopy = (text: string, label: string) => {
    void navigator.clipboard.writeText(text).then(
      () => showToast(`已复制 ${label}`),
      () => showToast('复制失败', 'err')
    )
  }

  const currentWs = snapshot.workspaces.find((w) => w.id === selected?.workspaceId)
  const currentGrp = currentWs?.groups.find((g) => g.id === selected?.groupId)

  return (
    <div className="app-shell">
      <TopBar
        stats={snapshot.stats}
        connected={connected}
        onRefresh={() => {
          void loadTree()
          if (selected) void loadQuestion(selected)
          showToast('已刷新')
        }}
        onNewWorkspace={() => setNewMode({ type: 'workspace' })}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="app-body">
        <SidebarTree
          workspaces={snapshot.workspaces}
          selected={selected}
          compact={settingsData?.settings.compactSidebar}
          showAnsweredBadge={settingsData?.settings.showAnsweredBadge ?? true}
          onSelectQuestion={setSelected}
          onCreateWorkspace={() => setNewMode({ type: 'workspace' })}
          onCreateGroup={(workspaceId) => setNewMode({ type: 'group', workspaceId })}
          onCreateQuestion={(workspaceId, groupId) => setNewMode({ type: 'question', workspaceId, groupId })}
          onRenameWorkspace={async (id, title) => {
            await api.renameWorkspace(id, title)
            await loadTree()
            showToast('已更新工作域标题')
          }}
          onRenameGroup={async (wsId, gId, title) => {
            await api.renameGroup(wsId, gId, title)
            await loadTree()
            showToast('已更新话题组标题')
          }}
          onRenameQuestion={async (wsId, gId, qId, title) => {
            const updated = await api.renameQuestion(wsId, gId, qId, title)
            await loadTree()
            if (selected?.questionId === qId) setActiveQuestion(updated)
            showToast('已更新问题标题')
          }}
          onDeleteWorkspace={(id, title) => {
            if (!window.confirm(`确定删除工作域「${title}」及其下所有 JSON 归档吗？`)) return
            void api.deleteWorkspace(id).then(() => {
              void loadTree()
              showToast('已删除工作域')
            })
          }}
          onDeleteGroup={(wsId, gId, title) => {
            if (!window.confirm(`确定删除话题组「${title}」及其下所有问题吗？`)) return
            void api.deleteGroup(wsId, gId).then(() => {
              void loadTree()
              showToast('已删除话题组')
            })
          }}
          onDeleteQuestion={(wsId, gId, qId, title) => {
            if (!window.confirm(`确定删除问题「${title}」吗？`)) return
            void api.deleteQuestion(wsId, gId, qId).then(() => {
              void loadTree()
              showToast('已删除问题')
            })
          }}
          onRevealPath={(p) => void handleReveal(p)}
          onCopyText={handleCopy}
        />

        <QuestionView
          question={activeQuestion}
          workspaceTitle={currentWs?.title}
          groupTitle={currentGrp?.title}
          defaultActorName={settingsData?.settings.defaultActorName}
          onSubmitAnswer={async (roundId: string, answers: ItemAnswer[], overallNote: string) => {
            if (!activeQuestion) return
            const updated = await api.answerRound(
              activeQuestion.workspaceId,
              activeQuestion.groupId,
              activeQuestion.id,
              roundId,
              {
                answers,
                overallNote,
                answeredBy: 'human',
                actorName: settingsData?.settings.defaultActorName || 'User'
              }
            )
            setActiveQuestion(updated)
            await loadTree()
            showToast('回答已提交并写入 JSON 归档')
          }}
          onAddFollowUp={async (title: string, context: string, items: Partial<QuestionItem>[]) => {
            if (!activeQuestion) return
            const updated = await api.addRound(
              activeQuestion.workspaceId,
              activeQuestion.groupId,
              activeQuestion.id,
              { title, context, askedBy: 'human', askerName: 'User', items }
            )
            setActiveQuestion(updated)
            await loadTree()
            showToast('已追加新一轮追问')
          }}
          onRevealPath={(p) => void handleReveal(p)}
          onCopyText={handleCopy}
        />
      </div>

      <SettingsModal
        open={settingsOpen}
        data={settingsData}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={async (patch: Partial<AppSettings>) => {
          await api.saveSettings(patch)
          await loadSettings()
          showToast('设置已保存')
        }}
        onSelectPreset={async (presetId: string) => {
          const theme = await api.saveThemePreset(presetId)
          applyThemeToDocument(theme)
          await loadSettings()
          showToast(`已切换主题：${theme.name}`)
        }}
        onSaveThemeJson={async (theme: ThemeConfig) => {
          const saved = await api.saveThemeJson(theme)
          applyThemeToDocument(saved)
          await loadSettings()
          showToast('theme.json 已保存并生效')
        }}
        onRevealPath={(p) => void handleReveal(p)}
        onCopyText={handleCopy}
      />

      <NewItemModal
        mode={newMode}
        onClose={() => setNewMode(null)}
        onCreateWorkspace={async (title, description, color) => {
          await api.createWorkspace({ title, description, color })
          await loadTree()
          showToast('已创建工作域')
        }}
        onCreateGroup={async (workspaceId, title, description) => {
          await api.createGroup(workspaceId, { title, description })
          await loadTree()
          showToast('已创建话题组')
        }}
        onCreateQuestion={async (workspaceId, groupId, title, context, items) => {
          const created = await api.createQuestion(workspaceId, groupId, {
            title,
            context,
            askedBy: 'human',
            items
          })
          await loadTree()
          setSelected({ workspaceId, groupId, questionId: created.id })
          showToast('已创建问题条目')
        }}
      />

      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  )
}
