// Pure helpers, tested by scripts/workspace.test.mjs.
import type { Layout, Settings, Strip, Win } from './types.ts'

/** Mirrors layouts::file_for: different labels can map to one saved file. */
export function layoutKey(name: string) {
  return name.trim().replace(/[^\p{L}\p{N}_-]/gu, '-').replace(/^-+|-+$/g, '').toLowerCase()
}

/** Favorites first, otherwise in the order given. */
export function orderedLayouts<T extends Pick<Layout, 'name'>>(items: T[], stars: string[]): T[] {
  return [...items].sort((a, b) => Number(stars.includes(b.name)) - Number(stars.includes(a.name)))
}

/** Every word of the query appears somewhere in the text. */
export function matches(text: string, query: string) {
  const haystack = text.toLowerCase()
  return query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word))
}

// Apps whose file name isn't what people call them.
const APP_NAMES: Record<string, string> = {
  chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', code: 'VS Code', windowsterminal: 'Terminal', olk: 'Outlook', outlook: 'Outlook',
  winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', onenote: 'OneNote', explorer: 'File Explorer', taskmgr: 'Task Manager',
  notepad: 'Notepad', mspaint: 'Paint', 'ms-teams': 'Teams', teams: 'Teams', slack: 'Slack', discord: 'Discord', spotify: 'Spotify',
  vlc: 'VLC', obs64: 'OBS', devenv: 'Visual Studio', photoshop: 'Photoshop', figma: 'Figma', notion: 'Notion', obsidian: 'Obsidian',
}
export function appName(exe: string | undefined) {
  const name = exe?.replace(/\.exe$/i, '')
  return name ? APP_NAMES[name.toLowerCase()] ?? name : 'Window'
}

export function displayName(strip: Pick<Strip, 'primary' | 'display'>, index: number) {
  return strip.primary ? 'Main display' : strip.display?.replace(/^\\\\\.\\/, '') || `Display ${index + 1}`
}

export function focusedWindow(strip: Pick<Strip, 'columns' | 'focused'>): Win | undefined {
  const column = strip.columns[strip.focused ?? 0] ?? strip.columns[0]
  return column?.windows.find(w => w.active) ?? column?.windows[0]
}

/** With titles hidden, windows are told apart by app and place: "Chrome · 2.1". */
export function withTitles(strips: Strip[], hidden: boolean): Strip[] {
  return strips.map(s => ({ ...s, columns: s.columns.map((c, i) => ({ ...c, windows: c.windows.map((w, j) =>
    ({ ...w, title: hidden ? `${appName(w.exe)} · ${i + 1}.${j + 1}` : w.title || appName(w.exe) })) })) }))
}

export function plural(n: number, one: string, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`
}

// ---- looks ---------------------------------------------------------------
// Looks change how things appear. They never touch shortcuts, rules, startup
// or saved layouts.
const LOOK_KEYS = ['innerGap', 'outerGap', 'dimInactive', 'dimAmount', 'focusBorder', 'indicator', 'animMs'] as const
export type Look = Pick<Settings, (typeof LOOK_KEYS)[number]>

export const looks: { name: string; detail: string; patch: Partial<Look> }[] = [
  { name: 'Compact', detail: 'More room for windows', patch: { innerGap: 4, outerGap: 4, dimInactive: false, focusBorder: true, indicator: true, animMs: 120 } },
  { name: 'Deep work', detail: 'Dims what you aren’t using', patch: { innerGap: 12, outerGap: 12, dimInactive: true, dimAmount: 35, focusBorder: true, indicator: false, animMs: 180 } },
  { name: 'Present', detail: 'Nothing extra on screen', patch: { innerGap: 8, outerGap: 8, dimInactive: false, focusBorder: false, indicator: false, animMs: 0 } },
]

export function lookOf(settings: Look): Look {
  return Object.fromEntries(LOOK_KEYS.map(key => [key, settings[key]])) as unknown as Look
}

export function activeLook(settings: Look) {
  return looks.find(l => Object.entries(l.patch).every(([k, v]) => settings[k as keyof Look] === v))?.name
}

// ---- starting points for two windows -------------------------------------
export interface Template { name: string; split: number; left: RegExp; right: RegExp; detail: string }

/** Suggestions only: both windows are shown before anything moves. */
export const templates: Template[] = [
  { name: 'Development', split: 67, left: /code|studio|idea|cursor/i, right: /chrome|edge|firefox|terminal/i, detail: 'Editor and preview' },
  { name: 'Editing', split: 72, left: /premiere|resolve|afterfx|capcut/i, right: /explorer|vlc|spotify/i, detail: 'Timeline and media' },
  { name: 'Study', split: 58, left: /reader|acrobat|edge|chrome/i, right: /notion|onenote|notepad|obsidian/i, detail: 'Reading and notes' },
  { name: 'Work', split: 50, left: /outlook|olk|teams|slack/i, right: /word|excel|powerpnt|chrome/i, detail: 'Messages and tasks' },
  { name: 'Design', split: 70, left: /figma|photoshop|illustrator/i, right: /edge|chrome|firefox/i, detail: 'Canvas and reference' },
  { name: 'Personal', split: 60, left: /chrome|edge|firefox/i, right: /spotify|vlc|discord/i, detail: 'Browser and media' },
]

/** Windows that can be paired: in the strip and not pinned. */
export function pairable(strip: Pick<Strip, 'mode' | 'columns'> | undefined): Win[] {
  return strip?.mode === 'strip' ? strip.columns.filter(c => !c.pinned).flatMap(c => c.windows) : []
}

export function suggest(strip: Pick<Strip, 'mode' | 'columns'> | undefined, template: Template): [string, string] | null {
  const open = pairable(strip)
  const second = open.find(w => template.right.test(w.exe))
  const left = open.find(w => w !== second && template.left.test(w.exe)) ?? open.find(w => w !== second)
  const right = second ?? open.find(w => w !== left)
  return left && right && left.id !== right.id ? [left.id, right.id] : null
}

// ---- zones ---------------------------------------------------------------
type Zone = [x: number, y: number, w: number, h: number]

/** Zones of a layout id, in fractions; mirrors crates/layout/src/zones.rs. */
export function zonesOf(id: string): Zone[] {
  if (id === 'priority') return [[0, 0, 0.25, 1], [0.25, 0, 0.5, 1], [0.75, 0, 0.25, 1]]
  if (id === 'main-side') return [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]]
  const grid = /^(?:columns-(?<c>\d)|rows-(?<r>\d)|grid-(?<gr>\d)x(?<gc>\d))$/.exec(id)?.groups
  if (!grid) return []
  const rows = Number(grid.gr ?? grid.r ?? 1)
  const cols = Number(grid.gc ?? grid.c ?? 1)
  return Array.from({ length: rows * cols }, (_, i) =>
    [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows])
}

// ---- shortcuts -----------------------------------------------------------
export const MODS = ['Ctrl', 'Win', 'Alt', 'Shift'] as const

/** Key names as Strider writes them, from a keyboard event. */
export function comboFrom(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, keys: string[]) {
  const named: Record<string, string> = {
    ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down',
    BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/',
    Semicolon: ';', Quote: "'", Backslash: '\\', Backquote: '`',
  }
  const name = named[e.code] ?? e.code.replace(/^(Key|Digit)/, '')
  const key = keys.find(k => k.toLowerCase() === name.toLowerCase())
  const mods = [e.ctrlKey && 'Ctrl', e.metaKey && 'Win', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean)
  // Shift alone would take a letter away from typing.
  return key && (e.ctrlKey || e.metaKey || e.altKey) ? [...mods, key].join('+') : null
}

// ---- timer ---------------------------------------------------------------
export function clockText(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ---- small things remembered on this PC ----------------------------------
export function readLocal(key: string, fallback = '') {
  try { return localStorage.getItem('strider.' + key) ?? fallback } catch { return fallback }
}
export function saveLocal(key: string, value: string) {
  try { localStorage.setItem('strider.' + key, value); return true } catch { return false }
}
export function readList(key: string): string[] {
  try {
    const list: unknown = JSON.parse(readLocal(key, '[]'))
    return Array.isArray(list) ? list.filter(v => typeof v === 'string') : []
  } catch { return [] }
}

// ---- sharing a split -----------------------------------------------------
// Carries only the ratio: no app names, paths or titles.
export function splitText(split: number) {
  return JSON.stringify({ format: 'strider-layout-1', split })
}
export function parseSplit(raw: unknown): number {
  if (typeof raw !== 'string' || raw.length > 800) throw Error('Paste a Strider split.')
  const data = JSON.parse(raw)
  if (!data || data.format !== 'strider-layout-1' || !Number.isInteger(data.split) || data.split < 25 || data.split > 75 ||
      Object.keys(data).some(key => key !== 'format' && key !== 'split')) throw Error('Paste a Strider split from 25 to 75%.')
  return data.split
}
