// What every page shares: settings with live saving, the window manager's
// state, and a place to say what just happened.
import { createContext, use, useCallback, useEffect, useRef, useState } from 'react'
import { api, errorText } from './api.ts'
import { readLocal } from './lib.ts'
import type { AppState, Report, Settings, Strip } from './types.ts'

export type PageId = 'home' | 'workspaces' | 'layouts' | 'shortcuts' | 'rules' | 'look' | 'general' | 'displays' | 'diagnostics' | 'about'

export interface Notice { text: string; bad?: boolean }

export interface Store {
  boot: AppState
  settings: Settings
  report: Report
  paused: boolean
  /** Change settings. Sliders wait a moment; switches use `now`. */
  update: (patch: Partial<Settings>, now?: boolean) => void
  /** Take settings that the Rust side has already applied. */
  adopt: (settings: Settings, report: Report) => void
  setPaused: (paused: boolean) => void
  refreshReport: () => Promise<void>
  say: (text: string, bad?: boolean) => void
  /** Run something; errors are shown instead of thrown. */
  attempt: (run: () => Promise<string | void>) => Promise<boolean>
  go: (page: PageId) => void
  /** Hide window titles inside Strider, e.g. while sharing the screen. */
  privacy: boolean
  /** The shortcut that runs an action now, e.g. "Caps+F", or "". */
  keyFor: (action: string) => string
}

const Context = createContext<Store | null>(null)
export const StoreProvider = Context.Provider
export function useStore() {
  const store = use(Context)
  if (!store) throw new Error('useStore outside the app')
  return store
}

/** Settings with one save in flight at a time, so an older reply can never undo a newer change. */
export function useSettings(say: (text: string, bad?: boolean) => void) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const latest = useRef<Settings | null>(null)
  const saved = useRef<Settings | null>(null)
  const queued = useRef<Settings | null>(null)
  const saving = useRef(false)
  const timer = useRef(0)

  const adopt = useCallback((next: Settings, nextReport: Report) => {
    clearTimeout(timer.current)
    queued.current = null
    latest.current = saved.current = next
    setSettings(next)
    setReport(nextReport)
  }, [])

  const save = useCallback(async () => {
    if (saving.current) return
    saving.current = true
    while (queued.current) {
      const next = queued.current
      queued.current = null
      try {
        const applied = await api.applySettings(next)
        saved.current = applied.settings
        setReport(applied.report)
        if (latest.current === next) {
          latest.current = applied.settings
          setSettings(applied.settings)
        }
      } catch (e) {
        if (latest.current === next) {
          latest.current = saved.current
          setSettings(saved.current)
        }
        say(errorText(e), true)
      }
    }
    saving.current = false
  }, [say])

  const update = useCallback((patch: Partial<Settings>, now = false) => {
    if (!latest.current) return
    const next = { ...latest.current, ...patch }
    latest.current = next
    setSettings(next)
    clearTimeout(timer.current)
    queued.current = null
    const send = () => { queued.current = next; void save() }
    if (now) send()
    else timer.current = window.setTimeout(send, 150)
  }, [save])

  return { settings, report, setReport, update, adopt }
}

/** The desktop as it is now. Only asks while the page can be seen. */
export function useStrips(paused: boolean) {
  const [strips, setStrips] = useState<Strip[] | null>(null)
  const [error, setError] = useState('')
  const request = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++request.current
    try {
      const next = await api.getStrips()
      if (id !== request.current) return
      // Same picture as before: keep the old object, so nothing redraws.
      setStrips(old => JSON.stringify(old) === JSON.stringify(next) ? old : next)
      setError('')
    } catch (e) { if (id === request.current) setError(errorText(e)) }
  }, [])
  useEffect(() => {
    if (paused) { setStrips(null); return }
    const tick = () => { if (!document.hidden) void refresh() }
    tick()
    const timer = setInterval(tick, 1500)
    document.addEventListener('visibilitychange', tick)
    return () => {
      request.current++
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [paused, refresh])
  return { strips, error, refresh }
}

export const readPrivacy = () => readLocal('privacy') === 'true'
