// Sample data for working on the screens in a browser (`npm run dev`).
// Never part of the real app.
import type { Api } from './api.ts'
import type { Hotkey, Layout, Report, Settings, Strip, UpdateStatus } from './types.ts'

const ACTIONS: [id: string, label: string, combo: string, caps?: string][] = [
  ['command-bar', 'open the command bar', 'Ctrl+Alt+Shift+K', 'K'],
  ['start-workspace', 'start your pinned workspace', 'Ctrl+Alt+Shift+W', 'L'],
  ['focus-left', 'focus left', 'Ctrl+Alt+Left', 'Left'],
  ['focus-right', 'focus right', 'Ctrl+Alt+Right', 'Right'],
  ['focus-up', 'focus up in stack / previous tab', 'Ctrl+Alt+Up', 'Up'],
  ['focus-down', 'focus down in stack / next tab', 'Ctrl+Alt+Down', 'Down'],
  ['move-left', 'move left', 'Ctrl+Alt+Shift+Left', 'A'],
  ['move-right', 'move right', 'Ctrl+Alt+Shift+Right', 'D'],
  ['width-up', 'cycle width', 'Ctrl+Alt+R', 'R'],
  ['width-down', 'cycle width backwards', 'Ctrl+Alt+Shift+R', 'E'],
  ['toggle-full', 'full width', 'Ctrl+Alt+F', 'F'],
  ['center', 'center', 'Ctrl+Alt+C', 'C'],
  ['stack-left', 'stack into left column', 'Ctrl+Alt+[', '['],
  ['stack-right', 'stack into right column', 'Ctrl+Alt+]', ']'],
  ['pop-out', 'pop out of stack', 'Ctrl+Alt+Shift+]', 'X'],
  ['toggle-tabs', 'tabs on/off for this stack', 'Ctrl+Alt+Shift+T', 'T'],
  ['bento', 'bento: stack windows into a grid', 'Ctrl+Alt+B', 'B'],
  ['pin-left', 'pin to left edge / unpin', 'Ctrl+Alt+P', ','],
  ['pin-right', 'pin to right edge / unpin', 'Ctrl+Alt+Shift+P', '.'],
  ['next-display', 'send to next display', 'Ctrl+Alt+N', 'M'],
  ['jump-1', 'jump to window 1', 'Ctrl+Alt+1', '1'],
  ['toggle-float', 'float / unfloat window', 'Ctrl+Alt+T', 'Enter'],
  ['toggle-zones', 'zones on/off', 'Ctrl+Alt+Z', 'Z'],
  ['next-zone-layout', 'next zone layout', 'Ctrl+Alt+Shift+Z'],
  ['overview', 'overview: see every window', 'Ctrl+Alt+O', 'O'],
  ['undo', 'undo the last layout change', 'Ctrl+Alt+U', 'U'],
  ['focus-mode', 'focus mode: centre this window, dim the rest', 'Ctrl+Alt+Shift+F', '/'],
  ['fill', 'fill the screen with 2, 3, 4 or 1 windows', 'Ctrl+Alt+V', 'V'],
  ...Array.from({ length: 9 }, (_, i): [string, string, string, string] =>
    [`workspace-${i + 1}`, `show workspace ${i + 1}`, `Ctrl+Alt+Shift+${i + 1}`, `F${i + 1}`]),
  ...Array.from({ length: 9 }, (_, i): [string, string, string] =>
    [`send-to-workspace-${i + 1}`, `send window to workspace ${i + 1}`, `Ctrl+Win+Alt+${i + 1}`]),
  ['scratchpad', 'show or hide the scratchpad', 'Ctrl+Alt+S', 'P'],
  ['set-scratchpad', 'make this window the scratchpad / tile it again', 'Ctrl+Alt+Shift+S', 'I'],
  ['wider', 'a little wider', 'Ctrl+Alt+Shift+=', 'PageUp'],
  ['narrower', 'a little narrower', 'Ctrl+Alt+Shift+-', 'PageDown'],
  ['quit', 'quit (puts windows back)', 'Ctrl+Alt+Shift+Q'],
]
/** Pretend Windows owns this one. */
const TAKEN = 'Ctrl+Alt+Down'
const DISPLAY = '\\\\.\\DISPLAY1'

let settings: Settings = {
  innerGap: 8, outerGap: 8, align: 'edge', animMs: 180, animMode: 'async', widePresets: false,
  hotkeys: {}, extraHotkeys: { 'focus-right': 'Ctrl+Win+Alt+L' },
  reservedEdges: { top: 0, right: 0, bottom: 0, left: 0 }, focusFollowsMouse: false, mouseFollowsFocus: false,
  widthPresets: [25, 33, 50, 66, 75], focusBorder: true, borderColor: '#2B8CFF', borderWidth: 3, borderGlow: false,
  outlineOthers: false, outlineColor: '#5C5C60', dimInactive: false, dimAmount: 30, indicator: true,
  rules: [{ app: 'Spotify.exe', action: 'pin-right', value: null, titleContains: '', display: '' }],
  autoMeetings: false, previewReconnect: false, appWorkspaces: {}, displayWorkspaces: {}, disabledDisplays: [],
  layoutHidesOthers: false, restoreSession: true, keepOriginalHeight: false, scrollPan: true, gestures: true,
  indicatorStyle: { minWidth: 8, fullWidth: 26, height: 8, spacing: 6, blockRadius: 4, backgroundRadius: 14, backgroundColor: '#1C1C1E', blockColor: '#5C5C60' },
  capsLayer: true, zoneLayout: 'priority', zoneSnapShift: true, settingsVersion: 3, autostartInitialized: true,
  tourDone: !new URLSearchParams(location.search).has('tour'), theme: 'system', workspaceNames: { 1: 'Build', 2: 'Research', 3: 'Chat' }, useSystemAccent: false,
  hintShown: true, conflictsTold: [],
}
let paused = new URLSearchParams(location.search).has('paused')
let autostart = true
let scratch: Report['scratchpad'] = null

const win = (id: string, title: string, exe: string, active = true, attention = false) => ({ id, title, exe, active, attention })
let strips: Strip[] = [{
  display: DISPLAY, primary: true, mode: 'strip', focused: 1, focusing: false, workspace: 1,
  workspaces: [[1, 6], [2, 3], [3, 1]], history: [[2, 'width change'], [1, 'pair windows']],
  columns: [
    { width: 20, pinned: 'left', tabbed: false, windows: [win('101', 'Inbox - Outlook', 'olk.exe', true, true)] },
    { width: 50, pinned: null, tabbed: false, windows: [win('102', 'strider - Visual Studio Code', 'Code.exe')] },
    { width: 33, pinned: null, tabbed: false, windows: [win('103', 'Terminal', 'WindowsTerminal.exe'), win('104', 'Notes', 'Notepad.exe', false)] },
    { width: 50, pinned: null, tabbed: false, windows: [win('105', 'Pull requests - Google Chrome', 'chrome.exe')] },
    { width: 25, pinned: null, tabbed: false, windows: [win('106', 'Spotify', 'Spotify.exe')] },
  ],
}]
if (new URLSearchParams(location.search).has('two')) {
  strips = [...strips, { ...strips[0]!, display: '\\\\.\\DISPLAY2', primary: false, focused: null, columns: [], history: [], workspaces: [] }]
}
let saved: Layout[] = [
  { name: 'Coding', savedAt: 1796500000, windows: 4, displays: 1, apps: 'Code, chrome, WindowsTerminal' },
  { name: 'Writing', savedAt: 1796400000, windows: 2, displays: 1, apps: 'Notepad, chrome' },
]
let pinned: string | null = 'Coding'
let update: UpdateStatus = {
  prefs: { check: true, download: true, onQuit: true, beta: false }, build: 4, available: null, ready: false, busy: false,
  message: 'Sample data. Updates work in the Windows app.',
}

const wait = <T>(value: T) => new Promise<T>(done => setTimeout(() => done(structuredClone(value)), 60))

function hotkeys(): Hotkey[] {
  return ACTIONS.map(([action, label, combo]) => {
    const requested = settings.hotkeys[action] ?? combo
    return requested === TAKEN
      ? { action, label, combo: 'Ctrl+Win+Alt+Down', requested, ok: false, note: 'taken by Windows or another app; kept Ctrl+Win+Alt+Down' }
      : { action, label, combo: requested, requested, ok: true, note: null }
  })
}
function report(): Report {
  return {
    recoveryApps: [], miniIds: [], scratchpad: scratch, hotkeys: hotkeys(),
    extraHotkeys: Object.entries(settings.extraHotkeys).map(([action, combo]) =>
      ({ action, label: ACTIONS.find(a => a[0] === action)?.[1] ?? action, combo, requested: combo, ok: true, note: null })),
    paused, windows: 6, monitor: '1920×1080 at 125%', displayKey: 'DISPLAY1* 1920x1080 @0,0 125%',
    focusBorder: settings.focusBorder, dimInactive: settings.dimInactive,
    displays: [
      { name: DISPLAY, size: '1920×1080 at 125%', primary: true, enabled: !settings.disabledDisplays.includes(DISPLAY), windows: 6 },
      { name: '\\\\.\\DISPLAY2', size: '2560×1440 at 100%', primary: false, enabled: !settings.disabledDisplays.includes('\\\\.\\DISPLAY2'), windows: 0 },
    ],
  }
}

export const mock: Api = {
  getState: () => wait({
    settings, report: report(), autostart, packaged: false, systemAccent: '#0078D4', conflicts: [],
    keys: ['Left', 'Right', 'Up', 'Down', 'Home', 'End', 'PageUp', 'PageDown', 'Space', '[', ']', '=', '-', ',', '.', '/',
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)],
    defaults: Object.fromEntries(ACTIONS.map(([id, , combo]) => [id, combo])),
    settingsPath: 'C:\\Users\\you\\AppData\\Roaming\\Strider\\settings.json', version: '1.1.1',
    capsKeys: ACTIONS.flatMap(([, label, , key]): [string, string][] => key ? [[key, label]] : []),
    showTour: new URLSearchParams(location.search).has('tour'),
  }),
  applySettings: next => { settings = next; return wait({ settings, report: report() }) },
  exportSettings: () => wait('Strider backup.json'),
  importSettings: () => wait({ settings, report: report(), layouts: 2, skipped: ['Coding'] }),
  setPaused: p => wait(paused = p),
  pauseFor: () => wait(paused = true),
  setAutostart: on => wait(autostart = on),
  rescue: () => wait(0),
  quit: () => Promise.reject('Quit works in the Windows app.'),

  getStrips: () => wait(strips),
  getIcons: () => wait([]),
  listWindows: () => wait([
    ...strips[0]!.columns.flatMap(c => c.windows).map(w => ({ id: w.id, exe: w.exe, title: w.title, tiled: true, reason: '', mini: false })),
    { id: '201', exe: 'Taskmgr.exe', title: 'Task Manager', tiled: false, reason: 'Runs as administrator', mini: false },
  ]),
  windowOp: (id, op, value) => {
    const s = structuredClone(strips[0]!)
    const i = s.columns.findIndex(c => c.windows.some(w => w.id === id))
    const c = s.columns[i]
    if (!c) return wait(false)
    s.focused = i
    c.windows.forEach(w => { w.active = w.id === id })
    const swap = (j: number) => {
      if (!s.columns[j]) return
      s.columns[i] = s.columns[j]
      s.columns[j] = c
      s.focused = j
    }
    if (op === 'width') c.width = value ?? 50
    if (op === 'toggle-full') c.width = c.width >= 99 ? 50 : 100
    if (op === 'wider') c.width += 5
    if (op === 'narrower') c.width -= 5
    if (op === 'pin-left') c.pinned = c.pinned === 'left' ? null : 'left'
    if (op === 'pin-right') c.pinned = c.pinned === 'right' ? null : 'right'
    if (op === 'move-left') swap(i - 1)
    if (op === 'move-right') swap(i + 1)
    if (op === 'bento') s.mode = 'bento'
    if (op === 'undo') s.mode = 'strip'
    if (op === 'focus-mode') s.focusing = !s.focusing
    if (op === 'set-scratchpad') {
      scratch = [id, c.windows.find(w => w.id === id)!.exe, false]
      s.columns.splice(i, 1)
      s.focused = 0
    }
    strips = [s, ...strips.slice(1)]
    return wait(true)
  },
  pairWindows: (left, right, percent) => {
    const s = structuredClone(strips[0]!)
    const all = s.columns.flatMap(c => c.windows)
    const pick = (id: string, width: number) => ({ width, pinned: null, tabbed: false, windows: [all.find(w => w.id === id)!] })
    s.columns = [pick(left, percent), pick(right, 100 - percent),
      ...s.columns.map(c => ({ ...c, windows: c.windows.filter(w => w.id !== left && w.id !== right) })).filter(c => c.windows.length)]
    s.focused = 0
    strips = [s, ...strips.slice(1)]
    return wait(true)
  },
  rewind: () => wait(true),
  showWorkspace: (display, workspace) => {
    strips = strips.map(s => s.display === display ? { ...s, workspace } : s)
    return wait(true)
  },
  showScratchpad: async (show: boolean) => { if (scratch) scratch = [scratch[0], scratch[1], show] },
  recoverSelected: apps => wait(apps.length),

  layoutsList: () => wait(saved),
  layoutSave: name => {
    saved = [{ name, savedAt: Date.now() / 1000, windows: 6, displays: 1, apps: 'Code, chrome, olk, Spotify' }, ...saved.filter(l => l.name !== name)]
    return wait(6)
  },
  layoutApply: () => wait(4),
  layoutDelete: async name => { saved = saved.filter(l => l.name !== name); if (pinned === name) pinned = null },
  saveDisplayProfile: () => mock.layoutSave('display profile 1920x1080').then(() => 'display profile 1920x1080'),
  exportLayout: name => wait(`${name}.json`),
  importLayout: () => mock.layoutSave('Shared layout').then(() => 'Shared layout'),
  pinnedLayout: () => wait(pinned),
  pinLayout: async name => { pinned = name },
  layoutApps: () => wait(['Code.exe', 'chrome.exe']),
  startLayout: () => wait('Arranged 2 windows'),

  updateStatus: () => wait(update),
  updateOptions: prefs => wait(update = { ...update, prefs }),
  checkUpdates: () => wait(update),
  diagnostics: () => wait({
    monitors: [{ name: DISPLAY, x: 0, y: 0, width: 1920, height: 1080, dpi: 120, scalePercent: 125, primary: true }],
    windows: [
      { app: 'Code.exe', class: 'Chrome_WidgetWin_1', verdict: 'tile', reason: '', monitor: DISPLAY, dpi: 120 },
      { app: 'Taskmgr.exe', class: 'TaskManagerWindow', verdict: 'ignore', reason: 'Runs as administrator', monitor: DISPLAY, dpi: 120 },
    ],
  }),
  touchpadStatus: () => wait({ present: true }),
  openTouchpadSettings: async () => {},
  releaseHelp: async () => {},
  openSupport: async () => {},
  finishBar: async () => {},
  onPaused: () => () => {},
  onOpenPage: () => () => {},
  onUpdate: () => () => {},
}
