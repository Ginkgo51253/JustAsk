import React, { useMemo, useState } from 'react'
import type { QuestionSummary, TopicGroupTreeNode, WorkspaceTreeNode } from '@shared/types'
import { ContextMenu, type MenuItem } from './ContextMenu'
import {
  ChevronIcon,
  CopyIcon,
  EditIcon,
  ExternalFolderIcon,
  FolderIcon,
  GroupIcon,
  PlusIcon,
  QuestionIcon,
  SearchIcon,
  TrashIcon
} from './Icons'

export interface SelectedQuestionRef {
  workspaceId: string
  groupId: string
  questionId: string
}

interface SidebarTreeProps {
  workspaces: WorkspaceTreeNode[]
  selected: SelectedQuestionRef | null
  compact?: boolean
  showAnsweredBadge?: boolean
  onSelectQuestion: (ref: SelectedQuestionRef) => void
  onCreateWorkspace: () => void
  onCreateGroup: (workspaceId: string) => void
  onCreateQuestion: (workspaceId: string, groupId: string) => void
  onRenameWorkspace: (workspaceId: string, newTitle: string) => Promise<void>
  onRenameGroup: (workspaceId: string, groupId: string, newTitle: string) => Promise<void>
  onRenameQuestion: (workspaceId: string, groupId: string, questionId: string, newTitle: string) => Promise<void>
  onDeleteWorkspace: (workspaceId: string, title: string) => void
  onDeleteGroup: (workspaceId: string, groupId: string, title: string) => void
  onDeleteQuestion: (workspaceId: string, groupId: string, questionId: string, title: string) => void
  onRevealPath: (targetPath: string) => void
  onCopyText: (text: string, label: string) => void
}

type EditingTarget =
  | { type: 'workspace'; id: string; value: string }
  | { type: 'group'; workspaceId: string; id: string; value: string }
  | { type: 'question'; workspaceId: string; groupId: string; id: string; value: string }

export const SidebarTree: React.FC<SidebarTreeProps> = ({
  workspaces,
  selected,
  compact,
  showAnsweredBadge = true,
  onSelectQuestion,
  onCreateWorkspace,
  onCreateGroup,
  onCreateQuestion,
  onRenameWorkspace,
  onRenameGroup,
  onRenameQuestion,
  onDeleteWorkspace,
  onDeleteGroup,
  onDeleteQuestion,
  onRevealPath,
  onCopyText
}) => {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'answered'>('all')
  const [collapsedWs, setCollapsedWs] = useState<Record<string, boolean>>({})
  const [collapsedGrp, setCollapsedGrp] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [editing, setEditing] = useState<EditingTarget | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return workspaces.map((ws) => ({
      ...ws,
      groups: ws.groups.map((grp) => ({
        ...grp,
        questions: grp.questions.filter((item) => {
          if (statusFilter !== 'all' && item.status !== statusFilter) return false
          if (!q) return true
          return `${item.title} ${item.summary ?? ''} ${item.id} ${grp.title} ${ws.title}`
            .toLowerCase()
            .includes(q)
        })
      }))
    }))
  }, [workspaces, search, statusFilter])

  const commitEdit = async () => {
    if (!editing) return
    const val = editing.value.trim()
    const target = editing
    setEditing(null)
    if (!val) return
    if (target.type === 'workspace') {
      await onRenameWorkspace(target.id, val)
    } else if (target.type === 'group') {
      await onRenameGroup(target.workspaceId, target.id, val)
    } else {
      await onRenameQuestion(target.workspaceId, target.groupId, target.id, val)
    }
  }

  const openWsMenu = (e: React.MouseEvent, ws: WorkspaceTreeNode) => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        {
          label: '新建话题组',
          icon: <PlusIcon size={14} />,
          onClick: () => onCreateGroup(ws.id)
        },
        {
          label: '编辑标题名称',
          icon: <EditIcon size={14} />,
          onClick: () => setEditing({ type: 'workspace', id: ws.id, value: ws.title })
        },
        {
          label: '在资源管理器打开',
          icon: <ExternalFolderIcon size={14} />,
          onClick: () => onRevealPath(ws.dirPath)
        },
        {
          label: '删除工作域',
          icon: <TrashIcon size={14} />,
          danger: true,
          divider: true,
          onClick: () => onDeleteWorkspace(ws.id, ws.title)
        }
      ]
    })
  }

  const openGroupMenu = (e: React.MouseEvent, wsId: string, grp: TopicGroupTreeNode) => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        {
          label: '新建问题条目',
          icon: <PlusIcon size={14} />,
          onClick: () => onCreateQuestion(wsId, grp.id)
        },
        {
          label: '编辑标题名称',
          icon: <EditIcon size={14} />,
          onClick: () => setEditing({ type: 'group', workspaceId: wsId, id: grp.id, value: grp.title })
        },
        {
          label: '在资源管理器打开',
          icon: <ExternalFolderIcon size={14} />,
          onClick: () => onRevealPath(grp.dirPath)
        },
        {
          label: '删除话题组',
          icon: <TrashIcon size={14} />,
          danger: true,
          divider: true,
          onClick: () => onDeleteGroup(wsId, grp.id, grp.title)
        }
      ]
    })
  }

  const openQuestionMenu = (e: React.MouseEvent, q: QuestionSummary) => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        {
          label: '编辑标题名称',
          icon: <EditIcon size={14} />,
          onClick: () =>
            setEditing({
              type: 'question',
              workspaceId: q.workspaceId,
              groupId: q.groupId,
              id: q.id,
              value: q.title
            })
        },
        {
          label: '在资源管理器打开',
          icon: <ExternalFolderIcon size={14} />,
          onClick: () => onRevealPath(q.filePath)
        },
        {
          label: '复制 JSON 文件路径',
          icon: <CopyIcon size={14} />,
          divider: true,
          onClick: () => onCopyText(q.filePath, 'JSON 路径')
        },
        {
          label: '复制问题 ID',
          icon: <CopyIcon size={14} />,
          onClick: () => onCopyText(q.id, '问题 ID')
        },
        {
          label: '删除问题条目',
          icon: <TrashIcon size={14} />,
          danger: true,
          divider: true,
          onClick: () => onDeleteQuestion(q.workspaceId, q.groupId, q.id, q.title)
        }
      ]
    })
  }

  const renderInlineInput = (value: string) => (
    <input
      className="tree-rename-input"
      autoFocus
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setEditing((prev) => (prev ? { ...prev, value: e.target.value } : null))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void commitEdit()
        else if (e.key === 'Escape') setEditing(null)
      }}
      onBlur={() => void commitEdit()}
    />
  )

  return (
    <aside className={`sidebar${compact ? ' compact' : ''}`}>
      <div className="sidebar-header">
        <div className="search-box">
          <SearchIcon size={14} className="search-icon" />
          <input
            type="text"
            placeholder="搜索工作域 / 话题 / 问题..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-tabs">
          {(['all', 'pending', 'answered'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`filter-tab${statusFilter === st ? ' active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? '全部' : st === 'pending' ? '待答' : '已答'}
            </button>
          ))}
        </div>
      </div>

      <div className="tree-scroll">
        {filtered.length === 0 ? (
          <div className="tree-empty">
            <p>暂无工作域</p>
            <button type="button" className="btn btn-primary" onClick={onCreateWorkspace}>
              <PlusIcon size={14} /> 创建首个工作域
            </button>
          </div>
        ) : (
          filtered.map((ws) => {
            const wsOpen = !collapsedWs[ws.id]
            const isEditingWs = editing?.type === 'workspace' && editing.id === ws.id
            const wsPending = ws.groups.reduce(
              (acc, g) => acc + g.questions.filter((q) => q.status === 'pending').length,
              0
            )
            return (
              <div key={ws.id} className="tree-ws">
                <div
                  className="tree-row tree-row-ws"
                  onClick={() => setCollapsedWs((p) => ({ ...p, [ws.id]: !p[ws.id] }))}
                  onContextMenu={(e) => openWsMenu(e, ws)}
                >
                  <ChevronIcon open={wsOpen} />
                  <span className="ws-dot" style={{ color: ws.color || 'var(--accent)' }}>
                    <FolderIcon size={15} />
                  </span>
                  {isEditingWs ? (
                    renderInlineInput(editing.value)
                  ) : (
                    <span className="tree-label">{ws.title}</span>
                  )}
                  {wsPending > 0 && <span className="badge badge-pending">{wsPending}</span>}
                  <button
                    type="button"
                    className="tree-quick-btn"
                    title="新建话题组"
                    onClick={(e) => {
                      e.stopPropagation()
                      onCreateGroup(ws.id)
                    }}
                  >
                    <PlusIcon size={12} />
                  </button>
                </div>

                {wsOpen && (
                  <div className="tree-children">
                    {ws.groups.length === 0 && (
                      <div className="tree-hint" onClick={() => onCreateGroup(ws.id)}>
                        + 点击新建话题组
                      </div>
                    )}
                    {ws.groups.map((grp) => {
                      const gKey = `${ws.id}/${grp.id}`
                      const gOpen = !collapsedGrp[gKey]
                      const isEditingGrp =
                        editing?.type === 'group' && editing.workspaceId === ws.id && editing.id === grp.id
                      return (
                        <div key={gKey} className="tree-grp">
                          <div
                            className="tree-row tree-row-grp"
                            onClick={() => setCollapsedGrp((p) => ({ ...p, [gKey]: !p[gKey] }))}
                            onContextMenu={(e) => openGroupMenu(e, ws.id, grp)}
                          >
                            <ChevronIcon open={gOpen} />
                            <GroupIcon size={13} className="tree-grp-icon" />
                            {isEditingGrp ? (
                              renderInlineInput(editing.value)
                            ) : (
                              <span className="tree-label">{grp.title}</span>
                            )}
                            <span className="tree-count">{grp.questions.length}</span>
                            <button
                              type="button"
                              className="tree-quick-btn"
                              title="新建问题条目"
                              onClick={(e) => {
                                e.stopPropagation()
                                onCreateQuestion(ws.id, grp.id)
                              }}
                            >
                              <PlusIcon size={12} />
                            </button>
                          </div>

                          {gOpen && (
                            <div className="tree-children">
                              {grp.questions.length === 0 && (
                                <div className="tree-hint" onClick={() => onCreateQuestion(ws.id, grp.id)}>
                                  + 新建问题条目
                                </div>
                              )}
                              {grp.questions.map((q) => {
                                const isSel =
                                  selected?.workspaceId === q.workspaceId &&
                                  selected?.groupId === q.groupId &&
                                  selected?.questionId === q.id
                                const isEditingQ =
                                  editing?.type === 'question' &&
                                  editing.workspaceId === q.workspaceId &&
                                  editing.groupId === q.groupId &&
                                  editing.id === q.id
                                return (
                                  <div
                                    key={q.id}
                                    className={`tree-row tree-row-q${isSel ? ' selected' : ''}`}
                                    onClick={() =>
                                      onSelectQuestion({
                                        workspaceId: q.workspaceId,
                                        groupId: q.groupId,
                                        questionId: q.id
                                      })
                                    }
                                    onContextMenu={(e) => openQuestionMenu(e, q)}
                                  >
                                    <span className={`status-dot ${q.status}`} />
                                    <QuestionIcon size={13} className="tree-q-icon" />
                                    {isEditingQ ? (
                                      renderInlineInput(editing.value)
                                    ) : (
                                      <span className="tree-label" title={q.title}>
                                        {q.title}
                                      </span>
                                    )}
                                    {q.roundCount > 1 && (
                                      <span className="badge badge-round">R{q.roundCount}</span>
                                    )}
                                    {showAnsweredBadge && q.status === 'answered' && (
                                      <span className="badge badge-answered">✓</span>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />
      )}
    </aside>
  )
}
