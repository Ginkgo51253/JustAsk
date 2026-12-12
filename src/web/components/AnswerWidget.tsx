import React, { useEffect, useRef } from 'react'
import type { AnswerValue, ItemAnswer, QuestionItem } from '@shared/types'
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, CrossIcon } from './Icons'

interface AutoTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string
  onValueChange: (value: string) => void
  minRows?: number
}

/**
 * Compact multi-line textarea that starts at 1 row (clean when empty)
 * and automatically expands vertically as users press Enter / type structured notes.
 */
const AutoTextarea: React.FC<AutoTextareaProps> = ({
  value,
  onValueChange,
  minRows = 1,
  className = '',
  ...rest
}) => {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={minRows}
      className={`auto-textarea${className ? ` ${className}` : ''}`}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      {...rest}
    />
  )
}

interface AnswerWidgetProps {
  item: QuestionItem
  index: number
  answer: ItemAnswer
  readOnly?: boolean
  onChange: (next: ItemAnswer) => void
}

const TYPE_LABEL: Record<QuestionItem['type'], string> = {
  boolean: '布尔 · 勾/叉',
  single: '单选',
  multi: '多选',
  text: '文本输入',
  scale: '评分',
  ranking: '排序'
}

export const AnswerWidget: React.FC<AnswerWidgetProps> = ({
  item,
  index,
  answer,
  readOnly,
  onChange
}) => {
  const setValue = (value: AnswerValue) => {
    if (readOnly) return
    onChange({ ...answer, value })
  }

  const options = item.options ?? []

  // Ranking helpers
  const rankingOrder: string[] = (() => {
    if (Array.isArray(answer.value) && answer.value.length > 0) {
      const valid = answer.value.filter((id) => options.some((o) => o.id === id))
      const missing = options.map((o) => o.id).filter((id) => !valid.includes(id))
      return [...valid, ...missing]
    }
    return options.map((o) => o.id)
  })()

  const moveRank = (pos: number, dir: -1 | 1) => {
    if (readOnly) return
    const target = pos + dir
    if (target < 0 || target >= rankingOrder.length) return
    const next = [...rankingOrder]
    ;[next[pos], next[target]] = [next[target], next[pos]]
    setValue(next)
  }

  return (
    <div className="question-card">
      <div className="question-card-head">
        <span className="q-index">{index + 1}</span>
        <div className="q-head-text">
          <div className="q-prompt-row">
            <h4 className="q-prompt">{item.prompt}</h4>
            <span className={`q-type-tag type-${item.type}`}>{TYPE_LABEL[item.type]}</span>
            {item.required && <span className="q-required">必答</span>}
          </div>
          {item.description && <p className="q-desc">{item.description}</p>}
        </div>
      </div>

      <div className="question-card-body">
        {item.type === 'boolean' && (
          <div className="bool-group">
            <button
              type="button"
              disabled={readOnly}
              className={`bool-btn yes${answer.value === true ? ' active' : ''}`}
              onClick={() => setValue(true)}
            >
              <CheckIcon size={18} />
              <span>{item.trueLabel || '是 / 同意'}</span>
            </button>
            <button
              type="button"
              disabled={readOnly}
              className={`bool-btn no${answer.value === false ? ' active' : ''}`}
              onClick={() => setValue(false)}
            >
              <CrossIcon size={18} />
              <span>{item.falseLabel || '否 / 拒绝'}</span>
            </button>
          </div>
        )}

        {item.type === 'single' && (
          <div className="option-list">
            {options.map((opt) => {
              const active = answer.value === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={readOnly}
                  className={`option-card${active ? ' active' : ''}`}
                  onClick={() => setValue(opt.id)}
                >
                  <span className={`radio-dot${active ? ' active' : ''}`} />
                  <span className="option-content">
                    <span className="option-title-row">
                      <span className="option-label">{opt.label}</span>
                      {opt.recommended && <span className="opt-badge rec">推荐</span>}
                      {opt.tag && <span className="opt-badge">{opt.tag}</span>}
                    </span>
                    {opt.description && <span className="option-desc">{opt.description}</span>}
                  </span>
                </button>
              )
            })}
            {item.allowOther && (
              <div className={`option-other${answer.value === '__other__' ? ' active' : ''}`}>
                <button
                  type="button"
                  disabled={readOnly}
                  className="option-other-toggle"
                  onClick={() => setValue('__other__')}
                >
                  <span className={`radio-dot${answer.value === '__other__' ? ' active' : ''}`} />
                  <span>其他（自定义）</span>
                </button>
                <AutoTextarea
                  disabled={readOnly}
                  placeholder={item.otherPlaceholder || '输入其他选项（支持回车换行）...'}
                  value={answer.otherText ?? ''}
                  onFocus={() => {
                    if (!readOnly && answer.value !== '__other__') setValue('__other__')
                  }}
                  onValueChange={(nextVal) => onChange({ ...answer, value: '__other__', otherText: nextVal })}
                />
              </div>
            )}
          </div>
        )}

        {item.type === 'multi' && (
          <div className="option-list">
            {options.map((opt) => {
              const selectedIds = Array.isArray(answer.value) ? answer.value : []
              const active = selectedIds.includes(opt.id)
              const toggle = () => {
                if (readOnly) return
                const next = active
                  ? selectedIds.filter((id) => id !== opt.id)
                  : [...selectedIds, opt.id]
                setValue(next)
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={readOnly}
                  className={`option-card${active ? ' active' : ''}`}
                  onClick={toggle}
                >
                  <span className={`checkbox-box${active ? ' active' : ''}`}>
                    {active && <CheckIcon size={12} />}
                  </span>
                  <span className="option-content">
                    <span className="option-title-row">
                      <span className="option-label">{opt.label}</span>
                      {opt.recommended && <span className="opt-badge rec">推荐</span>}
                      {opt.tag && <span className="opt-badge">{opt.tag}</span>}
                    </span>
                    {opt.description && <span className="option-desc">{opt.description}</span>}
                  </span>
                </button>
              )
            })}
            {item.allowOther && (
              <div className="option-other">
                <AutoTextarea
                  disabled={readOnly}
                  placeholder={item.otherPlaceholder || '补充其他选项（支持回车换行）...'}
                  value={answer.otherText ?? ''}
                  onValueChange={(nextVal) => onChange({ ...answer, otherText: nextVal })}
                />
              </div>
            )}
          </div>
        )}

        {item.type === 'text' && (
          <div className="text-input-wrap">
            {item.multiline !== false ? (
              <textarea
                rows={4}
                disabled={readOnly}
                placeholder={item.placeholder || '请输入你的回答...'}
                value={typeof answer.value === 'string' ? answer.value : ''}
                onChange={(e) => setValue(e.target.value)}
              />
            ) : (
              <input
                type="text"
                disabled={readOnly}
                placeholder={item.placeholder || '请输入你的回答...'}
                value={typeof answer.value === 'string' ? answer.value : ''}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </div>
        )}

        {item.type === 'scale' && (() => {
          const min = item.min ?? 1
          const max = item.max ?? 5
          const step = item.step ?? 1
          const values: number[] = []
          for (let v = min; v <= max; v += step) values.push(v)
          return (
            <div className="scale-wrap">
              {item.minLabel && <span className="scale-label">{item.minLabel}</span>}
              <div className="scale-buttons">
                {values.map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={readOnly}
                    className={`scale-btn${answer.value === v ? ' active' : ''}`}
                    onClick={() => setValue(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {item.maxLabel && <span className="scale-label">{item.maxLabel}</span>}
            </div>
          )
        })()}

        {item.type === 'ranking' && (
          <div className="ranking-list">
            {rankingOrder.map((optId, pos) => {
              const opt = options.find((o) => o.id === optId)
              if (!opt) return null
              return (
                <div key={optId} className="ranking-row">
                  <span className="rank-num">{pos + 1}</span>
                  <span className="rank-label">{opt.label}</span>
                  {!readOnly && (
                    <span className="rank-actions">
                      <button
                        type="button"
                        disabled={pos === 0}
                        onClick={() => moveRank(pos, -1)}
                        title="上移"
                      >
                        <ArrowUpIcon size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={pos === rankingOrder.length - 1}
                        onClick={() => moveRank(pos, 1)}
                        title="下移"
                      >
                        <ArrowDownIcon size={13} />
                      </button>
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {item.allowComment && (
          <div className="comment-wrap">
            <AutoTextarea
              disabled={readOnly}
              placeholder={item.commentPlaceholder || '补充说明（可选，支持回车换行）...'}
              value={answer.comment ?? ''}
              onValueChange={(nextVal) => onChange({ ...answer, comment: nextVal })}
            />
          </div>
        )}
      </div>
    </div>
  )
}
