import React, { useEffect, useState } from 'react'
import type { AppSettings, ThemeConfig } from '@shared/types'
import type { SettingsPayload } from '../api'
import { CopyIcon, CrossIcon, ExternalFolderIcon } from './Icons'

type SettingsTab = 'appearance' | 'general' | 'mcp' | 'cli' | 'about'

interface SettingsModalProps {
  open: boolean
  data: SettingsPayload | null
  onClose: () => void
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>
  onSelectPreset: (presetId: string) => Promise<void>
  onSaveThemeJson: (theme: ThemeConfig) => Promise<void>
  onRevealPath: (targetPath: string) => void
  onCopyText: (text: string, label: string) => void
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  data,
  onClose,
  onSaveSettings,
  onSelectPreset,
  onSaveThemeJson,
  onRevealPath,
  onCopyText
}) => {
  const [tab, setTab] = useState<SettingsTab>('appearance')
  const [themeJson, setThemeJson] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [actorName, setActorName] = useState('User')

  useEffect(() => {
    if (!data) return
    setThemeJson(JSON.stringify(data.theme, null, 2))
    setActorName(data.settings.defaultActorName)
    setJsonError(null)
  }, [data, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || !data) return null

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        justask: {
          command: 'node',
          args: [data.paths.mcpEntry]
        }
      }
    },
    null,
    2
  )

  const cliPath = data.paths.cliEntry

  const TABS: { id: SettingsTab; label: string }[] = [
    { id: 'appearance', label: '外观与主题' },
    { id: 'general', label: '通用与归档' },
    { id: 'mcp', label: 'MCP 接入' },
    { id: 'cli', label: 'CLI 命令' },
    { id: 'about', label: '关于与快捷键' }
  ]

  const applyThemeJson = async () => {
    try {
      const parsed = JSON.parse(themeJson) as ThemeConfig
      if (!parsed.vars || typeof parsed.vars !== 'object') {
        throw new Error('JSON 必须包含 vars 对象（CSS 变量映射）')
      }
      setJsonError(null)
      await onSaveThemeJson(parsed)
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <nav className="settings-tabs">
          <div className="settings-tabs-title">设置</div>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`settings-tab-btn${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="settings-body">
          <button
            type="button"
            className="settings-close-btn"
            onClick={onClose}
            title="关闭设置 (Esc)"
          >
            <CrossIcon size={16} />
          </button>

          {tab === 'appearance' && (
            <div className="settings-page">
              <h2>外观与主题</h2>
              <p className="settings-lead">
                前端配色通过通用 <code>config/theme.json</code> 映射到 CSS 变量，默认使用 Gruvbox Dark。
              </p>

              <section className="settings-section">
                <h3>主题预设</h3>
                <div className="settings-section-body">
                  <div className="preset-grid">
                    {data.presets.map((preset) => {
                      const active = data.theme.id === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`preset-card${active ? ' active' : ''}`}
                          onClick={() => void onSelectPreset(preset.id)}
                        >
                          <div className="preset-swatches">
                            <span style={{ background: preset.vars['--bg'] }} />
                            <span style={{ background: preset.vars['--bg-elev'] }} />
                            <span style={{ background: preset.vars['--accent'] }} />
                            <span style={{ background: preset.vars['--green'] }} />
                            <span style={{ background: preset.vars['--red'] }} />
                          </div>
                          <span className="preset-name">{preset.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>

              <section className="settings-section">
                <h3>自定义 theme.json（实时生效）</h3>
                <div className="settings-section-body">
                  <div className="field-row">
                    <span className="mono-path">{data.paths.themePath}</span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onRevealPath(data.paths.themePath)}
                    >
                      <ExternalFolderIcon size={13} /> 打开文件
                    </button>
                  </div>
                  <textarea
                    className="code-textarea"
                    rows={14}
                    value={themeJson}
                    onChange={(e) => setThemeJson(e.target.value)}
                  />
                  {jsonError && <div className="error-text">{jsonError}</div>}
                  <div className="btn-row">
                    <button type="button" className="btn btn-primary" onClick={() => void applyThemeJson()}>
                      应用并保存 theme.json
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void onSelectPreset('gruvbox-dark')}
                    >
                      恢复默认 Gruvbox Dark
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {tab === 'general' && (
            <div className="settings-page">
              <h2>通用与归档</h2>
              <p className="settings-lead">管理 JustAsk 的数据归档路径、默认作答人与界面行为。</p>

              <section className="settings-section">
                <h3>目录路径</h3>
                <div className="settings-section-body">
                  <div className="settings-control-row">
                    <div>
                      <div className="control-label">JSON 归档根目录</div>
                      <div className="mono-path">{data.paths.dataDir}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onRevealPath(data.paths.dataDir)}
                    >
                      <ExternalFolderIcon size={13} /> 打开目录
                    </button>
                  </div>
                  <div className="settings-control-row">
                    <div>
                      <div className="control-label">配置文件目录</div>
                      <div className="mono-path">{data.paths.configDir}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onRevealPath(data.paths.configDir)}
                    >
                      <ExternalFolderIcon size={13} /> 打开目录
                    </button>
                  </div>
                </div>
              </section>

              <section className="settings-section">
                <h3>交互选项</h3>
                <div className="settings-section-body">
                  <div className="settings-control-row">
                    <div>
                      <div className="control-label">默认作答人名称</div>
                      <div className="control-desc">写入 JSON 归档的 actorName 字段</div>
                    </div>
                    <div className="inline-group">
                      <input
                        type="text"
                        className="text-sm"
                        value={actorName}
                        onChange={(e) => setActorName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void onSaveSettings({ defaultActorName: actorName.trim() || 'User' })}
                      >
                        保存
                      </button>
                    </div>
                  </div>
                  <label className="settings-control-row clickable">
                    <div>
                      <div className="control-label">自动实时同步 (SSE)</div>
                      <div className="control-desc">MCP 或 CLI 写入文件后自动刷新界面</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={data.settings.autoRefresh}
                      onChange={(e) => void onSaveSettings({ autoRefresh: e.target.checked })}
                    />
                  </label>
                  <label className="settings-control-row clickable">
                    <div>
                      <div className="control-label">紧凑侧边栏</div>
                      <div className="control-desc">缩小树状列表行高，展示更多条目</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={data.settings.compactSidebar}
                      onChange={(e) => void onSaveSettings({ compactSidebar: e.target.checked })}
                    />
                  </label>
                </div>
              </section>
            </div>
          )}

          {tab === 'mcp' && (
            <div className="settings-page">
              <h2>MCP 接入</h2>
              <p className="settings-lead">
                将以下配置加入 Cursor、Claude Desktop、Antigravity 或 VS Code 的 MCP 配置后，AI 即可直接向 JustAsk 提问与查阅归档。
              </p>

              <section className="settings-section">
                <h3>MCP 客户端配置 JSON</h3>
                <div className="settings-section-body">
                  <pre className="code-block">{mcpSnippet}</pre>
                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onCopyText(mcpSnippet, 'MCP 配置 JSON')}
                    >
                      <CopyIcon size={14} /> 复制配置
                    </button>
                  </div>
                </div>
              </section>

              <section className="settings-section">
                <h3>已注册 MCP 工具</h3>
                <div className="settings-section-body">
                  <ul className="tool-list">
                    <li><code>list_workspaces</code> — 获取所有工作域、话题组与问题摘要</li>
                    <li><code>create_workspace</code> — 创建新工作域</li>
                    <li><code>create_topic_group</code> — 在工作域下创建话题组</li>
                    <li><code>ask_question</code> — 发起单题或多题批次（支持可选阻塞等待回答）</li>
                    <li><code>ask_follow_up</code> — 在同一问题条目下追加新一轮追问</li>
                    <li><code>list_questions</code> — 按工作域 / 话题组 / 状态 / 关键词查询归档</li>
                    <li><code>get_question</code> — 读取单个问题的完整 JSON 归档与回答</li>
                    <li><code>rename_item</code> — 重命名工作域、话题组或问题标题</li>
                  </ul>
                </div>
              </section>
            </div>
          )}

          {tab === 'cli' && (
            <div className="settings-page">
              <h2>CLI 命令通道</h2>
              <p className="settings-lead">
                供另一个 AI Agent 或脚本模拟人工进行查询、创建、追问与作答。所有结果均输出标准 JSON。
              </p>

              <section className="settings-section">
                <h3>常用命令示例</h3>
                <div className="settings-section-body">
                  {[
                    {
                      label: '查看待答问题',
                      cmd: `node "${cliPath}" list --status pending`
                    },
                    {
                      label: '查看单个问题完整 JSON',
                      cmd: `node "${cliPath}" get demo-all-types`
                    },
                    {
                      label: '模拟作答（布尔/单选/多选/文本）',
                      cmd: `node "${cliPath}" answer demo-theme-followup --round r2 --answers '[{"itemId":"allow_live_json_edit","value":true}]' --note "CLI 自动确认" --actor "HelperAgent"`
                    },
                    {
                      label: '在资源管理器定位问题文件',
                      cmd: `node "${cliPath}" open demo-all-types`
                    }
                  ].map((ex) => (
                    <div key={ex.label} className="cmd-example">
                      <div className="cmd-example-head">
                        <span>{ex.label}</span>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => onCopyText(ex.cmd, ex.label)}
                        >
                          <CopyIcon size={12} /> 复制
                        </button>
                      </div>
                      <pre className="code-block">{ex.cmd}</pre>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'about' && (
            <div className="settings-page">
              <h2>关于与快捷键</h2>
              <p className="settings-lead">
                JustAsk — 面向 AI 辅助开发的持久化提问、审阅与 JSON 决策归档工作台。
              </p>

              <section className="settings-section">
                <h3>快捷键</h3>
                <div className="settings-section-body">
                  <ul className="tool-list">
                    <li><kbd>Ctrl</kbd> + <kbd>,</kbd> — 打开 / 关闭设置面板</li>
                    <li><kbd>Esc</kbd> — 关闭浮窗或取消行内重命名</li>
                    <li><kbd>Enter</kbd> — 确认行内重命名</li>
                    <li><kbd>右键</kbd> — 工作域 / 话题组 / 问题条目快捷菜单</li>
                  </ul>
                </div>
              </section>

              <section className="settings-section">
                <h3>数据架构</h3>
                <div className="settings-section-body">
                  <p className="control-desc">
                    所有数据以纯 JSON 文件保存在 <code>data/workspaces/&lt;workspace&gt;/&lt;group&gt;/&lt;question&gt;.json</code>。
                    Web 界面、MCP 服务与 CLI 工具共享同一个文件归档引擎，零外部数据库依赖。
                  </p>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
