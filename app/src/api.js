// Talks to the Rust side (src-tauri/src/main.rs) with Tauri's invoke().
//
// Outside Tauri (plain browser, `npm run dev`) there is no Rust side, so a
// small mock answers instead. That lets you work on the UI in any browser.

import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export const floating = isTauri && getCurrentWindow().label === 'commands'
const real = {
  updateStatus: () => invoke('update_status'),
  onUpdate: cb => on('update-status',cb),
  updateOptions: prefs => invoke('update_options',{prefs}),
  checkUpdates: install => invoke('check_updates',{install}),
  pauseFor: minutes => invoke('pause_for', { minutes }),
  quit: () => invoke('quit_strider'),
  license: (action, key) => invoke('license_action', { action, key: key || null }),
  onLicense: cb => on('license-changed', cb),
  pinnedWorkspace: () => invoke('pinned_workspace'),
  pinWorkspace: name => invoke('pin_workspace', { name }),
  workspaceApps: name => invoke('workspace_apps', { name }),
  startWorkspace: (name,extras=[]) => invoke('start_workspace', { name, extras }),
  exportLayout: name => invoke('export_layout',{name}),
  importLayout: (name,text) => invoke('import_layout',{name,text}),
  rewind: (display, id) => invoke('rewind', { display, id }),
  finishBar: page => invoke('finish_bar', { page: page ?? null }),
  getState: () => invoke('get_state'),
  applySettings: (settings) => invoke('apply_settings', { settings }),
  setPaused: (paused) => invoke('set_paused', { paused }),
  rescue: () => invoke('rescue'),
  setAutostart: (enabled) => invoke('set_autostart', { enabled }),
  recoverSelected: apps => invoke('recover_selected', { apps }),
  listWindows: () => invoke('list_windows'),
  listMinis: () => invoke('list_minis'),
  getStrips: () => invoke('get_strips'),
  layoutsList: () => invoke('layouts_list'),
  layoutSave: (name) => invoke('layout_save', { name }),
  layoutApply: (name) => invoke('layout_apply', { name }),
  layoutDelete: (name) => invoke('layout_delete', { name }),
  saveDisplayProfile: () => invoke('save_display_profile'),
  getIcons: (ids) => invoke('get_icons', { ids }),
  touchpadStatus: () => invoke('touchpad_status'),
  openTouchpadSettings: () => invoke('open_touchpad_settings'),
  pairWindows: (left, right, percent) => invoke('pair_windows', { left, right, percent }),
  windowOp: (id, op, value) => invoke('window_op', { id, op, value: value ?? null }),
  releaseHelp: page => invoke('open_release_help', { page }),
  openSupport: (topic) => invoke('open_support', { topic }),
  onPausedChanged: (cb) => on('paused-changed', cb),
  onOpenPage: (cb) => on('open-page', cb),
}

function on(event, cb) {
  const unlisten = listen(event, (e) => cb(e.payload))
  return () => { unlisten.then((f) => f()) }
}

// ---- mock (browser only) ---------------------------------------------
const ACTIONS = [
  ['command-bar', 'open the command bar', 'Ctrl+Alt+Shift+K'],
  ['start-workspace', 'start your pinned workspace', 'Ctrl+Alt+Shift+W'],
  ['focus-mode', 'focus mode', 'Ctrl+Alt+Shift+F'],
  ['focus-left', 'focus left', 'Ctrl+Alt+Left'],
  ['focus-right', 'focus right', 'Ctrl+Alt+Right'],
  ['focus-up', 'focus up in stack / previous tab', 'Ctrl+Alt+Up'],
  ['focus-down', 'focus down in stack / next tab', 'Ctrl+Alt+Down'],
  ['move-left', 'move left', 'Ctrl+Alt+Shift+Left'],
  ['move-right', 'move right', 'Ctrl+Alt+Shift+Right'],
  ['move-up', 'move up in stack', 'Ctrl+Alt+Shift+Up'],
  ['move-down', 'move down in stack', 'Ctrl+Alt+Shift+Down'],
  ['width-up', 'cycle width', 'Ctrl+Alt+R'],
  ['width-down', 'cycle width backwards', 'Ctrl+Alt+Shift+R'],
  ['toggle-full', 'full width', 'Ctrl+Alt+F'],
  ['center', 'center', 'Ctrl+Alt+C'],
  ['stack-left', 'stack into left column', 'Ctrl+Alt+['],
  ['stack-right', 'stack into right column', 'Ctrl+Alt+]'],
  ['pop-out', 'pop out of stack', 'Ctrl+Alt+Shift+]'],
  ['toggle-tabs', 'tabs on/off for this stack', 'Ctrl+Alt+Shift+T'],
  ['taller', 'taller in stack', 'Ctrl+Alt+='],
  ['shorter', 'shorter in stack', 'Ctrl+Alt+-'],
  ['bento', 'bento: stack windows into a grid', 'Ctrl+Alt+B'],
  ['pop-out-all', 'pop out all: every window side by side', 'Ctrl+Alt+Shift+B'],
  ['pin-left', 'pin to left edge / unpin', 'Ctrl+Alt+P'],
  ['pin-right', 'pin to right edge / unpin', 'Ctrl+Alt+Shift+P'],
  ['next-display', 'send to next display', 'Ctrl+Alt+N'],
  ['toggle-border', 'focus border on/off', 'Ctrl+Alt+Shift+O'],
  ['toggle-dim', 'dim inactive on/off', 'Ctrl+Alt+Shift+D'],
  ['toggle-zones', 'zones on/off', 'Ctrl+Alt+Z'],
  ['next-zone-layout', 'next zone layout', 'Ctrl+Alt+Shift+Z'],
  ['quit', 'quit (puts windows back)', 'Ctrl+Alt+Shift+Q'],
]
// Sample conflict for the preview: pretend Windows owns this one.
const TAKEN = new Set(['Ctrl+Alt+Down', 'Win+Alt+Left'])
const KEYS = ['Left', 'Right', 'Up', 'Down', 'Home', 'End', 'PageUp', 'PageDown', '[', ']', '=', '-',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)]

let mockSettings = {
  innerGap: 8, outerGap: 8, align: 'edge', animMs: 180, animMode: 'async', widePresets: false, hotkeys: {},
  widthPresets: [25, 33, 50, 66, 75], focusBorder: true, borderColor: '#F59E0B', borderWidth: 3,
  autoMeetings: false, previewReconnect: false, dimInactive: false, dimAmount: 30, indicator: true, rules: [], appWorkspaces: {}, displayWorkspaces: {}, disabledDisplays: [], restoreSession: true,
  keepOriginalHeight: false, scrollPan: true, zoneLayout: 'priority', zoneSnapShift: true,
  indicatorStyle: { minWidth: 8, fullWidth: 26, height: 8, spacing: 6, blockRadius: 4, backgroundRadius: 14, backgroundColor: '#1C1C1E', blockColor: '#5C5C60' },
}
let mockPaused = false
let mockAutostart = false
const withWin = (d) => d.replace('Ctrl+Alt', 'Ctrl+Win+Alt')
let mockActive = Object.fromEntries(ACTIONS.map(([id, , d]) => [id, TAKEN.has(d) ? withWin(d) : d]))

function mockReport(requested = {}) {
  return {
    paused: mockPaused,
    windows: 5,
    displayKey: 'DISPLAY1* 1920x1080 @0,0 125% + DISPLAY2 2560x1440 @1920,0 100%',
    monitor: '1920×1080 at 125%',
    focusBorder: mockSettings.focusBorder,
    dimInactive: mockSettings.dimInactive,
    displays: [
      { name: '\\\\.\\DISPLAY1', size: '1920×1080 at 125%', primary: true, enabled: !mockSettings.disabledDisplays.includes('\\\\.\\DISPLAY1'), windows: 5 },
      { name: '\\\\.\\DISPLAY2', size: '2560×1440 at 100%', primary: false, enabled: !mockSettings.disabledDisplays.includes('\\\\.\\DISPLAY2'), windows: 2 },
    ],
    hotkeys: ACTIONS.map(([id, label, d]) => {
      const want = requested[id] ?? mockActive[id]
      const taken = TAKEN.has(want) || (want !== mockActive[id] && Object.values(mockActive).includes(want))
      if (taken) {
        return { action: id, label, combo: mockActive[id], requested: want, ok: false, note: `taken by Windows or another app; kept ${mockActive[id]}` }
      }
      mockActive[id] = want
      const winAdded = want === withWin(d) && TAKEN.has(d)
      return { action: id, label, combo: want, requested: want, ok: true, note: winAdded ? 'default was taken, so Win was added' : null }
    }),
  }
}

const delay = (v) => new Promise((r) => setTimeout(() => r(v), 60))
let pinned
let options = {check:true,download:true,onQuit:true,beta:false}
const preview = () => ({prefs:options,build:1,message:'Preview · Checks are available in the Windows app.'})
const mock = {
  updateStatus: async () => preview(),
  onUpdate: () => () => {},
  updateOptions: async prefs => { options={...prefs,onQuit:prefs.check && prefs.download && prefs.onQuit}; return preview() },
  checkUpdates: async () => preview(),
  pauseFor: () => delay(true),
  quit: () => Promise.reject('Quit is available in the desktop app.'),
  license: () => Promise.reject('Activate in the Windows app.'),
  onLicense: () => () => {},
  pinnedWorkspace: () => delay(pinned),
  pinWorkspace: name => { pinned = name; return delay() },
  workspaceApps: () => delay(['Code.exe','chrome.exe']),
  exportLayout: () => delay(JSON.stringify({v:1,columns:[{screen:0,apps:['Code.exe'],width:0.5,tabs:false,active:0,weights:[1]}]})),
  importLayout: (name,text) => {
    if (!JSON.parse(text).columns?.length || mockLayouts.some(l=>l.name===name)) throw Error('Choose an unused workspace name and valid layout.')
    return mock.layoutSave(name)
  },
  startWorkspace: () => delay('Arranged 2 windows'),
  rewind: () => mock.windowOp(null, 'undo'),
  getState: () => delay({
    license: { state: "trial", daysLeft: 7 },
    settings: mockSettings,
    report: mockReport(),
    keys: KEYS,
    defaults: Object.fromEntries(ACTIONS.map(([id, , d]) => [id, d])),
    autostart: mockAutostart,
    settingsPath: 'C:\\Users\\you\\AppData\\Roaming\\Strider\\settings.json',
    version: '1.0.0 (browser preview)',
    showTour: new URLSearchParams(location.search).has('tour'),
    capsKeys: [['Left', 'focus left'], ['Right', 'focus right'], ['A', 'move left'], ['D', 'move right'], ['R', 'cycle width'], ['F', 'full width'], ['B', 'bento grid / pop out all'], ['U', 'undo the last layout change'], ['O', 'overview: see every window'], ['Space', 'jump search: find any window'], ['1', 'jump']],
  }),
  applySettings: (s) => {
    if (Object.keys(s.hotkeys).length === 0) {
      mockActive = Object.fromEntries(ACTIONS.map(([id, , d]) => [id, TAKEN.has(d) ? withWin(d) : d]))
    }
    const report = mockReport(s.hotkeys)
    mockSettings = { ...s, hotkeys: Object.fromEntries(report.hotkeys.map((h) => [h.action, h.combo])) }
    return delay({ settings: mockSettings, report })
  },
  setPaused: (p) => { mockPaused = p; return delay(p) },
  rescue: () => delay(0),
  setAutostart: (on) => { mockAutostart = on; return delay(on) },
  recoverSelected: apps => delay(apps.length),
  listWindows: () => delay([
    { exe: 'Code.exe', title: 'strider — Visual Studio Code', tiled: true },
    { exe: 'chrome.exe', title: 'New Tab - Google Chrome', tiled: true },
    { exe: 'Spotify.exe', title: 'Spotify', tiled: true },
  ]),
  onPausedChanged: () => () => {},
  listMinis: () => delay([]),
  getStrips: () => delay(mockStrips),
  layoutsList: () => delay([...mockLayouts]),
  layoutSave: (name) => {
    if (!name.trim()) return Promise.reject('Give the layout a name.')
    mockLayouts = [{ name: name.trim(), savedAt: Date.now() / 1000, windows: 6, displays: 1, apps: 'Code, chrome, olk, Spotify' }, ...mockLayouts.filter((l) => l.name !== name.trim())]
    return delay(6)
  },
  layoutApply: () => delay(6),
  layoutDelete: (name) => { if (pinned === name) pinned = null; mockLayouts = mockLayouts.filter((l) => l.name !== name); return delay(null) },
  saveDisplayProfile: () => { const name = 'display profile 1920x1080'; mockLayouts = [{ name, savedAt: Date.now() / 1000, windows: 6, displays: 1, apps: 'Code, chrome' }, ...mockLayouts.filter((l) => l.name !== name)]; return delay(name) },
  // The browser preview has no real icons: the letter tiles show instead.
  getIcons: () => delay([]),
  touchpadStatus: () => delay({ present: true }),
  openTouchpadSettings: () => delay(null),
  pairWindows: (left, right, percent) => {
    const s = mockStrips[0]
    const available = s.columns.filter(c => !c.pinned).flatMap(c => c.windows)
    const a = available.find(w => w.id === left)
    const b = available.find(w => w.id === right)
    if (!a || !b || a === b || !Number.isInteger(percent) || percent < 25 || percent > 75 || s.mode !== 'strip') return delay(false)
    beforePair = structuredClone(mockStrips)
    s.history = [[1, 'pair windows']]
    const rest = s.columns.map(c => ({...c, windows: c.windows.filter(w => w !== a && w !== b)})).filter(c => c.windows.length)
    const col = (w, width) => ({ width, pinned: null, tabbed: false, windows: [{ ...w, active: true }] })
    mockStrips = [{ ...s, focused: 0, columns: [col(a, percent), col(b, 100 - percent), ...rest] }]
    return delay(true)
  },
  windowOp: (id, op, value) => {
    if (op === 'undo' && beforePair) {
      mockStrips = beforePair
      beforePair = null
      return delay(true)
    }
    if (op !== 'focus') beforePair = null
    const cols = mockStrips[0].columns
    const ci = cols.findIndex((c) => c.windows.some((w) => w.id === id))
    if (ci < 0) return delay(false)
    const c = cols[ci]
    if (op === 'bento' || op === 'undo') mockStrips[0].mode = op === 'bento' ? 'bento' : 'strip'
    if (op === 'focus-mode') mockStrips[0].focusing = !mockStrips[0].focusing
    if (op === 'width') c.width = value
    if (op === 'toggle-full') c.width = c.width >= 99 ? 50 : 100
    if (op === 'pin-left' || op === 'pin-right') { const side = op.slice(4); c.pinned = c.pinned === side ? null : side }
    if (op === 'move-left' && ci > 0) [cols[ci - 1], cols[ci]] = [cols[ci], cols[ci - 1]]
    if (op === 'move-right' && ci < cols.length - 1) [cols[ci + 1], cols[ci]] = [cols[ci], cols[ci + 1]]
    mockStrips[0].focused = cols.findIndex((x) => x.windows.some((w) => w.id === id))
    mockStrips = [{ ...mockStrips[0], columns: [...cols] }]
    return delay(true)
  },
  releaseHelp: () => delay(null),
  openSupport: () => { window.location.href = 'mailto:strider.support@gmail.com'; return delay(null) },
  onOpenPage: () => () => {},
}

let mockLayouts = [{ name: 'Coding', savedAt: 1796500000, windows: 4, displays: 1, apps: 'Code, chrome, WindowsTerminal' }]
let beforePair
let mockStrips = [{
  display: '\\\\.\\DISPLAY1', primary: true, mode: 'strip', focused: 1,
  columns: [
    { width: 33, pinned: 'left', tabbed: false, windows: [{ id: '101', title: 'Inbox - Outlook', exe: 'olk.exe', active: true }] },
    { width: 50, pinned: null, tabbed: false, windows: [{ id: '102', title: 'strider - Visual Studio Code', exe: 'Code.exe', active: true }] },
    { width: 33, pinned: null, tabbed: false, windows: [
      { id: '103', title: 'Terminal', exe: 'WindowsTerminal.exe', active: true },
      { id: '104', title: 'Task Manager', exe: 'Taskmgr.exe', active: false },
    ] },
    { width: 66, pinned: null, tabbed: false, windows: [{ id: '105', title: 'New Tab - Google Chrome', exe: 'chrome.exe', active: true }] },
    { width: 25, pinned: null, tabbed: false, windows: [{ id: '106', title: 'Spotify', exe: 'Spotify.exe', active: true }] },
  ],
}]
export const api = isTauri ? real : mock

/** Reveal the settings window (it opens hidden to avoid a white flash). */
export function showWindow() {
  if (!isTauri) return
  const w = getCurrentWindow()
  w.show()
    .then(() => w.setFocus())
    .catch(() => {})
}
