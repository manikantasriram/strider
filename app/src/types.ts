// The shapes the Rust side sends and accepts (src-tauri/src/main.rs).

export interface Edges { top: number; right: number; bottom: number; left: number }

export interface IndicatorStyle {
  minWidth: number; fullWidth: number; height: number; spacing: number
  blockRadius: number; backgroundRadius: number; backgroundColor: string; blockColor: string
}

export type RuleAction = 'float' | 'tile' | 'width' | 'adaptive' | 'slot' | 'pin-left' | 'pin-right'

export interface Rule {
  app: string
  action: RuleAction
  value: number | null
  titleContains?: string
  display?: string
}

export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  innerGap: number
  outerGap: number
  align: 'edge' | 'center' | 'overflow'
  animMs: number
  animMode: 'async' | 'defer'
  widePresets: boolean
  hotkeys: Record<string, string>
  extraHotkeys: Record<string, string>
  reservedEdges: Edges
  focusFollowsMouse: boolean
  mouseFollowsFocus: boolean
  widthPresets: number[]
  focusBorder: boolean
  borderColor: string
  borderWidth: number
  borderGlow: boolean
  outlineOthers: boolean
  outlineColor: string
  dimInactive: boolean
  dimAmount: number
  indicator: boolean
  rules: Rule[]
  autoMeetings: boolean
  previewReconnect: boolean
  appWorkspaces: Record<string, string>
  displayWorkspaces: Record<string, string>
  disabledDisplays: string[]
  layoutHidesOthers: boolean
  restoreSession: boolean
  indicatorStyle: IndicatorStyle
  keepOriginalHeight: boolean
  scrollPan: boolean
  gestures: boolean
  capsLayer: boolean
  zoneLayout: string
  zoneSnapShift: boolean
  settingsVersion: number
  autostartInitialized: boolean
  tourDone: boolean
  theme: Theme
  workspaceNames: Record<string, string>
  useSystemAccent: boolean
  hintShown: boolean
  conflictsTold: string[]
}

export interface Hotkey {
  action: string
  label: string
  combo: string
  requested: string
  ok: boolean
  note: string | null
}

export interface DisplayInfo { name: string; size: string; primary: boolean; enabled: boolean; windows: number }

export interface Report {
  recoveryApps: string[]
  miniIds: [id: string, exe: string][]
  scratchpad: [id: string, exe: string, shown: boolean] | null
  hotkeys: Hotkey[]
  extraHotkeys: Hotkey[]
  paused: boolean
  windows: number
  monitor: string
  displays: DisplayInfo[]
  displayKey: string
  focusBorder: boolean
  dimInactive: boolean
}

export interface AppState {
  settings: Settings
  report: Report
  keys: string[]
  defaults: Record<string, string>
  autostart: boolean
  settingsPath: string
  version: string
  packaged: boolean
  capsKeys: [key: string, what: string][]
  showTour: boolean
  systemAccent: string | null
  conflicts: string[]
}

export interface Win { id: string; title: string; exe: string; active: boolean; attention: boolean }
export interface Column { width: number; pinned: 'left' | 'right' | null; tabbed: boolean; windows: Win[] }

export interface Strip {
  history: [id: number, label: string][]
  focusing: boolean
  display: string
  primary: boolean
  mode: 'strip' | 'bento' | 'zones'
  focused: number | null
  columns: Column[]
  workspace: number
  workspaces: [workspace: number, windows: number][]
}

export interface Layout { name: string; savedAt: number; windows: number; displays: number; apps: string }
export interface AppWindow { id: string; exe: string; title: string; tiled: boolean; reason: string; mini: boolean }
export interface AppIcon { exe: string; data: string }

export interface UpdatePrefs { check: boolean; download: boolean; onQuit: boolean; beta: boolean }
export interface UpdateStatus {
  prefs: UpdatePrefs; build: number; available: number | null; ready: boolean; busy: boolean; message: string
}

export interface Diagnostics {
  monitors: { name: string; x: number; y: number; width: number; height: number; dpi: number; scalePercent: number; primary: boolean }[]
  windows: { app: string; class: string; verdict: 'tile' | 'float' | 'ignore'; reason: string; monitor: string; dpi: number }[]
}

export interface Restored { settings: Settings; report: Report; layouts: number; skipped: string[] }
