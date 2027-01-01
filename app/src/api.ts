// Talks to the Rust side with Tauri's invoke(). In a plain browser
// (`npm run dev`) sample data answers instead; it is not in the real app.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type {
  AppIcon, AppState, AppWindow, Diagnostics, Layout, Report, Restored, Settings, Strip, UpdatePrefs, UpdateStatus,
} from './types.ts'

export const isTauri = '__TAURI_INTERNALS__' in window
/** This is the small command bar, not the main window. */
export const isBar = isTauri && getCurrentWindow().label === 'commands'

function on<T>(event: string, cb: (payload: T) => void) {
  const unlisten = listen<T>(event, e => cb(e.payload))
  return () => { void unlisten.then(off => off()) }
}

const real = {
  getState: () => invoke<AppState>('get_state'),
  applySettings: (settings: Settings) => invoke<{ settings: Settings; report: Report }>('apply_settings', { settings }),
  exportSettings: () => invoke<string | null>('export_settings'),
  importSettings: () => invoke<Restored | null>('import_settings'),
  setPaused: (paused: boolean) => invoke<boolean>('set_paused', { paused }),
  pauseFor: (minutes: number) => invoke<boolean>('pause_for', { minutes }),
  setAutostart: (enabled: boolean) => invoke<boolean>('set_autostart', { enabled }),
  rescue: () => invoke<number>('rescue'),
  quit: () => invoke<void>('quit_strider'),

  getStrips: () => invoke<Strip[]>('get_strips'),
  getIcons: (ids: string[]) => invoke<AppIcon[]>('get_icons', { ids }),
  listWindows: () => invoke<AppWindow[]>('list_windows'),
  windowOp: (id: string, op: string, value?: number) => invoke<boolean>('window_op', { id, op, value: value ?? null }),
  pairWindows: (left: string, right: string, percent: number) => invoke<boolean>('pair_windows', { left, right, percent }),
  rewind: (display: string, id: number) => invoke<boolean>('rewind', { display, id }),
  showWorkspace: (display: string, workspace: number) => invoke<boolean>('show_workspace', { display, workspace }),
  showScratchpad: (show: boolean) => invoke<void>('show_scratchpad', { show }),
  recoverSelected: (apps: string[]) => invoke<number>('recover_selected', { apps }),

  layoutsList: () => invoke<Layout[]>('layouts_list'),
  layoutSave: (name: string) => invoke<number>('layout_save', { name }),
  layoutApply: (name: string) => invoke<number>('layout_apply', { name }),
  layoutDelete: (name: string) => invoke<void>('layout_delete', { name }),
  saveDisplayProfile: () => invoke<string>('save_display_profile'),
  exportLayout: (name: string) => invoke<string | null>('export_layout', { name }),
  importLayout: () => invoke<string | null>('import_layout'),
  pinnedLayout: () => invoke<string | null>('pinned_workspace'),
  pinLayout: (name: string | null) => invoke<void>('pin_workspace', { name }),
  layoutApps: (name: string) => invoke<string[]>('workspace_apps', { name }),
  startLayout: (name: string, extras: string[]) => invoke<string>('start_workspace', { name, extras }),

  updateStatus: () => invoke<UpdateStatus>('update_status'),
  updateOptions: (prefs: UpdatePrefs) => invoke<UpdateStatus>('update_options', { prefs }),
  checkUpdates: (install: boolean) => invoke<UpdateStatus>('check_updates', { install }),
  diagnostics: () => invoke<Diagnostics>('window_diagnostics'),
  touchpadStatus: () => invoke<{ present: boolean }>('touchpad_status'),
  openTouchpadSettings: () => invoke<void>('open_touchpad_settings'),
  releaseHelp: (page: 'updates' | 'privacy') => invoke<void>('open_release_help', { page }),
  openSupport: (topic: 'bug' | 'feedback') => invoke<void>('open_support', { topic }),
  finishBar: (page?: string) => invoke<void>('finish_bar', { page: page ?? null }),

  onPaused: (cb: (paused: boolean) => void) => on('paused-changed', cb),
  onOpenPage: (cb: (page: string) => void) => on('open-page', cb),
  onUpdate: (cb: (status: UpdateStatus) => void) => on('update-status', cb),
}
export type Api = typeof real

export const api: Api = import.meta.env.DEV && !isTauri ? (await import('./mock.ts')).mock : real

/** The window opens hidden, to avoid showing a half-drawn page. */
export function showWindow() {
  if (!isTauri) return
  const w = getCurrentWindow()
  void w.show().then(() => w.setFocus()).catch(() => {})
}

export async function isFullscreen() {
  return isTauri ? getCurrentWindow().isFullscreen() : Boolean(document.fullscreenElement)
}
export async function setFullscreen(full: boolean) {
  if (isTauri) return getCurrentWindow().setFullscreen(full)
  return full ? document.documentElement.requestFullscreen() : document.exitFullscreen()
}

export function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}
