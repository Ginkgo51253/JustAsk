import fs from 'node:fs'
import path from 'node:path'
import type { AppSettings, ThemeConfig } from '../shared/types.js'
import { GRUVBOX_DARK_THEME, getThemePreset } from '../shared/theme.js'
import { getConfigDir } from './paths.js'

const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'gruvbox-dark',
  autoRefresh: true,
  showAnsweredBadge: true,
  compactSidebar: false,
  defaultActorName: 'User',
  serverPort: 4318
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true })
}

export function getSettingsPath(): string {
  return path.join(getConfigDir(), 'settings.json')
}

export function getThemePath(): string {
  return path.join(getConfigDir(), 'theme.json')
}

export function readSettings(): AppSettings {
  const file = getSettingsPath()
  if (!fs.existsSync(file)) {
    writeSettings(DEFAULT_SETTINGS)
    return { ...DEFAULT_SETTINGS }
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<AppSettings>
    return { ...DEFAULT_SETTINGS, ...raw }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function writeSettings(settings: AppSettings): AppSettings {
  const dir = getConfigDir()
  ensureDir(dir)
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...settings }
  fs.writeFileSync(getSettingsPath(), JSON.stringify(merged, null, 2), 'utf-8')
  return merged
}

export function readThemeConfig(): ThemeConfig {
  const file = getThemePath()
  if (!fs.existsSync(file)) {
    const settings = readSettings()
    const preset = getThemePreset(settings.themeId)
    writeThemeConfig(preset)
    return preset
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<ThemeConfig>
    return {
      ...GRUVBOX_DARK_THEME,
      ...raw,
      fonts: {
        ...GRUVBOX_DARK_THEME.fonts,
        ...(raw.fonts ?? {})
      },
      vars: {
        ...GRUVBOX_DARK_THEME.vars,
        ...(raw.vars ?? {})
      }
    }
  } catch {
    return GRUVBOX_DARK_THEME
  }
}

export function writeThemeConfig(theme: ThemeConfig): ThemeConfig {
  const dir = getConfigDir()
  ensureDir(dir)
  fs.writeFileSync(getThemePath(), JSON.stringify(theme, null, 2), 'utf-8')
  return theme
}
