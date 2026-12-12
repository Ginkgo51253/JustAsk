import type { ThemeConfig } from './types.js'

export const GRUVBOX_DARK_THEME: ThemeConfig = {
  id: 'gruvbox-dark',
  name: 'Gruvbox Dark',
  mode: 'dark',
  fonts: {
    ui: "'Inter', 'Segoe UI', 'Microsoft YaHei UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
    baseSize: 14,
    radius: 8
  },
  vars: {
    '--bg': '#282828',
    '--bg-hard': '#1d2021',
    '--bg-soft': '#32302f',
    '--bg-elev': '#3c3836',
    '--bg-hover': '#45403d',
    '--bg-active': '#504945',
    '--border': '#504945',
    '--border-soft': '#3c3836',
    '--fg': '#ebdbb2',
    '--fg-strong': '#fbf1c7',
    '--fg-muted': '#bdae93',
    '--fg-dim': '#928374',
    '--accent': '#fabd2f',
    '--accent-hover': '#f9c74f',
    '--accent-fg': '#1d2021',
    '--accent-soft': 'rgba(250, 189, 47, 0.14)',
    '--green': '#b8bb26',
    '--green-soft': 'rgba(184, 187, 38, 0.16)',
    '--red': '#fb4934',
    '--red-soft': 'rgba(251, 73, 52, 0.16)',
    '--blue': '#83a598',
    '--blue-soft': 'rgba(131, 165, 152, 0.16)',
    '--aqua': '#8ec07c',
    '--orange': '#fe8019',
    '--orange-soft': 'rgba(254, 128, 25, 0.16)',
    '--purple': '#d3869b',
    '--shadow': '0 16px 48px rgba(0, 0, 0, 0.48)',
    '--shadow-sm': '0 6px 18px rgba(0, 0, 0, 0.32)'
  }
}

export const GRUVBOX_LIGHT_THEME: ThemeConfig = {
  id: 'gruvbox-light',
  name: 'Gruvbox Light',
  mode: 'light',
  fonts: {
    ui: "'Inter', 'Segoe UI', 'Microsoft YaHei UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
    baseSize: 14,
    radius: 8
  },
  vars: {
    '--bg': '#fbf1c7',
    '--bg-hard': '#f9f5d7',
    '--bg-soft': '#f2e5bc',
    '--bg-elev': '#ebdbb2',
    '--bg-hover': '#e2d1a3',
    '--bg-active': '#d5c4a1',
    '--border': '#d5c4a1',
    '--border-soft': '#e2d1a3',
    '--fg': '#3c3836',
    '--fg-strong': '#1d2021',
    '--fg-muted': '#504945',
    '--fg-dim': '#7c6f64',
    '--accent': '#d79921',
    '--accent-hover': '#b57614',
    '--accent-fg': '#fbf1c7',
    '--accent-soft': 'rgba(215, 153, 33, 0.16)',
    '--green': '#79740e',
    '--green-soft': 'rgba(121, 116, 14, 0.14)',
    '--red': '#9d0006',
    '--red-soft': 'rgba(157, 0, 6, 0.12)',
    '--blue': '#076678',
    '--blue-soft': 'rgba(7, 102, 120, 0.12)',
    '--aqua': '#427b58',
    '--orange': '#af3a03',
    '--orange-soft': 'rgba(175, 58, 3, 0.12)',
    '--purple': '#8f3f71',
    '--shadow': '0 16px 44px rgba(60, 56, 54, 0.22)',
    '--shadow-sm': '0 6px 18px rgba(60, 56, 54, 0.14)'
  }
}

export const EVERFOREST_DARK_THEME: ThemeConfig = {
  id: 'everforest-dark',
  name: 'Everforest Dark',
  mode: 'dark',
  fonts: {
    ui: "'Inter', 'Segoe UI', 'Microsoft YaHei UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
    baseSize: 14,
    radius: 8
  },
  vars: {
    '--bg': '#2d353b',
    '--bg-hard': '#232a2e',
    '--bg-soft': '#343f44',
    '--bg-elev': '#3d484d',
    '--bg-hover': '#475258',
    '--bg-active': '#4f585e',
    '--border': '#4f585e',
    '--border-soft': '#3d484d',
    '--fg': '#d3c6aa',
    '--fg-strong': '#e6dcc5',
    '--fg-muted': '#b9c0ab',
    '--fg-dim': '#859289',
    '--accent': '#a7c080',
    '--accent-hover': '#b7cf92',
    '--accent-fg': '#232a2e',
    '--accent-soft': 'rgba(167, 192, 128, 0.16)',
    '--green': '#a7c080',
    '--green-soft': 'rgba(167, 192, 128, 0.16)',
    '--red': '#e67e80',
    '--red-soft': 'rgba(230, 126, 128, 0.16)',
    '--blue': '#7fbbb3',
    '--blue-soft': 'rgba(127, 187, 179, 0.16)',
    '--aqua': '#83c092',
    '--orange': '#e69875',
    '--orange-soft': 'rgba(230, 152, 117, 0.16)',
    '--purple': '#d699b6',
    '--shadow': '0 16px 48px rgba(0, 0, 0, 0.45)',
    '--shadow-sm': '0 6px 18px rgba(0, 0, 0, 0.3)'
  }
}

export const THEME_PRESETS: ThemeConfig[] = [
  GRUVBOX_DARK_THEME,
  GRUVBOX_LIGHT_THEME,
  EVERFOREST_DARK_THEME
]

export function getThemePreset(id: string): ThemeConfig {
  return THEME_PRESETS.find((t) => t.id === id) ?? GRUVBOX_DARK_THEME
}
