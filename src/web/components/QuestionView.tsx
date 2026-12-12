import React, { useEffect, useState } from 'react'
import type { ItemAnswer, QuestionItem, QuestionRound } from '@shared/types'
import type { QuestionWithPath } from '../api'
import { AnswerWidget } from './AnswerWidget'
import { CheckIcon, CodeIcon, CopyIcon, EditIcon, ExternalFolderIcon, PlusIcon, CrossIcon } from './Icons'

interface QuestionViewProps {
  question: QuestionWithPath | null
  workspaceTitle?: string
  groupTitle?: string
  defaultActorName?: string
  onSubmitAnswer: (roundId: string, answers: ItemAnswer[], overallNote: string) => Promise<void>
  onAddFollowUp: (title: string, context: string, items: Partial<QuestionItem>[]) => Promise<void>
  onRevealPath: (filePath: string) => void
  onCopyText: (text: string, label: string) => void
}

function buildInitialDraft(round: QuestionRound): Record<string, ItemAnswer> {
  const draft: Record<string, ItemAnswer> = {}
  for (const item of round.items) {
    const existing = round.answer?.answers.find((a) => a.itemId === item.id)
    if (existing) {
      draft[item.id] = { ...existing }
    } else if (item.type === 'ranking') {
      draft[item.id] = { itemId: item.id, value: (item.options ?? []).map((o) => o.id) }
    } else if (item.type === 'multi') {
      draft[item.id] = { itemId: item.id, value: [] }
    } else if (item.defaultValue !== undefined) {
      draft[item.id] = { itemId: item.id, value: item.defaultValue }
    } else {
      draft[item.id] = { itemId: item.id, value: null }
    }
  }
  return draft
}

const RoundCard: React.FC<{
  round: QuestionRound
  isLatest: boolean
  onSubmit: (roundId: string, answers: ItemAnswer[], overallNote: string) => Promise<void>
}> = ({ round, isLatest, onSubmit }) => {
  const [editing, setEditing] = useState(!round.answer)
  const [draft, setDraft] = useState<Record<string, ItemAnswer>>(() => buildInitialDraft(round))
  const [overallNote, setOverallNote] = useState(round.answer?.overallNote ?? '')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setDraft(buildInitialDraft(round))
    setOverallNote(round.answer?.overallNote ?? '')
    setEditing(!round.answer)
  }, [round])

  const handleSave = async () => {
    setSubmitting(true)
    try {
      const answers = round.items.map((item) => draft[item.id] ?? { itemId: item.id, value: null })
      await onSubmit(round.roundId, answers, overallNote)
      setEditing(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={`round-card${round.answer ? ' answered' : ' pending'}${isLatest ? ' latest' : ''}`}>
      <div className="round-head">
        <div className="round-head-left">
          <span className={`round-badge ${round.answer ? 'answered' : 'pending'}`}>
            第 {round.index} 轮
          </span>
          <h3 className="round-title">{round.title || (round.askedBy === 'ai' ? 'AI 提问' : '补充提问')}</h3>
          <span className="round-meta">
            {round.askerName || (round.askedBy === 'ai' ? 'AI' : 'User')} ·{' '}
            {new Date(round.createdAt).toLocaleString()}
          </span>
        </div>
        <div className="round-head-right">
          {round.answer && !editing && (
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
              <EditIcon size={13} /> 修改回答
            </button>
          )}
          {round.answer && (
            <span className="answered-pill">
              <CheckIcon size={13} />
              已由 {round.answer.actorName || round.answer.answeredBy} 作答
            </span>
          )}
        </div>
      </div>

      {round.context && <div className="round-context">{round.context}</div>}

      <div className="round-items">
        {round.items.map((item, idx) => (
          <AnswerWidget
            key={item.id}
            item={item}
            index={idx}
            readOnly={!editing}
            answer={draft[item.id] ?? { itemId: item.id, value: null }}
            onChange={(next) => setDraft((prev) => ({ ...prev, [item.id]: next }))}
          />
        ))}
      </div>

      <div className="round-footer">
        <div className="overall-note">
          <label>本轮总体备注（可选）</label>
          <textarea
            rows={2}
            disabled={!editing}
            placeholder="对本轮所有问题的补充说明、决策依据或给 AI 的下一步指示..."
            value={overallNote}
            onChange={(e) => setOverallNote(e.target.value)}
          />
        </div>

        {editing && (
          <div className="round-actions">
            {round.answer && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setDraft(buildInitialDraft(round))
                  setOverallNote(round.answer?.overallNote ?? '')
                  setEditing(false)
                }}
              >
                取消
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => void handleSave()}
            >
              <CheckIcon size={15} />
              <span>{submitting ? '正在归档...' : round.answer ? '更新并归档 JSON' : '提交回答并归档'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export const QuestionView: React.FC<QuestionViewProps> = ({
  question,
  workspaceTitle,
  groupTitle,
  onSubmitAnswer,
  onAddFollowUp,
  onRevealPath,
  onCopyText
}) => {
  const [showJson, setShowJson] = useState(false)
  const [showFollowUp, setShowFollowUp] = useState(false)
  const [fuTitle, setFuTitle] = useState('')
  const [fuContext, setFuContext] = useState('')
  const [fuPrompt, setFuPrompt] = useState('')
  const [fuType, setFuType] = useState<QuestionItem['type']>('text')
  const [fuOptionsText, setFuOptionsText] = useState('选项 A\n选项 B')

  if (!question) {
    return (
      <main className="main-empty">
        <div className="empty-card">
          <h2>选择一个问题开始审阅与作答</h2>
          <p>
            左侧可以按 <strong>工作域 → 话题组 → 问题条目</strong> 管理 AI 的提问归档。
            AI 可以通过 <strong>MCP</strong> 批量发起提问，另一个 Agent 也可以通过 <strong>CLI</strong> 模拟作答。
          </p>
        </div>
      </main>
    )
  }

  const submitFollowUp = async () => {
    if (!fuPrompt.trim()) return
    const opts =
      fuType === 'single' || fuType === 'multi' || fuType === 'ranking'
        ? fuOptionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((label, i) => ({ id: `opt${i + 1}`, label }))
        : undefined
    await onAddFollowUp(fuTitle.trim() || `第 ${question.rounds.length + 1} 轮追问`, fuContext.trim(), [
      {
        id: 'q1',
        type: fuType,
        prompt: fuPrompt.trim(),
        options: opts
      }
    ])
    setFuTitle('')
    setFuContext('')
    setFuPrompt('')
    setShowFollowUp(false)
  }

  return (
    <main className="main-panel">
      <div className="question-header">
        <div className="question-header-top">
          <div className="breadcrumb">
            <span>{workspaceTitle || question.workspaceId}</span>
            <span className="sep">/</span>
            <span>{groupTitle || question.groupId}</span>
            <span className="sep">/</span>
            <span className="crumb-id">{question.id}</span>
          </div>
          <div className="header-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setShowFollowUp((v) => !v)}>
              <PlusIcon size={14} /> 追加追问
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowJson(true)}>
              <CodeIcon size={14} /> JSON 源
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onRevealPath(question.filePath)}
              title={question.filePath}
            >
              <ExternalFolderIcon size={14} /> 打开所在位置
            </button>
          </div>
        </div>

        <div className="question-title-row">
          <h1>{question.title}</h1>
          <span className={`status-badge ${question.status}`}>
            {question.status === 'pending' ? '待回答' : question.status === 'answered' ? '已归档作答' : '已归档'}
          </span>
        </div>

        {question.summary && <p className="question-summary">{question.summary}</p>}
        {question.tags && question.tags.length > 0 && (
          <div className="tag-row">
            {question.tags.map((t) => (
              <span key={t} className="tag-pill">
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>

      {showFollowUp && (
        <div className="followup-composer">
          <h4>在同一问题下追加新一轮追问</h4>
          <div className="form-grid">
            <input
              type="text"
              placeholder="追问轮次标题（可选）"
              value={fuTitle}
              onChange={(e) => setFuTitle(e.target.value)}
            />
            <select value={fuType} onChange={(e) => setFuType(e.target.value as QuestionItem['type'])}>
              <option value="boolean">布尔（勾/叉）</option>
              <option value="single">单选</option>
              <option value="multi">多选</option>
              <option value="text">文本输入</option>
              <option value="scale">评分</option>
              <option value="ranking">排序</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="追问背景说明（可选）"
            value={fuContext}
            onChange={(e) => setFuContext(e.target.value)}
          />
          <textarea
            rows={2}
            placeholder="追问内容..."
            value={fuPrompt}
            onChange={(e) => setFuPrompt(e.target.value)}
          />
          {(fuType === 'single' || fuType === 'multi' || fuType === 'ranking') && (
            <textarea
              rows={3}
              placeholder="每行一个选项"
              value={fuOptionsText}
              onChange={(e) => setFuOptionsText(e.target.value)}
            />
          )}
          <div className="composer-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setShowFollowUp(false)}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitFollowUp()}>
              添加到问题条目
            </button>
          </div>
        </div>
      )}

      <div className="rounds-list">
        {question.rounds.map((round, idx) => (
          <RoundCard
            key={round.roundId}
            round={round}
            isLatest={idx === question.rounds.length - 1}
            onSubmit={onSubmitAnswer}
          />
        ))}
      </div>

      {showJson && (
        <div className="modal-backdrop" onClick={() => setShowJson(false)}>
          <div className="json-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>JSON 归档源文件</h3>
                <span className="mono-path">{question.filePath}</span>
              </div>
              <div className="header-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onCopyText(JSON.stringify(question, null, 2), 'JSON 内容')}
                >
                  <CopyIcon size={14} /> 复制 JSON
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onRevealPath(question.filePath)}
                >
                  <ExternalFolderIcon size={14} /> 资源管理器
                </button>
                <button type="button" className="btn btn-icon" onClick={() => setShowJson(false)}>
                  <CrossIcon size={16} />
                </button>
              </div>
            </div>
            <pre className="json-pre">{JSON.stringify(question, null, 2)}</pre>
          </div>
        </div>
      )}
    </main>
  )
}
