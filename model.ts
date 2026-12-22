export type Language = 'en' | 'ru'
export type Theme = 'dark' | 'light' | 'system'

export interface Preferences {
  language: Language
  theme: Theme
  defaultFolder: string | null
  minSizeMB: number
  includeHidden: boolean
}

export const defaults: Preferences = {
  language: 'en',
  theme: 'dark',
  defaultFolder: null,
  minSizeMB: 100,
  includeHidden: false,
}

export interface Volume {
  root: string
  total: number
  available: number
}

export interface ScanProgress {
  files: number
  folders: number
  bytes: number
  skipped: number
}
export interface ScanItem {
  path: string
  size: number
  modified: number
  kind: 'file' | 'folder'
}
export interface ScanResult extends ScanProgress {
  root: string
  items: ScanItem[]
  truncated: boolean
  finishedAt: number
  largeCount: number
  minSizeMB: number
}

export interface TempPreview {
  root: string
  items: ScanItem[]
  truncated: boolean
  skipped: number
  checkedAt: number
}

export interface Startup {
  preferences: Preferences
  version: string
  platform: 'win32' | 'darwin' | 'linux'
  settingsWarning: boolean
}

export interface CleanerAPI {
  startup(): Promise<Startup>
  volumes(): Promise<Volume[]>
  chooseFolder(): Promise<string | null>
  savePreferences(value: Preferences): Promise<void>
  scan(root: string): Promise<ScanResult | null>
  inspectTemp(): Promise<TempPreview | null>
  cancel(): Promise<void>
  reveal(path: string): Promise<void>
  onProgress(listener: (progress: ScanProgress) => void): () => void
}
