import React, { useState } from 'react'
import type { QuestionItem } from '@shared/types'
import { CrossIcon } from './Icons'

export type NewItemMode =
  | { type: 'workspace' }
  | { type: 'group'; workspaceId: string }
  | { type: 'question'; workspaceId: string; groupId: string }

interface NewItemModalProps {
  mode: NewItemMode | null
  onClose: () => void
  onCreateWorkspace: (title: string, description: string, color: string) => Promise<void>
  onCreateGroup: (workspaceId: string, title: string, description: string) => Promise<void>
  onCreateQuestion: (
    workspaceId: string,
    groupId: string,
    title: string,
    context: string,
    items: Partial<QuestionItem>[]
  ) => Promise<void>
}

export const NewItemModal: React.FC<NewItemModalProps> = ({
  mode,
  onClose,
  onCreateWorkspace,
  onCreateGroup,
  onCreateQuestion
}) => {
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [color, setColor] = useState('#fabd2f')
  const [prompt, setPrompt] = useState('')
  const [qType, setQType] = useState<QuestionItem['type']>('single')
  const [optionsText, setOptionsText] = useState('方案 A\n方案 B\n方案 C')
  const [saving, setSaving] = useState(false)

  if (!mode) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      if (mode.type === 'workspace') {
        await onCreateWorkspace(title.trim(), desc.trim(), color)
      } else if (mode.type === 'group') {
        await onCreateGroup(mode.workspaceId, title.trim(), desc.trim())
      } else {
        const opts =
          qType === 'single' || qType === 'multi' || qType === 'ranking'
            ? optionsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
                .map((label, i) => ({ id: `opt${i + 1}`, label }))
            : undefined
        await onCreateQuestion(mode.workspaceId, mode.groupId, title.trim(), desc.trim(), [
          {
            id: 'q1',
            type: qType,
            prompt: prompt.trim() || title.trim(),
            options: opts
          }
        ])
      }
      setTitle('')
      setDesc('')
      setPrompt('')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const heading =
    mode.type === 'workspace'
      ? '新建工作域'
      : mode.type === 'group'
        ? '新建话题组'
        : '新建问题条目'

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="dialog-modal" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <div className="modal-head">
          <h3>{heading}</h3>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <CrossIcon size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <label className="field">
            <span>标题名称</span>
            <input
              type="text"
              autoFocus
              required
              placeholder={heading}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="field">
            <span>{mode.type === 'question' ? '背景说明（可选）' : '简介（可选）'}</span>
            <input
              type="text"
              placeholder="简要说明用途或上下文"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </label>

          {mode.type === 'workspace' && (
            <label className="field">
              <span>标识色</span>
              <div className="color-row">
                {['#fabd2f', '#b8bb26', '#83a598', '#fe8019', '#d3869b', '#fb4934'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`color-swatch${color === c ? ' active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </label>
          )}

          {mode.type === 'question' && (
            <>
              <label className="field">
                <span>问题题型</span>
                <select value={qType} onChange={(e) => setQType(e.target.value as QuestionItem['type'])}>
                  <option value="boolean">布尔型（勾/叉）</option>
                  <option value="single">单选型</option>
                  <option value="multi">多选型</option>
                  <option value="text">用户输入型</option>
                  <option value="scale">评分型</option>
                  <option value="ranking">排序型</option>
                </select>
              </label>

              <label className="field">
                <span>提问内容</span>
                <textarea
                  rows={2}
                  placeholder="留空则使用标题名称"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>

              {(qType === 'single' || qType === 'multi' || qType === 'ranking') && (
                <label className="field">
                  <span>选项（每行一个）</span>
                  <textarea
                    rows={3}
                    value={optionsText}
                    onChange={(e) => setOptionsText(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? '创建中...' : '确认创建'}
          </button>
        </div>
      </form>
    </div>
  )
}
