export type QuestionItemType =
  | 'boolean'
  | 'single'
  | 'multi'
  | 'text'
  | 'scale'
  | 'ranking'

export interface QuestionOption {
  id: string
  label: string
  description?: string
  recommended?: boolean
  tag?: string
}

export interface QuestionItem {
  id: string
  type: QuestionItemType
  prompt: string
  description?: string
  required?: boolean
  options?: QuestionOption[]
  allowOther?: boolean
  otherPlaceholder?: string
  allowComment?: boolean
  commentPlaceholder?: string
  placeholder?: string
  multiline?: boolean
  defaultValue?: AnswerValue
  // boolean labels
  trueLabel?: string
  falseLabel?: string
  // scale settings
  min?: number
  max?: number
  step?: number
  minLabel?: string
  maxLabel?: string
}

export type AnswerValue =
  | boolean
  | string
  | string[]
  | number
  | null

export interface ItemAnswer {
  itemId: string
  value: AnswerValue
  otherText?: string
  comment?: string
}

export interface RoundAnswer {
  answers: ItemAnswer[]
  overallNote?: string
  answeredAt: string
  answeredBy: 'human' | 'cli' | 'agent'
  actorName?: string
}

export interface QuestionRound {
  roundId: string
  index: number
  title?: string
  context?: string
  askedBy: 'ai' | 'human'
  askerName?: string
  createdAt: string
  items: QuestionItem[]
  answer?: RoundAnswer
}

export type QuestionStatus = 'pending' | 'answered' | 'archived'

export interface QuestionEntry {
  schemaVersion: 1
  id: string
  workspaceId: string
  groupId: string
  title: string
  summary?: string
  tags?: string[]
  status: QuestionStatus
  createdAt: string
  updatedAt: string
  rounds: QuestionRound[]
}

export interface TopicGroupMeta {
  schemaVersion: 1
  id: string
  workspaceId: string
  title: string
  description?: string
  order: number
  createdAt: string
  updatedAt: string
}

export interface WorkspaceMeta {
  schemaVersion: 1
  id: string
  title: string
  description?: string
  icon?: string
  color?: string
  order: number
  createdAt: string
  updatedAt: string
}

export interface QuestionSummary {
  id: string
  workspaceId: string
  groupId: string
  title: string
  summary?: string
  tags?: string[]
  status: QuestionStatus
  roundCount: number
  pendingRounds: number
  itemCount: number
  filePath: string
  createdAt: string
  updatedAt: string
}

export interface TopicGroupTreeNode extends TopicGroupMeta {
  dirPath: string
  questions: QuestionSummary[]
}

export interface WorkspaceTreeNode extends WorkspaceMeta {
  dirPath: string
  groups: TopicGroupTreeNode[]
}

export interface StoreSnapshot {
  dataDir: string
  workspaces: WorkspaceTreeNode[]
  stats: {
    workspaces: number
    groups: number
    questions: number
    pending: number
    answered: number
  }
}

export interface ThemeConfig {
  id: string
  name: string
  mode: 'dark' | 'light'
  fonts: {
    ui: string
    mono: string
    baseSize: number
    radius: number
  }
  vars: Record<string, string>
}

export interface AppSettings {
  themeId: string
  customTheme?: Partial<ThemeConfig>
  autoRefresh: boolean
  showAnsweredBadge: boolean
  compactSidebar: boolean
  defaultActorName: string
  serverPort: number
}
