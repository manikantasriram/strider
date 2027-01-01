import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleHelp, Info, Keyboard, LayoutDashboard, Layers, Monitor, Palette, PanelsTopLeft, House, Scan, Search, Settings2, Workflow, type LucideIcon } from 'lucide-react'
import { api, errorText, isBar, isTauri, isFullscreen, setFullscreen, showWindow } from './api.ts'
import { saveLocal } from './lib.ts'
import { readPrivacy, StoreProvider, useSettings, type Notice, type PageId, type Store } from './store.tsx'
import type { AppState } from './types.ts'
import { Mark } from './ui.tsx'
import Finder from './Palette.tsx'
import Home from './Home.tsx'
import Workspaces from './Workspaces.tsx'
import Layouts from './Layouts.tsx'
import Shortcuts from './Shortcuts.tsx'
import Rules from './Rules.tsx'
import Look from './Look.tsx'
import { About, Diagnostics, Displays, General } from './SettingsPages.tsx'
import Tour from './Tour.tsx'

export interface PageInfo { id: PageId; label: string; icon: LucideIcon; find: string }

/** `find` holds the words people search for that aren't in the name. */
export const PAGES: PageInfo[] = [
  { id: 'home', label: 'Home', icon: House, find: 'windows strip desktop pair focus mode grid undo timer width' },
  { id: 'workspaces', label: 'Workspaces', icon: Layers, find: 'numbers names switch send scratchpad hidden window' },
  { id: 'layouts', label: 'Layouts', icon: LayoutDashboard, find: 'saved restore start share import export zones snap grid template favorite pin' },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, find: 'hotkeys keys capslock vim presets record second' },
  { id: 'rules', label: 'Rules', icon: Workflow, find: 'apps float tile automatic open at width exception compatibility' },
  { id: 'look', label: 'Appearance', icon: Palette, find: 'theme dark light border glow outline dim color indicator dots gap animation presets accent' },
  { id: 'general', label: 'General settings', icon: Settings2, find: 'startup pause meeting mouse touchpad gestures scroll widths edges backup restore import export quit' },
  { id: 'displays', label: 'Displays', icon: Monitor, find: 'monitor screen dock reconnect profile' },
  { id: 'diagnostics', label: 'Diagnostics', icon: Scan, find: 'window ignored excluded dpi debug report' },
  { id: 'about', label: 'Updates and help', icon: Info, find: 'version support email bug command line link missing window release notes privacy' },
]
const TABS: [PageId, string][] = [['general', 'General'], ['displays', 'Displays'], ['diagnostics', 'Diagnostics'], ['about', 'Updates and help']]
const NAV: [PageId, string][] = [['home', 'Home'], ['workspaces', 'Workspaces'], ['layouts', 'Layouts'], ['shortcuts', 'Shortcuts'], ['rules', 'Rules'], ['look', 'Appearance'], ['general', 'Settings']]

/** Page names used by 1.0 links and scripts still work. */
const OLD_NAMES: Record<string, PageId> = { windows: 'home', zones: 'layouts', hotkeys: 'shortcuts' }
function pageFrom(name: string): PageId | undefined {
  return PAGES.find(p => p.id === name)?.id ?? OLD_NAMES[name]
}

function useTheme(theme: string | undefined, accent: string | null) {
  useEffect(() => {
    if (!theme) return
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme
    }
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    const style = document.documentElement.style
    if (!accent || !/^#[0-9a-f]{6}$/i.test(accent)) {
      for (const name of ['--accent', '--accent-ink', '--stage', '--stage-ink', '--stage-sub']) style.removeProperty(name)
      return
    }
    const [r, g, b] = accent.slice(1).match(/../g)!.map(part => {
      const v = parseInt(part, 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    const ink = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff'
    style.setProperty('--accent', accent)
    style.setProperty('--accent-ink', ink)
    if (document.documentElement.dataset.theme === 'light') {
      style.setProperty('--stage', accent)
      style.setProperty('--stage-ink', ink)
      style.setProperty('--stage-sub', ink)
    }
  }, [accent, theme])
}

export default function App() {
  const [boot, setBoot] = useState<AppState | null>(null)
  const [fatal, setFatal] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [paused, setPaused] = useState(false)
  const [page, setPage] = useState<PageId>(() => pageFrom(location.hash.slice(1)) ?? 'home')
  const [finding, setFinding] = useState(isBar || location.hash === '#command')
  const [privacy, setPrivacy] = useState(readPrivacy)
  const [autostart, setAutostart] = useState(false)
  const say = useCallback((text: string, bad = false) => setNotice(text ? { text, bad } : null), [])
  const { settings, report, setReport, update, adopt } = useSettings(say)
  const main = useRef<HTMLElement>(null)

  useTheme(settings?.theme, settings?.useSystemAccent ? boot?.systemAccent ?? null : null)

  useEffect(() => {
    api.getState().then(s => {
      adopt(s.settings, s.report)
      setPaused(s.report.paused)
      setAutostart(s.autostart)
      setBoot(s)
    }).catch(e => setFatal(errorText(e)))
    const off = [
      api.onPaused(setPaused),
      api.onOpenPage(name => {
        if (isBar) return
        if (name === 'command') setFinding(true)
        else {
          setFinding(false)
          const next = pageFrom(name)
          if (next) setPage(next)
        }
      }),
    ]
    return () => off.forEach(f => f())
  }, [adopt])

  // Good news leaves by itself; problems stay until closed.
  useEffect(() => {
    if (!notice || notice.bad) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const go = useCallback((next: PageId) => {
    setPage(next)
    setNotice(n => n?.bad ? n : null)
    requestAnimationFrame(() => {
      main.current?.scrollTo({ top: 0, behavior: 'instant' })
      main.current?.querySelector('h1')?.focus({ preventScroll: true })
    })
  }, [])

  const ready = Boolean(boot && settings && report)
  useEffect(() => {
    if (!ready && !fatal) return
    // Two frames: the first one lays the page out, the second has drawn it.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(showWindow) })
    return () => cancelAnimationFrame(frame)
  }, [ready, fatal])

  const touring = Boolean(boot?.showTour && !settings?.tourDone)
  useEffect(() => {
    if (isBar || touring) return
    const key = async (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.shiftKey) return
      if (e.key === 'F11' && !e.ctrlKey) {
        e.preventDefault()
        try { await setFullscreen(!await isFullscreen()) } catch { say('Full screen isn’t available here. Maximize the window instead.', true) }
      } else if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]:not(.palette)')) setFinding(open => !open)
      } else if (e.ctrlKey && /^[1-7]$/.test(e.key) && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        go(NAV[Number(e.key) - 1]![0])
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [touring, go, say])

  const store = useMemo<Store | null>(() => {
    if (!boot || !settings || !report) return null
    return {
      boot, settings, report, paused, update, adopt, setPaused, say, go, privacy,
      refreshReport: async () => setReport((await api.getState()).report),
      attempt: async run => {
        try {
          const text = await run()
          if (text) say(text)
          return true
        } catch (e) { say(errorText(e), true); return false }
      },
      keyFor: action => {
        const label = report.hotkeys.find(h => h.action === action)
        const caps = settings.capsLayer && boot.capsKeys.find(([, what]) => what === label?.label)?.[0]
        return caps ? `Caps+${caps}` : label?.combo ?? ''
      },
    }
  }, [boot, settings, report, paused, update, adopt, say, go, privacy, setReport])

  if (fatal) return <div className="fatal" role="alert"><Mark/><h1>Strider couldn’t start this window</h1><p>{fatal}</p></div>
  if (!store) return null

  const palette = <Finder onClose={() => isBar ? void api.finishBar() : setFinding(false)}
    onPage={id => isBar ? void api.finishBar(id) : go(id)}/>
  if (isBar) return <StoreProvider value={store}>{palette}</StoreProvider>

  const inSettings = TABS.some(([id]) => id === page)
  return <StoreProvider value={store}>
    <a className="skip" href="#main" onClick={e => { e.preventDefault(); main.current?.querySelector('h1')?.focus() }}>Skip to content</a>
    <div className="shell">
      <header className="top">
        <div className="brand"><Mark/><span>Strider</span></div>
        <nav aria-label="Main">
          {NAV.map(([id, label]) => {
            const Icon = PAGES.find(p => p.id === id)!.icon
            const on = id === page || (id === 'general' && inSettings)
            return <button key={id} title={label} aria-current={on ? 'page' : undefined} onClick={() => go(id)}>
              <Icon size={18} aria-hidden/><span>{label}</span>
            </button>
          })}
        </nav>
        <button className="icon-button" aria-label="Find anything" title="Find anything (Ctrl+K)" aria-keyshortcuts="Control+K" onClick={() => setFinding(true)}><Search size={18} aria-hidden/></button>
        <button className={'state' + (paused ? ' off' : '')} aria-pressed={!paused} title={paused ? 'Resume tiling' : 'Pause tiling and put every window back'}
          onClick={() => void store.attempt(async () => setPaused(await api.setPaused(!paused)))}>
          <i aria-hidden/><span>{paused ? 'Paused' : 'Tiling on'}</span>
        </button>
      </header>
      <main id="main" ref={main}>
        {!isTauri && <p className="sample">Sample data. This is a preview of the screens in a browser.</p>}
        {store.boot.conflicts.length > 0 && <p className="warning" role="status">
          <CircleHelp size={18} aria-hidden/>{store.boot.conflicts.join(' and ')} is also arranging windows. Use one at a time, or they will fight.
        </p>}
        {inSettings && <div className="tabs" role="group" aria-label="Settings sections">
          {TABS.map(([id, label]) => <button key={id} aria-current={id === page ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}
        </div>}
        <div className={'page ' + page} key={page}>
          {page === 'home' && <Home onFind={() => setFinding(true)} onPrivacy={() => {
            setPrivacy(!privacy)
            if (!saveLocal('privacy', String(!privacy))) say('Strider won’t remember this after you close the window.', true)
          }}/>}
          {page === 'workspaces' && <Workspaces/>}
          {page === 'layouts' && <Layouts/>}
          {page === 'shortcuts' && <Shortcuts/>}
          {page === 'rules' && <Rules/>}
          {page === 'look' && <Look/>}
          {page === 'general' && <General autostart={autostart} setAutostart={setAutostart}/>}
          {page === 'displays' && <Displays/>}
          {page === 'diagnostics' && <Diagnostics/>}
          {page === 'about' && <About/>}
        </div>
      </main>
      <div className="notice-area" role="status" aria-live="polite">
        {notice && <div className={'notice' + (notice.bad ? ' bad' : '')}>
          <PanelsTopLeft size={16} aria-hidden/><span>{notice.text}</span>
          <button onClick={() => setNotice(null)}>Close</button>
        </div>}
      </div>
    </div>
    {touring && <Tour onDone={() => { update({ tourDone: true }, true); go('home') }}/>}
    {finding && !touring && palette}
  </StoreProvider>
}
