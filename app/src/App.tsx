import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Expand, House, Info, Keyboard, Layers, LayoutDashboard, ListChecks, Minimize, Monitor, Palette, PanelLeft, Scan, Search, Settings2, SlidersHorizontal, Workflow, X, type LucideIcon } from 'lucide-react'
import { api, errorText, isBar, isFullscreen, isTauri, setFullscreen, showWindow } from './api.ts'
import { saveLocal } from './lib.ts'
import { readPrivacy, StoreProvider, useSettings, type Notice, type PageId, type Store } from './store.tsx'
import type { AppState } from './types.ts'
import { Mark, Slide } from './ui.tsx'
import Clock from './Clock.tsx'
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
  { id: 'home', label: 'Home', icon: House, find: 'windows timeline focus live strip columns pin move stack width float arrange pair split ratio bento grid undo timer' },
  { id: 'workspaces', label: 'Workspaces', icon: Layers, find: 'numbers names switch send scratchpad hidden launch start apps templates favorite pinned saved layouts restore share import export' },
  { id: 'layouts', label: 'Layouts', icon: LayoutDashboard, find: 'zones fancyzones grid snap drag priority' },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, find: 'hotkeys keys keyboard combo capslock vim presets record second' },
  { id: 'rules', label: 'Rules', icon: ListChecks, find: 'automation apps auto float tile open at width slot exception compatibility' },
  { id: 'displays', label: 'Displays', icon: Monitor, find: 'automation monitor screen dock reconnect profile' },
  { id: 'look', label: 'Appearance', icon: Palette, find: 'theme dark light border glow outline dim colour color indicator island dots accent' },
  { id: 'general', label: 'General', icon: SlidersHorizontal, find: 'settings startup pause meeting gap animation mouse touchpad gestures scroll widths height edges backup restore import export quit presets compact present deep work' },
  { id: 'diagnostics', label: 'Diagnostics', icon: Scan, find: 'window ignored excluded monitor dpi debug report' },
  { id: 'about', label: 'About', icon: Info, find: 'updates version support help email bug automation command line link rescue missing window release notes privacy tour' },
]

/** The sidebar. Some entries open a page with tabs. */
const NAV: { id: string; label: string; icon: LucideIcon; pages: PageId[]; group?: string }[] = [
  { id: 'home', label: 'Home', icon: House, pages: ['home'], group: 'Workspace' },
  { id: 'workspaces', label: 'Workspaces', icon: Layers, pages: ['workspaces'] },
  { id: 'layouts', label: 'Layouts', icon: LayoutDashboard, pages: ['layouts'] },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, pages: ['shortcuts'], group: 'Preferences' },
  { id: 'rules', label: 'Automation', icon: Workflow, pages: ['rules', 'displays'] },
  { id: 'look', label: 'Appearance', icon: Palette, pages: ['look'] },
  { id: 'general', label: 'Settings', icon: Settings2, pages: ['general', 'diagnostics', 'about'] },
  { id: 'diagnostics', label: 'Diagnostics', icon: Scan, pages: ['diagnostics'] },
]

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
      for (const name of ['--accent', '--accent-ink', '--accent-soft']) style.removeProperty(name)
      return
    }
    const [r, g, b] = accent.slice(1).match(/../g)!.map(part => {
      const v = parseInt(part, 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    style.setProperty('--accent', accent)
    style.setProperty('--accent-ink', 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff')
    style.setProperty('--accent-soft', `color-mix(in srgb, ${accent} 20%, transparent)`)
  }, [accent])
}

/** Full screen covers the taskbar, unlike maximizing. F11 does the same. */
function useFullscreen(say: (text: string, bad?: boolean) => void) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const sync = () => void isFullscreen().then(setFull).catch(() => {})
    sync()
    addEventListener('resize', sync)
    document.addEventListener('fullscreenchange', sync)
    return () => { removeEventListener('resize', sync); document.removeEventListener('fullscreenchange', sync) }
  }, [])
  const change = useCallback(async (next?: boolean) => {
    try {
      const on = next ?? !await isFullscreen()
      await setFullscreen(on)
      setFull(on)
    } catch { say('Full screen isn’t available here. Maximize the window instead.', true) }
  }, [say])
  return [full, change] as const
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
  const [full, changeFull] = useFullscreen(say)
  const main = useRef<HTMLElement>(null)

  // The sidebar folds to icons by itself in a narrow window, or when asked.
  const [narrow, setNarrow] = useState(() => innerWidth < 760)
  const [flyout, setFlyout] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const rail = narrow ? !flyout : collapsed
  useEffect(() => {
    const size = matchMedia('(max-width: 759px)')
    const resize = () => { setNarrow(size.matches); setFlyout(false) }
    size.addEventListener('change', resize)
    return () => size.removeEventListener('change', resize)
  }, [])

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
    setFlyout(false)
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
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.shiftKey) return
      const dialog = document.querySelector('dialog[open]:not(.quick-find)')
      if (e.key === 'F11' && !e.ctrlKey) {
        e.preventDefault()
        void changeFull()
      } else if (e.key === 'Escape' && full && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        void changeFull(false)
      } else if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!dialog) setFinding(open => !open)
      } else if (e.ctrlKey && /^[1-8]$/.test(e.key) && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        go(NAV[Number(e.key) - 1]!.pages[0]!)
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [touring, go, full, changeFull])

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

  if (fatal) return <div className="fatal" role="alert"><h1>Strider couldn’t start this window</h1><p>{fatal}</p></div>
  if (!store) return null

  const finder = <Finder onClose={() => isBar ? void api.finishBar() : setFinding(false)}
    onPage={id => isBar ? void api.finishBar(id) : go(id)}/>
  if (isBar) return <StoreProvider value={store}><div className="floating-bar">{finder}</div></StoreProvider>

  const section = NAV.find(n => n.pages.includes(page))!
  const current = NAV.findLast(n => n.pages.includes(page))!.id
  return <StoreProvider value={store}>
    <div className={'shell' + (rail ? ' compact-nav' : '') + (flyout && narrow ? ' flyout' : '')}
      onKeyDown={e => { if (e.key === 'Escape' && flyout) { e.preventDefault(); setFlyout(false) } }}>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); main.current?.querySelector('h1')?.focus() }}>Skip to content</a>
      {flyout && narrow && <button className="dismiss-rail" aria-label="Close the sidebar" onClick={() => setFlyout(false)}/>}
      <nav className="side" aria-label="Main">
        <div className="desk-buttons">
          <button className="btn icon" aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} title={rail ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!rail} onClick={() => narrow ? setFlyout(!flyout) : setCollapsed(!collapsed)}><PanelLeft aria-hidden/></button>
          <button className="btn icon" aria-label={full ? 'Exit full screen' : 'Full screen'} title={(full ? 'Exit full screen' : 'Full screen') + ' (F11)'}
            aria-keyshortcuts="F11" onClick={() => void changeFull()}>{full ? <Minimize aria-hidden/> : <Expand aria-hidden/>}</button>
        </div>
        <div className="brand">
          <Mark/>
          <div>
            <div className="brand-name">Strider</div>
            <div className="brand-sub"><span className={'dot' + (paused ? ' off' : '')} aria-hidden/>{paused ? 'Paused' : 'Tiling active'}</div>
          </div>
        </div>
        <button className="search find-trigger" aria-label="Search Ctrl K" title="Search (Ctrl+K)" aria-keyshortcuts="Control+K" onClick={() => { setFlyout(false); setFinding(true) }}>
          <Search size={15} aria-hidden/> Search <kbd aria-hidden>Ctrl K</kbd>
        </button>
        {NAV.map(({ id, label, icon: Icon, pages, group }) => <div key={id} className="nav-item">
          {group && <div className="nav-group">{group}</div>}
          <button className={'nav' + (current === id ? ' on' : '')} aria-label={label} title={rail ? label : undefined}
            aria-current={current === id ? 'page' : undefined} onClick={() => go(pages[0]!)}>
            {current === id && <Slide id="nav" className="nav-pill"/>}
            <span className="nav-tile" data-icon={id}><Icon strokeWidth={1.8} aria-hidden/></span>
            <span className="nav-label">{label}</span>
          </button>
        </div>)}
        <div className="side-foot">
          <Clock/>
          <span className="license-link">Free &amp; open source</span>
          {!isTauri && <div className="preview-tag">Sample windows</div>}
          <div className="side-version">Strider {store.boot.version.split(' ')[0]}</div>
        </div>
      </nav>

      <main className="content" id="main" ref={main} inert={narrow && flyout}>
        {store.boot.conflicts.length > 0 && <div className="banner" role="status">
          {store.boot.conflicts.join(' and ')} is also arranging windows. Use one at a time, or they will fight.
        </div>}
        <div className="page" data-view={page} key={page}>
          {section.pages.length > 1 && <div className="section-switch">
            <h1 tabIndex={-1}>{section.label}</h1>
            <div className="subnav" role="group" aria-label={section.label}>
              {section.pages.map(id => <button key={id} aria-pressed={page === id} onClick={() => go(id)}>
                {page === id && <Slide id="tab" className="tab-surface"/>}<span>{PAGES.find(p => p.id === id)!.label}</span></button>)}
            </div>
          </div>}
          {page === 'home' && <Home onPrivacy={() => {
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
        {notice && <div className={'notice' + (notice.bad ? ' bad' : '')}><span>{notice.text}</span>
          <button className="quiet" aria-label="Close message" onClick={() => setNotice(null)}><X size={15} aria-hidden/></button></div>}
      </div>
    </div>
    {touring && <Tour onDone={() => { update({ tourDone: true }, true); go('home') }}/>}
    {finding && !touring && finder}
  </StoreProvider>
}
