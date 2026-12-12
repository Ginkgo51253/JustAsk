import React from 'react'
import { LogoIcon, PlusIcon, RefreshIcon, SettingsIcon } from './Icons'

interface TopBarProps {
  stats: {
    workspaces: number
    groups: number
    questions: number
    pending: number
    answered: number
  }
  connected: boolean
  onRefresh: () => void
  onNewWorkspace: () => void
  onOpenSettings: () => void
}

export const TopBar: React.FC<TopBarProps> = ({
  stats,
  connected,
  onRefresh,
  onNewWorkspace,
  onOpenSettings
}) => {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <LogoIcon size={22} />
          <span className="brand-name">JustAsk</span>
          <span className="brand-tag">Q&amp;A Archive</span>
        </div>

        <div className="stats-bar">
          <span className="stat-pill">
            <span className={`live-dot${connected ? ' on' : ''}`} />
            {connected ? '实时同步' : '已断开'}
          </span>
          <span className="stat-pill pending">
            待答 <strong>{stats.pending}</strong>
          </span>
          <span className="stat-pill answered">
            已答 <strong>{stats.answered}</strong>
          </span>
          <span className="stat-pill">
            总计 <strong>{stats.questions}</strong>
          </span>
        </div>
      </div>

      <div className="topbar-right">
        <button type="button" className="btn btn-ghost" onClick={onNewWorkspace} title="新建工作域">
          <PlusIcon size={14} />
          <span>工作域</span>
        </button>
        <button type="button" className="btn btn-icon" onClick={onRefresh} title="刷新归档">
          <RefreshIcon size={15} />
        </button>
        <button
          type="button"
          className="btn btn-settings"
          onClick={onOpenSettings}
          title="打开设置面板 (Ctrl+,)"
        >
          <SettingsIcon size={15} />
          <span>设置</span>
        </button>
      </div>
    </header>
  )
}
