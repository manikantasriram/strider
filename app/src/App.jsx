import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import {
  House, Layers, Settings2, Workflow, EyeOff, Focus, ArrowUpRight, AlignCenter, AppWindow, ArrowLeft, ArrowRight, Columns2, Info, KeyRound, Keyboard, LayoutDashboard, ListChecks,
  Mail, Maximize2, Monitor, MonitorUp, Palette, PanelLeft, PanelRight, PanelsTopLeft, Pin, RefreshCw, Search,
  SlidersHorizontal, SquareSplitHorizontal, Ungroup, ArrowLeftRight, Undo2,
  LayoutGrid, Star, X, PanelTop, Scan, BookOpen,
} from 'lucide-react'
import { Clock, History, Templates, WorkspaceAction } from './Studio'
import { readLocal, saveLocal } from './recipes'
import { api, isTauri, showWindow, floating } from './api'
import { FullScreen, DeskTools } from './Desk'
import QuickFind from './QuickFind'
import { layoutKey, readFavorites, orderedLayouts, matches, appName, focusedId, profiles, activeProfile, appearance } from './workspace'

// One spring for the whole app: quick, settles without a wobble (macOS feel).
const SPRING = { type: 'spring', stiffness: 460, damping: 38, mass: 0.9 }

// Sidebar like macOS System Settings: groups, coloured icon tiles, and
// keywords so the search box finds a page by what's on it.
const PAGES = [
  { id:'workspaces', label:'Workspaces', icon:Layers, keys:'launch apps templates favorite pinned saved layouts groups restore share' },
  { id: 'general', label: 'General', icon: SlidersHorizontal, color: '#8e8e93', group: 'Strider', keys: 'startup pause gap animation width presets scroll restore layout height appearance profile compact present deep work' },
  { id: 'windows', label: 'Home', icon: AppWindow, color: '#0a84ff', group: 'Strider', keys: 'windows timeline focus live strip columns focus pin move stack width float arrange control pair layout saved favorite favourite split ratio bento undo' },
  { id: 'look', label: 'Appearance', icon: Palette, color: '#ff375f', group: 'Strider', keys: 'border colour color dim indicator island dots theme' },
  { id: 'hotkeys', label: 'Shortcuts', icon: Keyboard, color: '#5e5ce6', group: 'Strider', keys: 'hotkeys shortcuts keys keyboard combo overview search' },
  { id: 'zones', label: 'Layouts', icon: LayoutDashboard, color: '#30b0c7', group: 'Layout', keys: 'zones fancyzones grid snap drag layout priority' },
  { id: 'rules', label: 'Rules', icon: ListChecks, color: '#ff9f0a', group: 'Layout', keys: 'apps auto switch workspace adaptive float tile width slot exception' },
  { id: 'displays', label: 'Displays', icon: Monitor, color: '#34c759', group: 'Layout', keys: 'monitor screen dock multi display profiles' },
  { id:'license', label:'Licence', icon:KeyRound, group:'Account', keys:'license trial key purchase activate buy' },
  { id: 'about', label: 'About', icon: Info, color: '#636366', group: 'Account', keys: 'version support help email bug automation command link rescue' },
]

/** A stable colour per app, for its little tile on the Windows page. */
const navigation = [
  ['windows','Home',House], ['workspaces','Workspaces',Layers], ['zones','Layouts',LayoutDashboard],
  ['hotkeys','Shortcuts',Keyboard], ['rules','Automation',Workflow,['rules','displays']],
  ['look','Appearance',Palette], ['general','Settings',Settings2,['general','license','about']],
]
const APP_COLORS = ['#0a84ff', '#ff375f', '#30b0c7', '#ff9f0a', '#34c759', '#5e5ce6', '#bf5af2', '#ff453a', '#64d2ff', '#ac8e68']
function appColor(exe) {
  let h = 0
  for (const c of exe || '?') h = (h * 31 + c.charCodeAt(0)) >>> 0
  return APP_COLORS[h % APP_COLORS.length]
}
function appLetter(exe) {
  return (exe || '?').replace(/\.exe$/i, '').charAt(0).toUpperCase()
}

// App icons, fetched once per app for the whole session (the core caches
// them too). `null` = asked and the app has none.
const iconCache = new Map()
const iconWaiters = new Set()
let iconBusy = false

/** Icons for these windows' apps; re-renders when new ones arrive. */
function useAppIcons(windows) {
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump((n) => n + 1)
    iconWaiters.add(f)
    return () => iconWaiters.delete(f)
  }, [])
  const missing = windows.filter((w) => w.exe && !iconCache.has(w.exe.toLowerCase()))
  const key = missing.map((w) => w.exe.toLowerCase()).sort().join('|')
  useEffect(() => {
    if (!key || iconBusy) return
    iconBusy = true
    const asked = [...new Set(missing.map((w) => w.exe.toLowerCase()))]
    api.getIcons(missing.map((w) => w.id))
      .then((list) => {
        for (const e of asked) iconCache.set(e, null)
        for (const i of list) iconCache.set(i.exe.toLowerCase(), i.data)
      })
      .catch(() => { for (const e of asked) iconCache.set(e, null) })
      .finally(() => { iconBusy = false; iconWaiters.forEach((f) => f()) })
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (exe) => (exe ? iconCache.get(exe.toLowerCase()) ?? null : null)
}

/** An app's real icon, or a coloured letter tile while it loads (or if none). */
function AppIcon({ exe, src, className = 'tile-app' }) {
  return src
    ? <img className={`${className} app-img`} src={src} alt="" draggable={false} />
    : <span className={className} style={{ background: appColor(exe) }}>{appLetter(exe)}</span>
}

if (isTauri) document.documentElement.classList.add('mica')

const MODS = ['Ctrl', 'Win', 'Alt', 'Shift']

export default function App() {
  const reduced = useReducedMotion()
  const [narrow, setNarrow] = useState(() => window.innerWidth < 760)
  const [expanded, setExpanded] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const rail = narrow ? !expanded : collapsed
  useEffect(() => {
    const size = matchMedia('(max-width:759px)')
    const resize = () => { setNarrow(size.matches); setExpanded(false) }
    size.addEventListener('change', resize)
    return () => size.removeEventListener('change', resize)
  }, [])
  const [license,setLicense] = useState(null)
  const locked = false // Open-source edition: no paid activation gate
  const [boot, setBoot] = useState(null) // keys, defaults, path, version
  const [settings, setSettings] = useState(null)
  const [report, setReport] = useState(null)
  const [paused, setPaused] = useState(false)
  const [autostart, setAutostart] = useState(false)
  const [chosenPage, setPage] = useState(() => {
    const h = window.location.hash.slice(1)
    return PAGES.some((p) => p.id === h) ? h : 'windows'
  })
  const page = locked && chosenPage !== "about" ? "license" : chosenPage
  const [searchOpen, setSearchOpen] = useState(floating || location.hash === '#command')
  const [privacy, setPrivacy] = useState(() => readLocal('privacy') === 'true')
  const section = navigation.find(([id,,,tabs]) => (tabs ?? [id]).includes(page)) ?? navigation[0]
  const navigate = id => { if (PAGES.some(p => p.id === id)) setPage(id) }
  const [revision, setRevision] = useState(0)
  const [previousLook, setPreviousLook] = useState(null)
  const content = useRef(null)
  const savedSettings = useRef(null)
  const currentSettings = useRef(null)
  const writing = useRef(false)
  const pending = useRef(null)
  const [error, setError] = useState(null)
  const [status, setStatus] = useState('')
  const timer = useRef(null)

  useEffect(() => {
    api.getState()
      .then((s) => {
        savedSettings.current = currentSettings.current = s.settings
        setLicense(current => current ?? s.license)
        setBoot(s)
        setSettings(s.settings)
        setReport(s.report)
        setPaused(s.report.paused)
        setAutostart(s.autostart)
      })
      .catch((e) => setError(String(e)))
    const offs = [
      api.onPausedChanged(setPaused),
      api.onLicense(setLicense),
      api.onOpenPage(p => {
        if (floating) return
        if (p === 'command') { if (!document.querySelector('dialog[open]')) setSearchOpen(true) }
        else { setSearchOpen(false); navigate(p) }
      }),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useEffect(() => {
    const keys = event => {
      if (floating || !event.ctrlKey || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (!event.repeat && !document.querySelector('dialog[open]:not(.quick-find)')) setSearchOpen(open => !open)
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  useEffect(() => { content.current?.scrollTo({ top: 0, behavior: 'instant' }) }, [page])

  // Send one request at a time. Older replies must never roll back a slider
  // or switch the user changed while a previous operation was pending.
  async function flush() {
    if (writing.current) return
    writing.current = true
    try {
      while (pending.current) {
        const next = pending.current
        pending.current = null
        setStatus('Applying…')
        try {
          const res = await api.applySettings(next)
          savedSettings.current = res.settings
          setReport(res.report)
          if (currentSettings.current === next) {
            currentSettings.current = res.settings
            setSettings(res.settings)
            setError(null)
            setStatus('Saved')
          }
        } catch (e) {
          if (currentSettings.current === next) {
            currentSettings.current = savedSettings.current
            setSettings(savedSettings.current)
            setError(String(e))
            setStatus('')
          }
        }
      }
    } finally { writing.current = false }
  }
  function update(patch, { now = false } = {}) {
    const next = { ...currentSettings.current, ...patch }
    currentSettings.current = next
    setSettings(next)
    clearTimeout(timer.current)
    pending.current = null
    if (now) { pending.current = next; flush() }
    else timer.current = setTimeout(() => { pending.current = next; flush() }, 150)
  }

  // Your Windows accent colour, unless turned off on the Look page.
  useEffect(() => {
    const root = document.documentElement.style
    const c = boot?.systemAccent
    if (c && /^#[0-9a-f]{6}$/i.test(c) && settings?.useSystemAccent !== false) {
      const [r, g, b] = c.slice(1).match(/../g).map(part => {
        const v = parseInt(part, 16) / 255
        return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
      })
      root.setProperty('--accent-ink', .2126 * r + .7152 * g + .0722 * b > .179 ? '#000' : '#fff')
      root.setProperty('--accent', c)
      root.setProperty('--accent-soft', `color-mix(in srgb, ${c} 20%, transparent)`)
    } else {
      root.removeProperty('--accent-ink')
      root.removeProperty('--accent')
      root.removeProperty('--accent-soft')
    }
  }, [boot?.systemAccent, settings?.useSystemAccent])

  const ready = Boolean(settings && report && boot)
  // Show the window only once the first real frame is painted: no white
  // flash and no half-drawn page.
  useEffect(() => {
    if (!ready && !error) return
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(showWindow) })
    return () => cancelAnimationFrame(frame)
  }, [ready, Boolean(error && !ready)])

  if (error && !settings) {
    return <div className="fatal"><h1>Strider</h1><p>{error}</p></div>
  }
  if (!ready) {
    return <Skeleton />
  }

  if (floating && locked) return <button className="btn" onClick={() => api.finishBar("license")}>Activate Strider</button>
  if (floating) return <div className="floating-bar"><QuickFind pages={PAGES} enabled={!paused}
    privacy={privacy} navigate={p => api.finishBar(p)} onClose={() => api.finishBar()} onChange={() => {}} standalone/></div>
  const shortcut = id => report.hotkeys.find(k => k.action === id)?.combo || 'Set shortcut'
  return (
    <MotionConfig transition={SPRING} reducedMotion="user">
    <div className={'shell' + (rail ? ' compact-nav' : '') + (expanded && narrow ? ' flyout' : '')}
      onKeyDown={e => { if (e.key === 'Escape' && expanded) { e.preventDefault(); setExpanded(false) } }}>
      {expanded && narrow && <button className="dismiss-rail" aria-label="Dismiss sidebar" onClick={() => setExpanded(false)}/>}
      <nav className="side" aria-label="Strider settings" onClick={e => {
        if (narrow && e.target.closest('.nav,.find-trigger')) setExpanded(false)
      }}>
        <div className="desk-buttons">
          <button className="btn icon" aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} title={rail ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!rail} onClick={() => narrow ? setExpanded(!expanded) : setCollapsed(!collapsed)}>
            <PanelLeft aria-hidden/>
          </button>
          <FullScreen onError={setError}/>
        </div>
        <div className="brand">
          <StripMark />
          <div>
            <div className="brand-name">Strider</div>
            <div className="brand-sub">
              <span className={`dot ${paused ? 'off' : ''}`} aria-hidden />
              {paused ? 'Paused' : 'Tiling active'}
            </div>
          </div>
        </div>
        <button disabled={locked} className="search find-trigger" aria-label={rail ? "Search" : undefined} title="Search (Ctrl+K)" aria-keyshortcuts="Control+k" onClick={() => setSearchOpen(true)}>
          <Search size={15} aria-hidden/> Search <kbd aria-hidden>Ctrl K</kbd>
        </button>
        {navigation.map(([id,label,Icon],i) => (
          <div key={id} style={{display:'contents'}}>
            {(i === 0 || i === 3) && <div className="nav-group">{i === 0 ? 'Workspace' : 'Preferences'}</div>}
            <button disabled={locked && id !== "general"} aria-label={label} title={rail ? label : undefined} className={'nav ' + (section[0] === id ? 'on' : '')} onClick={() => setPage(id)} aria-current={section[0] === id ? 'page' : undefined}>
              {section[0] === id && <motion.span layoutId="nav-pill" className="nav-pill" aria-hidden />}
              <span className="nav-tile" data-icon={id}><Icon strokeWidth={1.8} aria-hidden /></span>
              <span className="nav-label">{label}</span>
            </button>
          </div>
        ))}
        <div className="side-foot">
          <Clock/>
          <button className="quiet license-link" onClick={() => setPage('license')}>{licenseText(license)}</button>
          {!isTauri && <div className="preview-tag">Sample windows</div>}
          <div className="side-version">Strider {boot.version.split(' ')[0]}</div>
          <div className={`save-status ${error ? 'bad' : ''}`} role="status">{error ?? status}</div>
        </div>
      </nav>

      <main className="content" ref={content} inert={narrow && expanded}>
        {/* Like macOS System Settings: the old page goes at once and the new
            one eases in. (An exit fade held the next page back for up to a
            second after the long Hotkeys page.) */}
        <motion.div
          key={page}
          className="page" data-view={page}
          initial={reduced ? false : { opacity: .78, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .17, ease: [.2,.75,.25,1] }}
        >
        {section[3] && <div className="section-switch">
          <h1>{section[1]}</h1><div className="subnav" role="group" aria-label={section[1]}>
          {section[3].map(id => <button key={id} disabled={locked && id === "general"} aria-pressed={page === id} onClick={() => setPage(id)}>{page === id && <motion.span className="tab-surface" aria-hidden layoutId="settings-tab" />}<span>{PAGES.find(p => p.id === id).label}</span></button>)}
          </div>
        </div>}
        {locked && page !== 'license' && <div className="banner">Tiling paused. <button className="quiet" onClick={() => setPage('license')}>{licenseText(license)} · Open licence</button></div>}
        {page === 'license' && <Licence status={license} onChange={setLicense} />}
        {page === 'workspaces' && <SavedLayouts paused={paused} privacy={privacy} setStatus={setStatus}
          shortcut={shortcut('start-workspace')} onApplied={() => setRevision(n => n+1)}/>}
        {page === 'general' && (
          <General
            settings={settings}
            update={update}
            paused={paused}
            previousLook={previousLook} setPreviousLook={setPreviousLook}
            locked={locked}
            timed={async minutes => {
              try { setPaused(await api.pauseFor(minutes)) } catch (e) { setError(String(e)) }
            }}
            onPause={async (p) => {
              try { setPaused(await api.setPaused(p)) } catch (e) { setError(String(e)) }
            }}
            autostart={autostart}
            onAutostart={async (on) => {
              try { setAutostart(await api.setAutostart(on)) } catch (e) { setError(String(e)) }
            }}
          />
        )}
        {page === 'windows' && <Windows privacy={privacy} togglePrivacy={() => {
          setPrivacy(!privacy)
          if (!saveLocal('privacy', !privacy)) setStatus('Could not save title visibility')
        }} navigate={navigate} revision={revision} paused={paused} settings={settings} update={update} setStatus={setStatus} />}
        {page === 'look' && <Look settings={settings} update={update} systemAccent={boot.systemAccent} />}
        {page === 'hotkeys' && <Hotkeys report={report} keys={boot.keys} update={update} settings={settings} capsKeys={boot.capsKeys} defaults={boot.defaults} />}
        {page === 'zones' && <Zones settings={settings} update={update} />}
        {page === 'rules' && <Rules settings={settings} update={update} privacy={privacy} report={report} />}
        {page === 'displays' && <Displays settings={settings} report={report} update={update} />}
        {page === 'about' && <About boot={boot} report={report} setStatus={setStatus} />}
        </motion.div>
        {!locked && boot.showTour && !settings.tourDone && (
          <Tour paused={paused} onDone={() => { update({ tourDone: true }, { now: true }); setPage('windows') }} />
        )}
      </main>
      {!locked && searchOpen && !(!locked && boot.showTour && !settings.tourDone) && <QuickFind privacy={privacy} pages={PAGES} enabled={!paused}
        navigate={setPage} onClose={() => setSearchOpen(false)} onChange={result => {
          setRevision(n => n + 1)
          if (result) setStatus(result)
        }}/>}
    </div>
    </MotionConfig>
  )
}

/** Let new users try the strip and Bento on the windows already open. */
function Tour({ paused, onDone }) {
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [undoTarget, setUndoTarget] = useState(null)
  const dialog = useRef(null)
  const title = useRef(null)
  const copy = [
    ['Slide to the next window', 'Open two windows on the same display. Scroll right to bring the next one into view at its current width.'],
    ['Fit everything on one screen', 'Switch to Bento Grid to see the windows on this display together.'],
    ['Save a layout you can come back to', 'Name the arrangement and choose it from Saved layouts in the tray any time these windows are open.'],
  ]

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => { title.current?.focus() }, [step])

  async function act(op) {
    setBusy(true)
    setNotice('')
    try {
      if (paused) throw new Error('Resume tiling from the tray first.')
      if (op === 'save') {
        const label = name.trim()
        if ((await api.layoutsList()).some(layout => layoutKey(layout.name) === layoutKey(label))) {
          throw new Error('That layout name is already saved. Choose another.')
        }
        await api.layoutSave(label)
        onDone()
        return
      }

      const strips = await api.getStrips()
      const active = strips.find(strip => strip.primary && strip.columns.length >= 2)
        ?? strips.find(strip => strip.columns.length >= 2)
      if (!active && op !== 'undo') throw new Error('Open two windows on the same display and try again.')
      const column = op === 'focus'
        ? (active.focused + 1) % active.columns.length
        : active?.focused
      const windows = active?.columns[column]?.windows
      const target = op === 'undo' ? undoTarget : (windows?.find(window => window.active) ?? windows?.[0])?.id
      if (!target || !(await api.windowOp(target, op))) throw new Error('Strider could not arrange that window. Try again with your windows open.')
      if (op === 'undo') {
        setUndoTarget(null)
        setStep(1)
      } else {
        if (op === 'bento') setUndoTarget(target)
        setStep(step + 1)
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="tour-dialog" aria-labelledby="tour-title" onCancel={event => {
      event.preventDefault()
      if (!busy) onDone()
    }}>
      <motion.div className="tour-card" key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <p className="tour-step">Step {step + 1} of {copy.length}</p>
        <h2 id="tour-title" className="tour-title" ref={title} tabIndex={-1}>{copy[step][0]}</h2>
        <p className="tour-body">{copy[step][1]}</p>
        {step === 2 && <div className="tour-name">
          <label htmlFor="tour-layout-name">Layout name</label>
          <input id="tour-layout-name" className="layout-name" list="tour-layout-ideas" maxLength={40}
            value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Coding" />
          <datalist id="tour-layout-ideas"><option value="Coding" /><option value="Meetings" /><option value="Focus" /></datalist>
        </div>}
        {notice && <p className="form-error-row" role="alert">{notice}</p>}
        <div className="btn-row tour-actions">
          <button type="button" className="btn" onClick={onDone} disabled={busy}>Skip tour</button>
          {undoTarget && <button type="button" className="btn" disabled={busy} onClick={() => act('undo')}>Undo Bento</button>}
          <button type="button" className="btn primary" disabled={busy || (step === 2 && !name.trim())}
            onClick={() => act(['focus', 'bento', 'save'][step])}>
            {busy ? 'Working…' : ['Scroll right', 'Switch to Bento', 'Save layout'][step]}
          </button>
        </div>
      </motion.div>
    </dialog>
  )
}

function Skeleton() {
  return (
    <div className="shell" aria-busy="true" aria-label="Loading settings">
      <nav className="side" aria-label="Strider settings">
        <div className="sk sk-brand" />
        {PAGES.map((p) => <div key={p.id} className="sk sk-nav" />)}
      </nav>
      <main className="content">
        <div className="sk sk-title" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
      </main>
    </div>
  )
}

function StripMark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="7" width="7" height="18" rx="2" className="mark-dim" />
      <rect x="10" y="4" width="12" height="24" rx="2.5" className="mark-on" />
      <rect x="24" y="7" width="7" height="18" rx="2" className="mark-dim" />
    </svg>
  )
}

function Section({ title, hint, children }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {hint && <p className="hint">{hint}</p>}
      <div className="card">{children}</div>
    </section>
  )
}

function Row({ label, sub, children }) {
  return (
    <div className="row">
      <div className="row-text">
        <div className="row-label">{label}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      <div className="row-control">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="track"><span className="thumb" /></span>
    </label>
  )
}

function Slider({ value, min, max, step = 1, unit, onChange, zeroLabel, label }) {
  return (
    <div className="slider">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="slider-value">{value === 0 && zeroLabel ? zeroLabel : `${value}${unit}`}</span>
    </div>
  )
}

function Segmented({ value, options, onChange }) {
  // The white "thumb" slides between options, like a macOS segmented control.
  const id = useId()
  return (
    <div className="segmented" role="radiogroup" onKeyDown={event => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return
      event.preventDefault()
      const controls = [...event.currentTarget.querySelectorAll('[role="radio"]')]
      const i = controls.indexOf(event.target)
      const step = ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 : (i + step + controls.length) % controls.length
      controls[next]?.focus()
      controls[next]?.click()
    }}>
      {options.map(([v, label]) => (
        <button key={v} role="radio" tabIndex={value === v || (!options.some(([k]) => k === value) && v === options[0][0]) ? 0 : -1} aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {value === v && <motion.span layoutId={`seg-${id}`} className="seg-thumb" aria-hidden />}
          {label}
        </button>
      ))}
    </div>
  )
}

const WIDTHS = [[25, '¼'], [33, '⅓'], [50, '½'], [66, '⅔'], [75, '¾'], [100, 'Full']]

function QuickPair({ strip, refresh, iconOf }) {
  const choices = strip.columns.filter(c => !c.pinned).flatMap(c => c.windows)
  const [pair, setPair] = useState(null)
  const [percent, setPercent] = useState(67)
  const [preset, setPreset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [left, right] = pair ?? choices.slice(0, 2).map(w => w.id)
  const a = choices.find(w => w.id === left)
  const b = choices.find(w => w.id === right)
  const valid = a && b && left !== right
  const target = focusedId(strip)
  function select(a, b) { setPair([a, b]); setNote('') }
  function resize(size, viaPreset = false) { setPreset(viaPreset); setPercent(size); setNote('') }

  async function act(op) {
    if (busy || (op === 'pair' && !valid)) return
    setBusy(true)
    setNote('')
    try {
      const success = op === 'pair' ? await api.pairWindows(left, right, percent) : await api.windowOp(target, op)
      if (success && op === 'pair') {
        setPair([left, right])
        setNote('Paired. Save this setup in Workspaces.')
      } else if (!success) setNote('Check both windows are still tiled and exit Focus mode before pairing.')
      await refresh()
    } catch (e) { setNote(String(e)) }
    finally { setBusy(false) }
  }
  const options = other => choices.map(w => <option key={w.id} value={w.id} disabled={w.id === other}>{w.title || w.exe || 'Window ' + w.id}</option>)
  const available = strip.mode === 'strip' && choices.length >= 2
  return (
    <div className="quick-pair" role="group" aria-label="Quick Pair">
      <div className="actions-heading">
        <strong><Columns2 size={16} aria-hidden/> Quick Pair</strong>
        <div className="btn-row">
          <button className="quiet" disabled={busy || !target} aria-pressed={!!strip.focusing} onClick={() => act('focus-mode')}><Focus size={14} aria-hidden/> {strip.focusing ? 'Exit Focus' : 'Focus'}</button>
          {strip.mode === 'strip' && <button className="quiet" disabled={busy || strip.columns.length < 2} onClick={() => act('bento')}><LayoutGrid size={14} aria-hidden/> Bento</button>}
          <button className="quiet" disabled={busy || !target} onClick={() => act('undo')}><Undo2 size={14} aria-hidden/> Undo</button>
        </div>
      </div>
      {!available ? <p className="small">
        {strip.mode === 'bento' ? 'Bento is active. Undo the grid to pair windows again.' :
          strip.mode === 'zones' ? 'Turn off Zones to pair windows on this display.' :
          'Open two unpinned windows on this display to pair them.'}
      </p> : <>
        <div className="pair-choices">
          <label>Left window<select value={a ? left : ''} onChange={e => select(e.target.value, right)} disabled={busy}>
            {!a && <option value="" disabled>Choose a window</option>}{options(right)}
          </select></label>
          <button className="btn icon" aria-label="Swap windows" title="Swap windows" disabled={busy || !valid} onClick={() => select(right, left)}><ArrowLeftRight aria-hidden/></button>
          <label>Right window<select value={b ? right : ''} onChange={e => select(left, e.target.value)} disabled={busy}>
            {!b && <option value="" disabled>Choose a window</option>}{options(left)}
          </select></label>
        </div>
        {valid && <label className={preset ? "split-preview preset-change" : "split-preview"} style={{ "--split": percent + "%" }}>
          <span className="split-pane">
            <span className="pair-app" key={a.id}><AppIcon exe={a.exe} src={iconOf(a.exe)} /><span>{appName(a.exe)}</span></span>
            <b>{percent}%</b>
          </span>
          <span className="split-pane">
            <span className="pair-app" key={b.id}><AppIcon exe={b.exe} src={iconOf(b.exe)} /><span>{appName(b.exe)}</span></span>
            <b>{100 - percent}%</b>
          </span>
          <input type="range" aria-label="Left window width" min="25" max="75" step="1" value={percent}
            aria-valuetext={percent + '% left, ' + (100 - percent) + '% right'} disabled={busy}
            onChange={e => resize(Number(e.target.value))}/>
        </label>}
        <div className="pair-tools">
          <div className="btn-row">
            {[[67, 'Wide left'], [50, 'Equal'], [33, 'Wide right']].map(([value, label]) => (
              <button key={value} className={'chip ' + (percent === value ? 'on' : '')} aria-pressed={percent === value} disabled={busy}
                onClick={() => resize(value, true)}><i aria-hidden className="ratio-icon" style={{ "--ratio": value + "%" }}/>{label}</button>
            ))}
          </div>
          {valid ? <button className="btn primary" disabled={busy || strip.focusing} onClick={() => act('pair')}>{busy ? 'Pairing…' : 'Pair windows'}</button>
            : <button className="btn" onClick={() => { setPair(null); setNote('') }}>Reset selection</button>}
        </div>
      </>}
      <div className="small" role="status">{available && !valid ? 'A selected window moved or closed. Choose again.' : note}</div>
    </div>
  )
}


/** The live strip: every tiled window, and controls for any one of them. */
function Windows({ privacy, togglePrivacy, navigate, revision, paused, settings, update, setStatus }) {
  const [minis, setMinis] = useState([])
  const [source, setStrips] = useState(null)
  const strips = privacy ? source?.map(s => ({ ...s, columns:s.columns.map((c,i) => ({
    ...c, windows:c.windows.map((w,j) => ({ ...w, title:appName(w.exe) + ' · ' + (i+1) + '.' + (j+1) }))
  })) })) : source
  const [sel, setSel] = useState(null)
  const inspector = useRef(null)
  useEffect(() => {
    if (!sel) return
    const frame = requestAnimationFrame(() => inspector.current?.scrollIntoView({ block:'nearest', behavior:'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [sel])
  const [err, setErr] = useState('')

  const request = useRef(0)
  async function refresh() {
    const id = ++request.current
    try {
      const [next,mini] = await Promise.all([api.getStrips(),api.listMinis()])
      if (id === request.current) setMinis(mini)
      if (id !== request.current) return
      setStrips(next)
      setErr('')
    } catch (e) { if (request.current === id) setErr(String(e)) }
  }
  useEffect(() => {
    if (paused) { setSel(null); setStrips(null); return }
    const visible = () => { if (!document.hidden) refresh() }
    visible()
    const t = setInterval(visible, 1800)
    document.addEventListener('visibilitychange', visible)
    return () => { request.current++; clearInterval(t); document.removeEventListener('visibilitychange', visible) }
  }, [revision, paused])

  const all = (strips ?? []).flatMap((s, si) => s.columns.flatMap((c, ci) => c.windows.map((w) => ({ ...w, si, ci, col: c, strip: s }))))
  const picked = all.find((w) => w.id === sel) ?? null
  const iconOf = useAppIcons(all)

  async function op(o, value) {
    if (!picked) return
    try {
      const ok = await api.windowOp(picked.id, o, value)
      if (!ok) setStatus('That window isn\'t tiled any more')
      setTimeout(refresh, 260) // after the glide
    } catch (e) { setStatus(String(e)) }
  }
  function addRule(action, value = null) {
    if (!picked?.exe) return
    const rule = { app: picked.exe, action, value }
    update({ rules: [...settings.rules.filter((r) => r.titleContains || r.app.toLowerCase() !== picked.exe.toLowerCase()), rule] }, { now: true })
    setStatus(`Rule added for ${picked.exe}`)
  }
  const rule = picked && settings.rules.find((r) => !r.titleContains && r.app.toLowerCase() === picked.exe.toLowerCase())

  return (
    <>
      <header className="page-head home-head">
        <div><h1>Home</h1>
          <p>{paused ? 'Tiling paused' : !strips ? 'Connecting…' : all.length + (all.length === 1 ? ' window' : ' windows') + ' on ' + strips.length + (strips.length === 1 ? ' display' : ' displays')}</p></div>
        <div className="btn-row">
          <button className="btn icon" title="Hide window titles in Strider" aria-label="Hide window titles" aria-pressed={privacy} onClick={togglePrivacy}><EyeOff aria-hidden/></button>
          <button className="btn" aria-label="Open workspaces" onClick={() => navigate('workspaces')}><Layers size={15} aria-hidden/> Workspaces <ArrowUpRight size={14} aria-hidden/></button>
        </div>
      </header>
      {!paused && minis.length > 0 && <Section title="Mini windows" hint="These stay on top until you return them, pause or quit.">
        {minis.map(([id,exe])=><Row key={id} label={appName(exe)}><button className="btn" onClick={async()=>{
          try { if (!await api.windowOp(id,'mini')) setStatus('Could not return this window')
            await refresh() } catch(e) { setStatus(String(e)) }
        }}>Return to strip</button></Row>)}
      </Section>}
      {privacy && <p className="hint">Window titles hidden in Home, templates and search. Other apps stay visible.</p>}

      {paused && <Section title="Paused"><div className="row empty">Tiling is paused, so no windows are in the strip. Resume in Settings → General.</div></Section>}
      {err && <p className="form-error" role="alert">{err}</p>}

      <div className={'desk-grid' + (paused ? ' empty-desk' : '')}>
      <div className="desktops">
      {!paused && !strips && !err && <p className="hint" role="status">Finding your windows…</p>}
      {!paused && strips && strips.length === 0 && <Section title="Strip"><div className="strip-empty">No displays are being tiled.</div></Section>}
      {!paused && (strips ?? []).map((s, si) => {
        return (
          <section className="section display-section" key={s.display}>
            <div className="card">
              <div className="display-head">
                <Monitor size={15} aria-hidden />
                <span className="display-name">{s.primary ? 'Main display' : s.display.replace('\\\\.\\', '')}</span>
                <span className="mode-pill">{s.mode}</span>
                <span className="small" style={{ marginLeft: 'auto' }}>{s.columns.length} column{s.columns.length === 1 ? '' : 's'}</span>
              </div>
              <QuickPair strip={s} refresh={refresh} iconOf={iconOf} />
              {s.columns.length === 0 ? <div className="strip-empty">No windows here yet.</div> : (
                <motion.div className={'strip-view' + (s.columns.length > 6 ? ' crowded' : '')} layout>
                  {s.columns.map((c, ci) => (
                    <motion.div
                      layout
                      key={c.windows.map((w) => w.id).join('-')}
                      className={`col-view ${s.focused === ci ? 'focused' : ''}`}
                      style={{ flex: `${c.width} 1 0` }}
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                    >
                      <div className="col-meta"><span className="col-index" aria-hidden>{ci + 1}</span>
                        {c.pinned && <Pin aria-label={`Pinned ${c.pinned}`} />}
                        {c.tabbed && <PanelsTopLeft aria-label="Tabs" />}
                        <span>{c.width}%</span>
                      </div>
                      {c.windows.filter((w) => !c.tabbed || w.active).map((w) => (
                        <motion.button
                          layout
                          key={w.id}
                          style={{ "--app-tint": appColor(w.exe) }}
                          className={`tile-view ${sel === w.id ? 'selected' : ''} ${!w.active && c.tabbed ? 'inactive' : ''}`}
                          aria-pressed={sel === w.id}
                          onClick={() => setSel(sel === w.id ? null : w.id)}
                          title={w.title}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.97 }}
                        >
                          <AppIcon exe={w.exe} src={iconOf(w.exe)} />
                          {w.attention && <span className="attn-badge" title="Wants your attention" aria-label="Wants your attention" />}
                          <span className="tile-title">{w.title || '(untitled)'}</span>
                          <span className="tile-exe">{appName(w.exe)}</span>
                        </motion.button>
                      ))}
                    </motion.div>
                  ))}
                </motion.div>
              )}
              <History strip={s} refresh={refresh}/>
            </div>
          </section>
        )
      })}

      {!picked && !paused && all.length > 0 && <p className="hint">Select a window to edit it. Press Ctrl+K to switch apps.</p>}
      </div>
      <div className="home-aside">
      <AnimatePresence mode="popLayout">
        {picked && !paused && (
          <motion.section ref={inspector} className="section selected-window" key="inspector" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
            <div className="actions-heading"><h2>Selected window</h2><button className="quiet" aria-label="Close window controls" onClick={() => setSel(null)}><X size={16} aria-hidden/></button></div>
            <div className="card inspector">
              <div className="insp-head">
                <AppIcon exe={picked.exe} src={iconOf(picked.exe)} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="insp-title">{picked.title || '(untitled)'}</div>
                  <div className="insp-exe">{picked.exe} · column {picked.ci + 1} · {picked.col.width}% wide{picked.col.pinned ? ` · pinned ${picked.col.pinned}` : ''}</div>
                </div>
                <button className="btn" onClick={() => op('mini')}>Mini window</button>
                <button className="btn" onClick={() => op('focus')}><AppWindow aria-hidden /> Bring to front</button>
              </div>
              <Row label="Width" sub="Share of the screen this column takes.">
                <Segmented value={WIDTHS.find(([w]) => Math.abs(w - picked.col.width) <= 1)?.[0] ?? null} options={WIDTHS} onChange={(w) => op('width', w)} />
              </Row>
              <Row label="Position" sub="Move the column along the strip, or keep it at a screen edge while the rest scrolls.">
                <div className="btn-row">
                  <button className="btn icon" title="Move left" aria-label="Move left" onClick={() => op('move-left')}><ArrowLeft aria-hidden /></button>
                  <button className="btn icon" title="Move right" aria-label="Move right" onClick={() => op('move-right')}><ArrowRight aria-hidden /></button>
                  <button className={`btn ${picked.col.pinned === 'left' ? 'on' : ''}`} onClick={() => op('pin-left')}><PanelLeft aria-hidden /> Pin left</button>
                  <button className={`btn ${picked.col.pinned === 'right' ? 'on' : ''}`} onClick={() => op('pin-right')}><PanelRight aria-hidden /> Pin right</button>
                  <button className="btn" onClick={() => op('center')}><AlignCenter aria-hidden /> Center</button>
                </div>
              </Row>
              <Row label="Stack" sub="Share a column with a neighbour, top and bottom or as tabs.">
                <div className="btn-row">
                  <button className="btn" onClick={() => op('stack-left')}><SquareSplitHorizontal aria-hidden /> Into left</button>
                  <button className="btn" onClick={() => op('stack-right')}><Columns2 aria-hidden /> Into right</button>
                  <button className="btn" disabled={picked.col.windows.length < 2} onClick={() => op('pop-out')}><Ungroup aria-hidden /> Pop out</button>
                  <button className={`btn ${picked.col.tabbed ? 'on' : ''}`} disabled={picked.col.windows.length < 2} onClick={() => op('toggle-tabs')}><PanelsTopLeft aria-hidden /> Tabs</button>
                </div>
              </Row>
              <Row label="Full width and displays">
                <div className="btn-row">
                  <button className={`btn ${picked.col.width >= 99 ? 'on' : ''}`} onClick={() => op('toggle-full')}><Maximize2 aria-hidden /> Full width</button>
                  <button className="btn" disabled={(strips ?? []).length < 2} onClick={() => op('next-display')}><MonitorUp aria-hidden /> Next display</button>
                </div>
              </Row>
              <Row label={`Always for ${picked.exe || 'this app'}`} sub={rule ? `Current rule: ${RULE_ACTIONS.find(([a]) => a === rule.action)?.[1] ?? rule.action}${rule.value != null ? ` (${rule.value})` : ''}` : 'Applies to windows of this app that open from now on.'}>
                <div className="btn-row">
                  <button className="btn" onClick={() => addRule('width', picked.col.width)}>Open at {picked.col.width}%</button>
                  <button className="btn" onClick={() => addRule('float')}>Never tile</button>
                  {rule && <button className="btn" onClick={() => update({ rules: settings.rules.filter((r) => r !== rule) }, { now: true })}>Remove rule</button>}
                </div>
              </Row>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      {!paused && <DeskTools items={all} icons={iconOf} navigate={navigate} selected={sel}
        select={id => setSel(sel === id ? null : id)} refresh={refresh} revision={revision}/>}
      </div>
      </div>

    </>
  )
}

/** Save the arrangement on screen under a name, and bring it back later. */
function SavedLayouts({ paused, setStatus, onApplied, privacy, shortcut }) {
  const [pinned, setPinned] = useState(null)
  const [list, setList] = useState([])
  const [stars, setStars] = useState(readFavorites)
  const [name, setName] = useState('')
  const [filter, setFilter] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [notice, setNotice] = useState('')
  const dialog = useRef(null)
  const request = useRef(0)
  async function load() {
    const id = ++request.current
    const [next,pin] = await Promise.all([api.layoutsList(), api.pinnedWorkspace()])
    if (id === request.current) { setList(next); setPinned(pin) }
    return next
  }
  useEffect(() => { load().catch(e => setErr(String(e))) }, [])
  useEffect(() => { if (confirm) dialog.current?.showModal() }, [confirm])

  function favorite(next) {
    try {
      localStorage.setItem('strider.layoutStars', JSON.stringify(next))
      setStars(next)
    } catch { setErr('Could not save favorites on this device.') }
  }
  function show(message) { setNotice(message); setStatus(message) }

  async function run(action, label, approved = false) {
    if (busy || (paused && action !== 'delete')) return
    setErr(''); setNotice(''); setBusy(true)
    try {
      if (action === 'save') {
        const key = layoutKey(label)
        if (!key) throw new Error('Use at least one letter or number in the name.')
        const current = (await load()).find(l => layoutKey(l.name) === key)
        if (current && !approved) { setConfirm({ action, label: current.name }); return }
        const n = await api.layoutSave(current?.name ?? label)
        setName(''); setFilter('')
        show('Saved ' + (current?.name ?? label) + ' · ' + n + (n === 1 ? ' window' : ' windows'))
      } else if (action === 'delete') {
        if (!approved) { setConfirm({ action, label }); return }
        await api.layoutDelete(label)
        saveLocal('extras.'+label,'')
        if (stars.includes(label)) favorite(stars.filter(item => item !== label))
        show('Deleted ' + label)
      } else {
        const n = await api.layoutApply(label)
        show(n ? 'Arranged ' + n + (n === 1 ? ' window' : ' windows') : 'Open an app from this layout first.')
        onApplied()
        return
      }
      await load()
    } catch (e) { setErr(e.message || String(e)) }
    finally { setBusy(false) }
  }
  const filtered = orderedLayouts(list, stars).filter(item => matches(item.name + ' ' + item.apps, filter))
  return (
    <>
    <header className="page-head"><h1>Workspaces</h1>
      <p>Save every display. Pin one setup to <kbd>{shortcut}</kbd>.</p>
    </header>
    <div className="workspace-columns">
    <div className="saved-stack">
    <Section title="Saved layouts" hint="Start opens supported apps. Apply only moves open windows.">
      <form className="row layout-form" onSubmit={e => { e.preventDefault(); if (name.trim()) run('save', name.trim()) }}>
        <input className="layout-name" value={name} onChange={e => setName(e.target.value)} placeholder="Name this layout" aria-label="Layout name" maxLength={40} />
        <button className="btn primary" type="submit" disabled={!name.trim() || busy || paused}>Save current layout</button>
      </form>
      {(list.length > 1 || filter) && <label className="filter-layouts"><Search size={15} aria-hidden/>
        <input type="search" aria-label="Filter saved layouts" placeholder="Filter by name or app" value={filter} onChange={e => setFilter(e.target.value)}/>
        {filter && <button className="quiet" onClick={() => setFilter('')} aria-label="Clear filter"><X size={14} aria-hidden/></button>}
      </label>}
      {err && <div className="row form-error-row" role="alert">{err}</div>}
      {notice && <div className="layout-note" role="status">{notice}</div>}
      {!filtered.length && !err && <div className="row empty">{list.length ? 'No matching layouts.' : 'No saved layouts yet.'}</div>}
      {filtered.map(l => (
        <Row key={l.name} label={l.name} sub={l.windows + (l.windows === 1 ? ' window' : ' windows') + ' · ' + (l.apps || 'No apps') + ' · ' + new Date(l.savedAt * 1000).toLocaleDateString()}>
          <div className="btn-row">
            <WorkspaceAction layout={l.name} paused={paused || busy} shortcut={shortcut} onPin={setPinned} show={show} onApplied={onApplied} pinned={pinned === l.name}/>
            <button className="btn icon star" disabled={busy} aria-label={'Favorite ' + l.name} aria-pressed={stars.includes(l.name)}
              onClick={() => favorite(stars.includes(l.name) ? stars.filter(item => item !== l.name) : [...stars, l.name])}><Star aria-hidden/></button>
            <button className="btn" disabled={paused || busy} onClick={() => run('apply', l.name)}>Apply</button>
            <button className="quiet" disabled={busy} onClick={() => run('delete', l.name)}>Delete</button>
          </div>
        </Row>
      ))}
      {confirm && <dialog className="confirm-layout" ref={dialog} aria-labelledby="confirm-title" onCancel={() => setConfirm(null)}>
        <h2 id="confirm-title">{confirm.action === 'delete' ? 'Delete' : 'Replace'} “{confirm.label}”?</h2>
        <p>{confirm.action === 'delete' ? 'This removes the saved layout. Open windows stay where they are.' : 'Your current window arrangement will replace the saved layout.'}</p>
        <div className="btn-row">
          <button className="btn" autoFocus onClick={() => setConfirm(null)}>Cancel</button>
          <button className="btn primary" disabled={busy || (paused && confirm.action === 'save')}
            onClick={() => { setConfirm(null); run(confirm.action, confirm.label, true) }}>
            {confirm.action === 'delete' ? 'Delete layout' : 'Replace layout'}
          </button>
        </div>
      </dialog>}
    </Section>
    <ShareLayouts list={list} paused={paused || busy} refresh={load}/>
    </div>
    <Templates paused={paused || busy} privacy={privacy} onApplied={label => {
      setName(label); show('Split applied. Save the current layout to keep it.'); onApplied()
    }}/>
    </div>
    </>
  )
}


function General({ locked, timed, settings, update, previousLook, setPreviousLook, paused, onPause, autostart, onAutostart }) {
  const [newPreset, setNewPreset] = useState('')
  const [backup, setBackup] = useState(() => readLocal('backup'))
  const [backupMessage, setBackupMessage] = useState('')
  const [restore, setRestore] = useState(false)
  function storeBackup() {
    const data = JSON.stringify({ settings, time: Date.now() })
    if (!saveLocal('backup', data)) { setBackupMessage('Backup unavailable on this PC.'); return }
    setRestore(false); setBackup(data); setBackupMessage('Settings backed up on this PC.')
  }
  function restoreBackup() {
    try {
      const previous = JSON.parse(backup).settings
      const patch = {}
      for (const [key, value] of Object.entries(settings)) {
        if (['autostartInitialized','tourDone','hintShown'].includes(key)) continue
        if (Object.hasOwn(previous,key) && typeof previous[key] === typeof value && Array.isArray(previous[key]) === Array.isArray(value)) patch[key] = previous[key]
      }
      if (!Object.keys(patch).length) throw Error()
      setRestore(false); setPreviousLook(null); update(patch, { now:true })
      setBackupMessage('Check the save status before closing.')
    } catch { setBackupMessage('Backup unreadable. Create a new backup.'); setRestore(false) }
  }
  const presets = settings.widthPresets
  return (
    <>


      <section className="section">
        <div className="actions-heading"><h2>Workspace presets</h2>
          {previousLook && <button className="quiet" onClick={() => {
            update(previousLook, { now: true }); setPreviousLook(null)
          }}><Undo2 size={14} aria-hidden/> Restore previous look</button>}
        </div>
        <div className="profile-grid">
          {profiles.map((profile, index) => {
            const Icon = [PanelTop, BookOpen, Scan][index]
            return <button key={profile.name} aria-pressed={profile.name === activeProfile(settings)}
              onClick={() => {
                if (profile.name === activeProfile(settings)) return
                setPreviousLook(prev => prev ?? appearance(settings))
                update(profile.patch, { now: true })
              }}>
              <Icon size={18} aria-hidden/><strong>{profile.name}</strong><small>{profile.detail}</small>
            </button>
          })}
        </div>
        <p className="small preset-help">Changes spacing, dimming, borders, the indicator and motion. Restore your previous look before closing settings.</p>
      </section>
      <CustomLooks settings={settings} update={update} savePrevious={setPreviousLook}/>
      <Section title="Settings backup">
        <Row label={restore ? 'Replace current preferences?' : 'Local snapshot'} sub="Includes shortcuts, rules and appearance. Excludes saved layouts and startup switch.">
          <div className="btn-row">
          {restore ? <>
            <button className="btn" onClick={() => setRestore(false)}>Cancel</button>
            <button className="btn primary" onClick={restoreBackup}>Confirm restore</button>
          </> : <>
            <button className="btn" onClick={storeBackup}>{backup ? 'Update backup' : 'Back up'}</button>
            <button className="btn" disabled={!backup} onClick={() => setRestore(true)}>Restore</button>
          </>}
          </div>
        </Row>
        {backupMessage && <div role="status" className="layout-note">{backupMessage}</div>}
      </Section>
      <Section title="Startup">
        <Row label="Quit Strider" sub="Restore your windows and exit the tray. Closing Settings alone keeps tiling active.">
          <button className="btn" disabled={!isTauri} onClick={() => api.quit().catch(e => setBackupMessage(String(e)))}>Quit Strider</button>
        </Row>
        <Row label="Start Strider with Windows" sub="Opt in to start Strider in the tray when you sign in.">
          <Toggle checked={autostart} onChange={onAutostart} label="Start with Windows" />
        </Row>
      </Section>

      <Section title="Tiling">
        {!locked && <Row label="Pause tiling" sub="Puts every window back where it was until you resume.">
          <Toggle checked={paused} onChange={onPause} label="Pause tiling" />
        </Row>}
        {!locked && <Row label="Pause for a meeting" sub="Tiling resumes automatically. Resume early with the switch above.">
          <div className="btn-row">{[15,30,60].map(n => <button className="btn" disabled={paused} key={n} onClick={() => timed(n)}>{n} min</button>)}</div>
        </Row>}
        <Row label="Pause during calls and slides" sub="Looks for common English Zoom, Teams, Meet and PowerPoint presentation titles on this PC. Resume manually to skip the current meeting.">
          <Toggle checked={!!settings.autoMeetings} onChange={autoMeetings => update({autoMeetings}, {now:true})} label="Pause during calls and slides" />
        </Row>
        <Row label="Restore my layout" sub="Column order, widths, stacks and tabs come back after a restart.">
          <Toggle checked={settings.restoreSession} onChange={(v) => update({ restoreSession: v }, { now: true })} label="Restore layout" />
        </Row>
      </Section>

      <Section title="Layout">
        <Row label="Gap between windows" sub="0 puts windows edge to edge.">
          <Slider label="Gap between windows" value={settings.innerGap} min={0} max={40} unit=" px" onChange={(v) => update({ innerGap: v })} />
        </Row>
        <Row label="Gap at screen edges">
          <Slider label="Gap at screen edges" value={settings.outerGap} min={0} max={40} unit=" px" onChange={(v) => update({ outerGap: v })} />
        </Row>
        <Row label="Focused window goes" sub="Edge scrolls as little as possible. Center always puts it in the middle.">
          <Segmented value={settings.align} options={[['edge', 'Nearest edge'], ['center', 'Center']]} onChange={(v) => update({ align: v }, { now: true })} />
        </Row>
        <Row label="Keep original height" sub="Windows keep the height they opened with, aligned to the top, instead of filling the screen top to bottom.">
          <Toggle checked={settings.keepOriginalHeight} onChange={(v) => update({ keepOriginalHeight: v }, { now: true })} label="Keep original height" />
        </Row>
        <Row label="Scroll the strip with Ctrl+Alt + wheel" sub="Hold Ctrl+Alt and turn the mouse wheel or swipe two fingers on the touchpad; it snaps to the nearest window when you stop.">
          <Toggle checked={settings.scrollPan} onChange={(v) => update({ scrollPan: v }, { now: true })} label="Scroll to pan" />
        </Row>
      </Section>

      <Touchpad settings={settings} update={update} />

      <Section title="Width presets" hint="Cycle width steps through these. Add your own or remove any.">
        <div className="row presets">
          <div className="chips">
            {presets.map((p) => (
              <span key={p} className="preset">
                {p}%
                <button aria-label={`Remove ${p}%`} disabled={presets.length <= 1} onClick={() => update({ widthPresets: presets.filter((x) => x !== p) }, { now: true })}>×</button>
              </span>
            ))}
          </div>
          <form className="add-preset" onSubmit={(e) => {
            e.preventDefault()
            const n = parseInt(newPreset, 10)
            if (n >= 5 && n <= 300 && !presets.includes(n)) update({ widthPresets: [...presets, n].sort((a, b) => a - b) }, { now: true })
            setNewPreset('')
          }}>
            <input type="number" min="5" max="300" placeholder="e.g. 40" value={newPreset} onChange={(e) => setNewPreset(e.target.value)} aria-label="New preset percent" />
            <button className="btn" type="submit">Add</button>
          </form>
        </div>
        <Row label="Extra-wide widths" sub="Also adds 150 % and 200 %: windows wider than the screen.">
          <Toggle checked={settings.widePresets} onChange={(v) => update({ widePresets: v }, { now: true })} label="Extra-wide widths" />
        </Row>
      </Section>

      <Section title="Animation">
        <Row label="Animation length" sub="How long windows take to glide into place.">
          <Slider label="Animation length" value={settings.animMs} min={0} max={600} step={20} unit=" ms" zeroLabel="Off" onChange={(v) => update({ animMs: v })} />
        </Row>
        <Row label="Method" sub="One at a time is smoother on this PC and never waits on a frozen app.">
          <Segmented value={settings.animMode} options={[['async', 'One at a time'], ['defer', 'All together']]} onChange={(v) => update({ animMode: v }, { now: true })} />
        </Row>
      </Section>
    </>
  )
}

const GESTURES = [
  [3, '←  →', 'Scroll the strip', 'Windows follow your fingers, glide on, and settle on the nearest one.'],
  [3, '↑', 'Overview', 'See every window at once. Swipe down to close it.'],
  [4, '←  →', 'Move window', 'Carry the focused window left or right along the strip.'],
  [4, '↑', 'Bento grid', 'Fit every window on one screen.'],
  [4, '↓', 'Pop out all', 'Put every window back side by side.'],
]

/** Three- and four-finger swipes, with the one-time Windows setup. */
function Touchpad({ settings, update }) {
  const [status, setStatus] = useState(null)
  useEffect(() => { api.touchpadStatus().then(setStatus).catch(() => setStatus({ present: false })) }, [])
  const on = settings.gestures !== false
  return (
    <Section title="Touchpad gestures" hint={status && !status.present ? 'No precision touchpad found on this PC. These swipes need one.' : 'Three- and four-finger swipes on a precision touchpad.'}>
      <Row label="Swipe gestures" sub="Uses the touchpad directly, so swipes work in every app.">
        <Toggle checked={on} onChange={(v) => update({ gestures: v }, { now: true })} label="Swipe gestures" />
      </Row>
      {on && (
        <>
          <Row label="One-time setup: turn off Windows' own swipes" sub="Windows also uses three- and four-finger swipes (switching apps and desktops). Set both to “Nothing” under Three-finger gestures and Four-finger gestures, so the two don't fight.">
            <button className="btn primary" onClick={() => api.openTouchpadSettings().catch(() => {})}>Open touchpad settings</button>
          </Row>
          {GESTURES.map(([n, arrow, what, sub]) => (
            <Row key={`${n}${arrow}`} label={<span className="gesture-label"><span className="fingers" role="img" aria-label={`${n} fingers`}>{Array.from({ length: n }, (_, i) => <i key={i} />)}</span><b className="gesture-arrow">{arrow}</b>{what}</span>} sub={sub} />
          ))}
        </>
      )}
    </Section>
  )
}

function Look({ settings, update, systemAccent }) {
  return (
    <>
      <header className="page-head">
        <h1>Appearance</h1>
        <p>Help your eyes find the window you're working in.</p>
      </header>
      <Section title="Colour">
        <Row label="Use my Windows accent colour" sub={systemAccent ? <>Settings match the colour you picked in Windows (<span className="swatch" style={{ background: systemAccent }} /> {systemAccent}).</> : 'Windows has no accent colour set, so Strider blue is used.'}>
          <Toggle checked={settings.useSystemAccent !== false} onChange={(v) => update({ useSystemAccent: v }, { now: true })} label="Use my Windows accent colour" />
        </Row>
      </Section>
      <Section title="Focus border">
        <Row label="Show a border around the focused window">
          <Toggle checked={settings.focusBorder} onChange={(v) => update({ focusBorder: v }, { now: true })} label="Focus border" />
        </Row>
        <Row label="Colour">
          <input type="color" className="color" value={settings.borderColor} onChange={(e) => update({ borderColor: e.target.value })} aria-label="Border colour" />
        </Row>
        <Row label="Thickness">
          <Slider label="Border thickness" value={settings.borderWidth} min={1} max={12} unit=" px" onChange={(v) => update({ borderWidth: v })} />
        </Row>
      </Section>
      <Section title="Dim inactive windows">
        <Row label="Darken every window except the focused one">
          <Toggle checked={settings.dimInactive} onChange={(v) => update({ dimInactive: v }, { now: true })} label="Dim inactive" />
        </Row>
        <Row label="How dark">
          <Slider label="Dim amount" value={settings.dimAmount} min={5} max={90} step={5} unit=" %" onChange={(v) => update({ dimAmount: v })} />
        </Row>
      </Section>
      <Section title="Strip indicator" hint="A dot island at the bottom of the screen: one dot per window, the focused one stretched. Hover a dot to see its title, click to jump, drag to reorder. Hold Ctrl+Alt to keep it up.">
        <Row label="Show the strip indicator when moving around">
          <Toggle checked={settings.indicator} onChange={(v) => update({ indicator: v }, { now: true })} label="Strip indicator" />
        </Row>
      </Section>
      <IndicatorStyle style={settings.indicatorStyle} onChange={(s) => update({ indicatorStyle: s })} />
    </>
  )
}

function IndicatorStyle({ style, onChange }) {
  const set = (k) => (v) => onChange({ ...style, [k]: v })
  return (
    <Section title="Dot island style" hint="Sizes are at 100 % display scaling; Strider scales them for your screen.">
      <Row label="Dot width"><Slider label="Dot width" value={style.minWidth} min={4} max={40} unit=" px" onChange={set('minWidth')} /></Row>
      <Row label="Focused dot width" sub="The focused window's dot stretches into a pill."><Slider label="Focused dot width" value={style.fullWidth} min={style.minWidth} max={120} unit=" px" onChange={set('fullWidth')} /></Row>
      <Row label="Dot height"><Slider label="Dot height" value={style.height} min={4} max={30} unit=" px" onChange={set('height')} /></Row>
      <Row label="Space between dots"><Slider label="Dot spacing" value={style.spacing} min={0} max={30} unit=" px" onChange={set('spacing')} /></Row>
      <Row label="Dot corner radius"><Slider label="Dot corner radius" value={style.blockRadius} min={0} max={30} unit=" px" onChange={set('blockRadius')} /></Row>
      <Row label="Island corner radius"><Slider label="Island corner radius" value={style.backgroundRadius} min={0} max={40} unit=" px" onChange={set('backgroundRadius')} /></Row>
      <Row label="Island colour"><input type="color" className="color" value={style.backgroundColor} onChange={(e) => set('backgroundColor')(e.target.value)} aria-label="Indicator background colour" /></Row>
      <Row label="Dot colour" sub="The focused dot uses the focus border colour."><input type="color" className="color" value={style.blockColor} onChange={(e) => set('blockColor')(e.target.value)} aria-label="Indicator block colour" /></Row>
    </Section>
  )
}


function parseCombo(s) {
  const parts = (s || '').split('+')
  return { mods: new Set(parts.slice(0, -1)), key: parts[parts.length - 1] || '' }
}

function formatCombo(mods, key) {
  return [...MODS.filter((m) => mods.has(m)), key].join('+')
}

// Keymap presets (Ctrl+Alt is the "Mod" key: Windows keeps Win+H/J/K/L).
const VIM_KEYS = {
  'focus-left': 'Ctrl+Alt+H', 'focus-down': 'Ctrl+Alt+J', 'focus-up': 'Ctrl+Alt+K', 'focus-right': 'Ctrl+Alt+L',
  'move-left': 'Ctrl+Alt+Shift+H', 'move-down': 'Ctrl+Alt+Shift+J', 'move-up': 'Ctrl+Alt+Shift+K', 'move-right': 'Ctrl+Alt+Shift+L',
  'jump-search': 'Ctrl+Alt+S',
}
const KEY_PRESETS = [
  { id: 'default', name: 'Default', sub: 'Arrows to move around, the shortcuts Strider ships with.', keys: null },
  { id: 'vim', name: 'Vim', sub: 'H J K L to focus, Shift to move. Search moves to S.', keys: VIM_KEYS },
  { id: 'niri', name: 'niri-style', sub: 'Vim keys, plus [ and ] to stack into the neighbour column, R width, F full.', keys: { ...VIM_KEYS, 'stack-left': 'Ctrl+Alt+[', 'stack-right': 'Ctrl+Alt+]', 'width-up': 'Ctrl+Alt+R', 'toggle-full': 'Ctrl+Alt+F' } },
  { id: 'paperwm', name: 'PaperWM-style', sub: 'Comma and period to focus, Shift to move, R width, C centre.', keys: { 'focus-left': 'Ctrl+Alt+,', 'focus-right': 'Ctrl+Alt+.', 'move-left': 'Ctrl+Alt+Shift+,', 'move-right': 'Ctrl+Alt+Shift+.', 'width-up': 'Ctrl+Alt+R', 'center': 'Ctrl+Alt+C' } },
]

function Hotkeys({ report, keys, update, settings, capsKeys = [], defaults = {} }) {
  // The combos active right now; editing one row sends all of them.
  const active = Object.fromEntries(report.hotkeys.filter((h) => h.combo).map((h) => [h.action, h.combo]))
  const [filter, setFilter] = useState('')
  const shown = report.hotkeys.filter(h => matches([h.label,h.action,h.combo,h.requested].join(' '),filter))
  const capsOn = settings.capsLayer !== false

  function change(action, combo) {
    update({ hotkeys: { ...active, [action]: combo } }, { now: true })
  }

  return (
    <>
      <header className="page-head">
        <h1>Shortcuts</h1>
        <p>Find a command or change a key combination.</p>
      </header>
      <label className="filter-layouts command-filter"><Search size={15} aria-hidden/>
        <input type="search" value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter shortcuts" placeholder="Find a command or key…"/>
      </label>
      {!filter && <>
      <Section title="CapsLock shortcuts" hint="Hold CapsLock to see this list. Shift+CapsLock still toggles capitals.">
        <Row label="Use CapsLock as the Strider key" sub="Off: CapsLock works as it always did, and only the Ctrl+Alt shortcuts below work.">
          <Toggle checked={capsOn} onChange={(v) => update({ capsLayer: v }, { now: true })} label="CapsLock as the Strider key" />
        </Row>
        {capsOn && (
          <div className="caps-grid">
            {capsKeys.filter(([k]) => !/^[2-9]$/.test(k)).map(([k, what]) => (
              <div className="caps-item" key={k}>
                <span className="caps-combo"><kbd>CapsLock</kbd><kbd>{k === '1' ? '1–9' : k}</kbd></span>
                <span className="caps-what">{k === '1' ? 'jump to window 1–9' : what}</span>
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Presets" hint="Choose a familiar set of keyboard bindings.">
        <div className="preset-grid">
          {KEY_PRESETS.map((p) => (
            <button key={p.id} className="preset-card" onClick={() => {
              const map = p.keys ? { ...defaults, ...p.keys } : {}
              update({ hotkeys: map }, { now: true })
            }}>
              <span className="preset-name">{p.name}</span>
              <span className="preset-sub">{p.sub}</span>
            </button>
          ))}
        </div>
      </Section>
      </>}
      <h2 className="sub-head">Ctrl+Alt shortcuts</h2>
      <section className="section">
        <div className="card">
          {!shown.length && <div role="status" className="row empty">No matching shortcuts.</div>}
          {shown.map((h) => {
            const value = parseCombo(h.ok ? h.combo : h.requested)
            const needsMod = !['Ctrl', 'Win', 'Alt'].some((m) => value.mods.has(m))
            return (
              <div className="row hk" key={h.action} data-action={h.action}>
                <div className="row-text">
                  <div className="row-label cap">{h.label}</div>
                  <Badge h={h} />
                </div>
                <div className="row-control hk-edit">
                  {MODS.map((m) => (
                    <button
                      key={m}
                      className={`chip ${value.mods.has(m) ? 'on' : ''}`}
                      aria-pressed={value.mods.has(m)}
                      onClick={() => {
                        const mods = new Set(value.mods)
                        mods.has(m) ? mods.delete(m) : mods.add(m)
                        if (['Ctrl', 'Win', 'Alt'].some((x) => mods.has(x))) change(h.action, formatCombo(mods, value.key))
                      }}
                    >{m}</button>
                  ))}
                  <span className="plus">+</span>
                  <select value={value.key} onChange={(e) => change(h.action, formatCombo(value.mods, e.target.value))} aria-label={`Key for ${h.label}`}>
                    {keys.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  {needsMod && <span className="warn">needs Ctrl, Win or Alt</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div className="actions">
          <button className="btn" onClick={() => update({ hotkeys: {} }, { now: true })}>Reset to defaults</button>
        </div>
      </section>
    </>
  )
}

function Badge({ h }) {
  if (!h.ok) return <div className="badge bad">{h.note || 'Taken by Windows or another app'}</div>
  if (h.note) return <div className="badge warn">Active · {h.note}</div>
  return <div className="badge good">Active</div>
}

const RULE_ACTIONS = [
  ['float', 'Always float'],
  ['tile', 'Always tile'],
  ['width', 'Open at width (%)'],
  ['adaptive', 'Adaptive width'],
  ['slot', 'Fixed spot on the strip (#)'],
  ['pin-left', 'Pin to left edge'],
  ['pin-right', 'Pin to right edge'],
]

// ---- Zones (FancyZones-style) -------------------------------------------

/** Zones of a layout id, in fractions, mirroring crates/layout/src/zones.rs. */
function zonesOf(id) {
  const even = (n, horizontal) => Array.from({ length: n }, (_, i) =>
    horizontal ? [i / n, 0, 1 / n, 1] : [0, i / n, 1, 1 / n])
  if (id === 'priority') return [[0, 0, 0.25, 1], [0.25, 0, 0.5, 1], [0.75, 0, 0.25, 1]]
  if (id === 'main-side') return [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]]
  let m = /^columns-(\d)$/.exec(id)
  if (m) return even(Number(m[1]), true)
  m = /^rows-(\d)$/.exec(id)
  if (m) return even(Number(m[1]), false)
  m = /^grid-(\d)x(\d)$/.exec(id)
  if (m) {
    const [r, c] = [Number(m[1]), Number(m[2])]
    const out = []
    for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) out.push([x / c, y / r, 1 / c, 1 / r])
    return out
  }
  return []
}

const ZONE_LAYOUTS = [
  ['priority', 'Priority', 'Wide centre, a narrow zone each side'],
  ['main-side', 'Main + side', 'One big zone, two stacked beside it'],
  ['columns-3', '3 columns', 'Three equal columns'],
  ['columns-2', '2 columns', 'Two equal halves'],
  ['grid-2x2', '2 x 2 grid', 'Four equal quarters'],
  ['rows-2', '2 rows', 'Top and bottom halves'],
]

function ZonePreview({ id, big = false }) {
  return (
    <div className={`zprev ${big ? 'big' : ''}`} aria-hidden>
      {zonesOf(id).map(([x, y, w, h], i) => (
        <span key={i} className="zcell" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}>
          <b>{i + 1}</b>
        </span>
      ))}
    </div>
  )
}

function Zones({ settings, update }) {
  const current = settings.zoneLayout || 'priority'
  const grid = /^grid-(\d)x(\d)$/.exec(current)
  const [rows, cols] = grid ? [Number(grid[1]), Number(grid[2])] : [2, 3]
  const isCustom = !ZONE_LAYOUTS.some(([id]) => id === current)
  const pick = (id) => update({ zoneLayout: id }, { now: true })
  return (
    <>
      <header className="page-head">
        <h1>Layouts</h1>
        <p>Press Ctrl+Alt+Z to use zones on the active display.</p>
      </header>

      <Section title="Layout" hint="Used when you turn zones on. Ctrl+Alt+Shift+Z cycles through these while zones are on.">
        <div className="zgrid" role="radiogroup" aria-label="Zone layout">
          {ZONE_LAYOUTS.map(([id, name, sub]) => (
            <button key={id} type="button" role="radio" aria-checked={current === id}
              className={`zcard ${current === id ? 'on' : ''}`} onClick={() => pick(id)}>
              <ZonePreview id={id} />
              <span className="zname">{name}</span>
              <span className="zsub">{sub}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Custom grid" hint="Any grid up to 6 x 6. Picking it here makes it the layout above.">
        <Row label="Rows">
          <Slider label="Grid rows" value={rows} min={1} max={6} unit="" onChange={(r) => pick(`grid-${r}x${cols}`)} />
        </Row>
        <Row label="Columns">
          <Slider label="Grid columns" value={cols} min={1} max={6} unit="" onChange={(c) => pick(`grid-${rows}x${c}`)} />
        </Row>
        <Row label={isCustom ? 'In use' : 'Preview'} sub={isCustom ? `Zones use a ${rows} x ${cols} grid.` : 'Move a slider to use this grid.'}>
          <ZonePreview id={`grid-${rows}x${cols}`} />
        </Row>
      </Section>

      <Section title="Smart Snap" hint="Drop in a gap to snap to the nearest zone.">
        <Row label="Hold Shift while dragging to pick a zone" sub="On: drag normally and hold Shift to see the zones and drop into one. Off: the zones show on every drag.">
          <Toggle checked={settings.zoneSnapShift !== false} onChange={(v) => update({ zoneSnapShift: v }, { now: true })} label="Hold Shift to pick a zone" />
        </Row>
      </Section>

      <Section title="Keys in zone mode">
        <Row label="Ctrl+Alt+Z" sub="Zones on or off for the display you're on" />
        <Row label="Ctrl+Alt+Shift+Z" sub="Next zone layout" />
        <Row label="Ctrl+Alt+Left / Right" sub="Focus the window in the zone to the left / right" />
        <Row label="Ctrl+Alt+Shift+Left / Right" sub="Move the window to the previous / next zone" />
        <Row label="Ctrl+Alt+Up / Down" sub="Switch between windows sharing a zone" />
      </Section>
    </>
  )
}

function WorkspaceLinks({ settings, update, displayKey }) {
  const dock = displayKey !== undefined
  const field = dock ? 'displayWorkspaces' : 'appWorkspaces'
  const mapped = settings[field] || {}
  const [layouts, setLayouts] = useState([])
  const [app, setApp] = useState('')
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const key = dock ? displayKey : app.trim().toLowerCase()
  useEffect(() => {
    let live = true
    api.layoutsList().then(rows => {
      if (live) setLayouts(rows)
    }).catch(() => live && setNotice('Could not load workspaces. Reopen this page to retry.'))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [])
  const validApp = key.length <= 255 && /^[^/:\\]+\.exe$/i.test(key)
  function save(event) {
    event.preventDefault()
    if (!key || !name || (!dock && !validApp)) return
    if (!mapped[key] && !dock && Object.keys(mapped).length >= 64) {
      setNotice('Remove an app link before adding another.'); return
    }
    update({ [field]: { ...mapped, [key]: name } }, { now: true })
    setName(''); setApp(''); setNotice('')
  }
  function remove(id) {
    const next = { ...mapped }
    delete next[id]
    setNotice('')
    update({ [field]:next }, { now:true })
  }
  return <Section title={dock ? 'When displays reconnect' : 'When an app opens'}
      hint={dock ? 'Match screen position, resolution, scaling and the main display. This choice takes priority over a remembered arrangement.' :
        'When the first window of an app opens, arrange your open windows. Switching apps leaves your layout alone.'}>
    {dock && <Row label="Connected setup" sub={displayKey || 'Refresh to detect displays.'}/>}
    {Object.entries(mapped).map(([id,layout]) => {
      const exists = layouts.some(l => l.name === layout)
      return <Row label={dock && id === key ? 'This setup' : id} key={id}
          sub={layout + (exists || loading ? '' : ' · Workspace missing')}>
        <div className="btn-row">
          <button className="btn" disabled={!exists} aria-label={'Apply now for '+id} onClick={async () => {
            try { const n = await api.layoutApply(layout); setNotice(n ? 'Arranged ' + n + (n===1?' window':' windows') : 'Open a matching app first.') }
            catch(e) { setNotice(String(e)) }
          }}>Apply now</button>
          <button className="quiet" aria-label={'Remove link for '+id} onClick={() => remove(id)}>Remove</button>
        </div>
      </Row>
    })}
    {layouts.length ? <form className="row rule-form auto-link" onSubmit={save}>
      {!dock && <input aria-label="Trigger app" list="open-apps" placeholder="App, e.g. Code.exe" maxLength={255} value={app} onChange={e => setApp(e.target.value)}/>}
      <select aria-label={dock ? 'Display workspace' : 'App workspace'} value={name} onChange={e => setName(e.target.value)}>
        <option value="">Choose workspace</option>
        {layouts.map(l => <option key={l.name} value={l.name}>{l.name}</option>)}
      </select>
      <button className="btn primary" type="submit" disabled={!key || !name || (!dock && !validApp)}>
        {mapped[key] ? 'Update link' : dock ? 'Link displays' : 'Link app'}
      </button>
      {!dock && key && !validApp && <small>Use an app name ending in .exe, without a folder path.</small>}
    </form> : !loading && <Row label="Save a layout in Workspaces first."/>}
    {notice && <p className="rail-note" role="status">{notice}</p>}
  </Section>
}


function Rules({ settings, update, privacy, report }) {
  const [apps, setApps] = useState([])
  const [draft, setDraft] = useState({ app: '', action: 'float', value: 50 })
  useEffect(() => { api.listWindows().then(setApps).catch(() => setApps([])) }, [])
  const exes = [...new Set(apps.map((a) => a.exe))].sort((a, b) => a.localeCompare(b))
  const needsValue = draft.action === 'width' || draft.action === 'slot'
  // One window per app is enough to fetch that app's icon.
  const perApp = exes.map((x) => apps.find((a) => a.exe === x)).filter((a) => a?.id)
  const iconOf = useAppIcons(perApp)

  function add(e) {
    e.preventDefault()
    if (!draft.app.trim()) return
    const rule = { app: draft.app.trim(), titleContains: (draft.titleContains || '').trim(), display: draft.action === 'float' ? '' : draft.display || '', action: draft.action, value: needsValue ? Number(draft.value) : null }
    update({ rules: [...settings.rules.filter((r) => r.app.toLowerCase() !== rule.app.toLowerCase() || (r.titleContains || '').toLowerCase() !== rule.titleContains.toLowerCase()), rule] }, { now: true })
    setDraft({ app: '', action: 'float', value: 50 })
  }

  return (
    <>

      <WorkspaceLinks settings={settings} update={update} />
      <Section title="Your rules">
        {settings.rules.length === 0 && <div className="row empty">No rules yet.</div>}
        {settings.rules.map((r) => (
          <div className="row" key={JSON.stringify([r.app,r.titleContains])} data-rule={r.app}>
            <AppIcon exe={r.app} src={iconOf(r.app)} className="tile-app row-icon" />
            <div className="row-text">
              <div className="row-label mono">{r.app}</div>
              {r.titleContains && <div className="row-sub">{privacy ? 'Title filter' : 'Title includes “' + r.titleContains + '”'}</div>}
              {r.display && <div className="row-sub">{r.display}</div>}
              <div className="row-sub">{RULE_ACTIONS.find(([a]) => a === r.action)?.[1]}{r.value != null ? `: ${r.value}` : ''}</div>
            </div>
            <div className="row-control">
              <button className="btn" onClick={() => update({ rules: settings.rules.filter((x) => x !== r) }, { now: true })}>Remove</button>
            </div>
          </div>
        ))}
      </Section>
      <Section title="Add a rule" hint="Adaptive width uses 67%, 50% or 33% of the available space on small, regular or wide screens.">
        {exes.length > 0 && (
          <div className="row app-chips" aria-label="Open apps">
            {exes.map((x) => (
              <button key={x} type="button" className={`app-chip ${draft.app.toLowerCase() === x.toLowerCase() ? 'on' : ''}`} onClick={() => setDraft({ ...draft, app: x })} title={x}>
                <AppIcon exe={x} src={iconOf(x)} className="tile-app chip-icon" />
                <span>{x.replace(/\.exe$/i, '')}</span>
              </button>
            ))}
          </div>
        )}
        <form className="row rule-form" onSubmit={add}>
          <input list="open-apps" placeholder="App, e.g. Spotify.exe" value={draft.app} onChange={(e) => setDraft({ ...draft, app: e.target.value })} aria-label="App" />
          <datalist id="open-apps">{exes.map((x) => <option key={x} value={x} />)}</datalist>
          <select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })} aria-label="Rule">
            {RULE_ACTIONS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
          </select>
          {needsValue && <input type="number" className="small-num" min={draft.action === 'slot' ? 1 : 5} max={draft.action === 'slot' ? 50 : 300} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} aria-label="Value" />}
          <input aria-label="Title contains" maxLength={100} placeholder="Title contains (optional)" value={draft.titleContains || ''} onChange={e => setDraft({...draft,titleContains:e.target.value})}/>
          {draft.action !== 'float' && <select aria-label="Target display" value={draft.display || ''} onChange={e => setDraft({...draft, display:e.target.value})}>
            <option value="">Current display</option>
            {report.displays.filter(d=>d.enabled).map((d,i)=><option key={d.name} value={d.name}>{d.name} · {d.size}</option>)}
          </select>}
          <button className="btn" type="submit">Add rule</button>
        </form>
      </Section>
      <Section title="Window diagnostics" hint="Rules apply when a window joins the strip. The longest matching title wins.">
        <Row label="Open windows" sub="Check why an app was left out of the strip."><button className="btn" onClick={()=>api.listWindows().then(setApps).catch(()=>setApps([]))}>Refresh list</button></Row>
        <div className="window-checks">
        {apps.length === 0 && <div className="row empty">No visible app windows.</div>}
        {[...apps].sort((a,b)=>Number(a.tiled)-Number(b.tiled)).map((a,i)=><Row key={a.id || i} label={privacy ? a.exe : a.title || a.exe} sub={a.reason || (a.tiled ? 'Tiled' : 'Outside the strip')}>
          {!a.tiled && !a.mini && a.exe && <button className="btn" onClick={()=>{setDraft({...draft,app:a.exe});document.querySelector('.rule-form input')?.focus()}}>Use in rule</button>}
        </Row>)}
        </div>
      </Section>
      <Section title="Compatibility" hint="Some windows keep their original position.">
        <ul className="plain">
          <li>Photoshop, Premiere Pro and After Effects may not tile reliably. Custom panels can stay outside the strip.</li>
          <li><b>Dialogs</b>: file pickers, properties, message boxes.</li>
          <li><b>Popups</b> without a title bar or resizable frame, like splash screens and previews.</li>
          <li><b>Fixed-size windows</b> you can't resize.</li>
          <li><b>Always-on-top</b> windows.</li>
          <li><b>Apps running as administrator</b>: Windows doesn't let Strider move them.</li>
        </ul>
      </Section>
    </>
  )
}

function Displays({ settings, report: initial, update }) {
  const [live, setLive] = useState(null)
  const report = live || initial
  useEffect(() => {
    let alive = true
    const read = () => {
      if (!document.hidden) api.getState().then(s => { if (alive) setLive(s.report) }).catch(() => {})
    }
    read()
    const timer = setInterval(read, 3500)
    return () => { alive = false; clearInterval(timer) }
  }, [])
  const [excluded, setExcluded] = useState([])
  const [notice, setNotice] = useState('')
  const candidates = report.recoveryApps || []
  const selected = candidates.filter(x=>!excluded.includes(x))
  const off = new Set(settings.disabledDisplays)
  return (
    <>

      <Section title="Reconnect preview" hint="Keep a snapshot in memory when you unplug a display. Choose which apps to move back when it reconnects.">
        <Row label="Review before restoring" sub="For this session only. Takes priority over a saved display profile.">
          <Toggle checked={!!settings.previewReconnect} label="Review before restoring" onChange={previewReconnect=>update({previewReconnect},{now:true})}/>
        </Row>
        {settings.previewReconnect && candidates.length>0 && <>
          {candidates.map(x=><Row key={x} label={x}><Toggle label={'Restore '+x} checked={selected.includes(x)} onChange={v=>setExcluded(v ? excluded.filter(e=>e!==x) : [...excluded,x])}/></Row>)}
          <div className="row"><button className="btn primary" disabled={!selected.length} onClick={async()=>{
            try { const n = await api.recoverSelected(selected)
              setNotice(n ? 'Restored '+n+' windows' : 'No matching windows are open')
              setLive((await api.getState()).report); setExcluded([])
            } catch(e) { setNotice(String(e)) }
          }}>Restore selected</button></div>
        </>}
        {notice && <div className="row" role="status">{notice}</div>}
      </Section>
      <Section title="Displays" hint="Turn Strider off for one display, such as a presentation screen.">
        {report.displays.map((d) => (
          <Row key={d.name} label={`${d.name.replace('\\\\.\\', '')}${d.primary ? ' (main)' : ''}`} sub={`${d.size} · ${d.windows} window${d.windows === 1 ? '' : 's'} in its strip`}>
            <Toggle
              checked={!off.has(d.name)}
              label={`Strider on ${d.name}`}
              onChange={(on) => update({ disabledDisplays: on ? settings.disabledDisplays.filter((x) => x !== d.name) : [...settings.disabledDisplays, d.name] }, { now: true })}
            />
          </Row>
        ))}
      </Section>
      <p className="hint">Send the focused window to the next display with Ctrl+Alt+N, or drag it there.</p>
      <WorkspaceLinks key={report.displayKey} displayKey={report.displayKey || ''} settings={settings} update={update} />
      <DisplayProfiles />
    </>
  )
}

/** Display profiles (beta): remember an arrangement per set of screens. */
function DisplayProfiles() {
  const [profiles, setProfiles] = useState([])
  const [msg, setMsg] = useState('')
  const load = () => api.layoutsList().then((l) => setProfiles(l.filter((x) => x.name.startsWith('display profile')))).catch(() => {})
  useEffect(() => { load() }, [])
  return (
    <Section title="Display profiles (beta)" hint="Remember this resolution set as a fallback when no workspace is linked. Multi-monitor behavior may vary by dock.">
      <Row label="Remember this arrangement for this display setup" sub={msg || 'Saved like a layout; Ctrl+Alt+U undoes it when it is applied.'}>
        <button className="btn primary" onClick={async () => {
          try { const n = await api.saveDisplayProfile(); setMsg(`Saved as "${n}"`); load() } catch (e) { setMsg(String(e)) }
        }}>Remember</button>
      </Row>
      {profiles.map((p) => (
        <Row key={p.name} label={p.name.replace('display profile ', 'Screens: ')} sub={`${p.windows} windows · ${p.apps}`}>
          <button className="btn" onClick={() => api.layoutDelete(p.name).then(load)}>Forget</button>
        </Row>
      ))}
    </Section>
  )
}

function About({ boot, report, setStatus }) {
  return (
    <>

      <div className="about-card">
        <StripMark />
        <div>
          <div className="about-name">Strider <span className="about-version">{boot.version}</span></div>
        </div>
      </div>
      {!boot.packaged && <UpdateSettings />}
      <Section title="Release">
        <Row label={isTauri ? "Strider for Windows" : "Browser preview"} sub="See release changes and find installation help.">
          <div className="btn-row">
            <button className="btn" onClick={() => api.releaseHelp('updates').catch(e => setStatus(String(e)))}>Release notes</button>
            <button className="btn" onClick={() => api.releaseHelp('privacy').catch(e => setStatus(String(e)))}>Privacy</button>
          </div>
        </Row>
      </Section>
      <Section title="Status">
        <Row label="Version"><span className="mono">{boot.version}</span></Row>
        <Row label="Main display"><span className="mono">{report.monitor}</span></Row>
        <Row label="Windows in strips"><span className="mono">{report.windows}</span></Row>
        <Row label="Settings file" sub="Written by this window; you never need to edit it."><span className="mono small">{boot.settingsPath}</span></Row>
      </Section>
      <Section title="Automation" hint="Run layout actions from a script or a link. Workspace startup requires a shortcut or the app.">
        <Row label="Command line"><span className="mono small">strider-app.exe --cmd stack-right</span></Row>
        <Row label="Link"><span className="mono small">strider://stack-right</span></Row>
        <Row label="Action names" sub="As listed in Shortcuts, e.g. focus-left, width-up, bento, pop-out-all, next-display." />
      </Section>
      <Section title="Help">
        <Row label="Contact support" sub={<>Questions or feedback at <a className="mono small" href="mailto:strider.support@gmail.com" onClick={(e) => { e.preventDefault(); api.openSupport('feedback').catch((err) => setStatus(String(err))) }}>strider.support@gmail.com</a></>}>
          <button className="btn" onClick={() => api.openSupport('feedback').catch((err) => setStatus(String(err)))}><Mail size={15} aria-hidden /> Email</button>
        </Row>
        <Row label="Report a bug" sub="Opens an email with Strider's version filled in.">
          <button className="btn" onClick={() => api.openSupport('bug').catch((err) => setStatus(String(err)))}>Report</button>
        </Row>
      </Section>
      <Section title="Safety">
        <Row label="Bring back off-screen windows" sub="If a window ever goes missing off the edge of the screen, this pulls it back.">
          <button className="btn" onClick={async () => {
            const n = await api.rescue()
            setStatus(n === 0 ? 'No windows were off-screen' : `Brought back ${n} window${n === 1 ? '' : 's'}`)
          }}>Bring back</button>
        </Row>
      </Section>
    </>
  )
}

function licenseText(s) {
  if (s?.state === 'trial') return s.daysLeft + (s.daysLeft === 1 ? ' day' : ' days') + ' left in trial'
  if (s?.state === 'licensed') return 'Licensed · ' + s.keyHint
  return s?.state === 'checkOverdue' ? 'Online check needed' : 'Trial ended'
}

function Licence({ status, onChange }) {
  const [key,setKey] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const active = ['licensed','checkOverdue'].includes(status.state)
  async function run(action) {
    setBusy(true)
    setMessage('')
    try {
      if (action === 'purchase') await api.releaseHelp('purchase')
      else {
        const result = await api.license(action, key.trim())
        onChange(result)
        setKey('')
        setConfirm(false)
        setMessage(action === 'deactivate' ? 'PC released.' : licenseText(result))
      }
    } catch (e) { setMessage(String(e)) } finally { setBusy(false) }
  }
  return <Section title={licenseText(status)} hint={active ? 'One-time licence for one PC. Connect at least once every 7 days to verify your key.' : 'The 7-day trial starts from the installer’s download date on this PC, or installation if unavailable. Activate a $12 licence to keep tiling after that. Your layouts stay on this PC.'}>
    {active ? <Row label={confirm ? 'Release this PC for another device?' : 'Manage this PC'} sub={status.state === 'licensed' ? status.offlineDaysLeft + (status.offlineDaysLeft === 1 ? ' day' : ' days') + ' until online verification.' : 'Connect to the internet to verify your key.'}>
      <div className="btn-row">
        <button className="btn" disabled={busy} onClick={() => confirm ? setConfirm(false) : run('refresh')}>{confirm ? 'Cancel' : 'Check now'}</button>
        <button className="btn" disabled={busy} onClick={() => confirm ? run('deactivate') : setConfirm(true)}>{confirm ? 'Confirm release' : 'Release PC'}</button>
      </div>
    </Row> : <>
      <Row label="Strider 1.0 · One PC" sub="Dodo Payments emails your key after checkout.">
        <button className="btn" disabled={busy} onClick={() => run('purchase')}>Buy a licence · $12</button>
      </Row>
      <form className="row look-form" onSubmit={e => {e.preventDefault(); if (!busy) run('activate')}}>
        <input aria-label="Licence key" type="password" placeholder="Paste your licence key" autoComplete="off" maxLength={128} required value={key} onChange={e => setKey(e.target.value)}/>
        <button className="btn primary" disabled={busy || !key.trim()}>Activate on this PC</button>
      </form>
    </>}
    <div role="status" className="layout-note">{busy ? 'Checking…' : message}</div>
  </Section>
}

function CustomLooks({ settings, update, savePrevious }) {
  const [name,setName] = useState('')
  const [error,setError] = useState('')
  const [looks,setLooks] = useState(() => {
    try {
      const data = JSON.parse(readLocal('customLooks'))
      return Array.isArray(data) ? data.filter(l => typeof l?.name === 'string' && l.patch && Object.keys(appearance(settings)).every(k => typeof l.patch[k] === typeof settings[k])).slice(0,12) : []
    } catch { return [] }
  })
  function save(next) {
    if (!saveLocal('customLooks',JSON.stringify(next))) {setError('Unable to save on this PC.'); return}
    setLooks(next); setName(''); setError('')
  }
  return <Section title="My presets" hint="Save up to 12 combinations of spacing, motion, focus border, dimming and indicator visibility.">
    <form className="row look-form" onSubmit={e => {
      e.preventDefault()
      if (looks.some(l => l.name.toLowerCase() === name.trim().toLowerCase())) return setError('Choose a different name.')
      if (name.trim() && looks.length < 12) save([...looks,{ name:name.trim(), patch:appearance(settings) }])
    }}>
      <input aria-label="Preset name" maxLength={32} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Editing" />
      <button className="btn" disabled={!name.trim() || looks.length>=12}>Save current</button>
    </form>
    {error && <p role="alert" className="layout-note">{error}</p>}
    {looks.map(l => <Row key={l.name} label={l.name}><div className="btn-row">
      <button className="btn" onClick={() => { savePrevious(prev => prev ?? appearance(settings)); update(appearance(l.patch),{now:true}) }}>Apply</button>
      <button className="btn" aria-label={'Remove ' + l.name} onClick={() => save(looks.filter(item => item !== l))}>Remove</button>
    </div></Row>)}
  </Section>
}

function UpdateSettings() {
  const [state, set] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const off = api.onUpdate(set)
    api.updateStatus().then(set).catch(e => setError(String(e)))
    return off
  }, [])
  const run = async fn => {
    setError('')
    try { set(await fn()) } catch (e) { setError(String(e)) }
  }
  const prefs = state?.prefs
  const option = (key,label,sub) => <Row label={label} sub={sub}>
    <Toggle label={label} checked={Boolean(prefs[key])} onChange={v => run(() => api.updateOptions({...prefs,[key]:v}))}/>
  </Row>
  return <Section title="Updates" hint={state ? 'Strider 1.0.0 · Build ' + state.build : 'Loading update options…'}>
    <Row label={error || state?.message || 'Checking settings'}>
      <div className="btn-row">
        <button className="btn" disabled={!state || state.busy} onClick={() => run(() => api.checkUpdates(false))}>Check for updates</button>
        {state?.available && <button className="btn primary" disabled={state.busy} onClick={() => run(() => api.checkUpdates(true))}>Update and restart</button>}
      </div>
    </Row>
    {prefs && <>
      {option('check','Check automatically','At startup and every six hours. New releases appear in the tray.')}
      {prefs.check && option('download','Download in the background','Only signed Strider releases are accepted.')}
      {prefs.check && prefs.download && option('onQuit','Install when I quit','Updates run when you choose Quit Strider. Closing Settings keeps the tray active.')}
      {option('beta','Include preview builds','Switch to the beta channel. Returning to stable waits for a newer build.')}
    </>}
  </Section>
}


function ShareLayouts({list,paused,refresh}) {
  const [name,setName] = useState('')
  const [source,setSource] = useState('')
  const [text,setText] = useState('')
  const [status,setStatus] = useState('')
  const [busy,setBusy] = useState(false)
  const selected = list.find(l=>l.name===source)?.name || list[0]?.name || ''
  async function act(action) {
    setBusy(true)
    setStatus('')
    try {
      if (action === 'export') {
        setText(await api.exportLayout(selected))
        setStatus('Review the app names before sharing.')
      } else if (action === 'copy') {
        await navigator.clipboard.writeText(text)
        setStatus('Copied layout')
      } else {
        await api.importLayout(name.trim(),text.trim())
        setStatus('Imported ' + name.trim() + ' · Choose Apply when ready')
        setName('')
        setText('')
        await refresh()
      }
    } catch(e) { setStatus(String(e)) }
    finally { setBusy(false) }
  }
  return <Section title="Share a workspace" hint="Share app names, column sizes, stacks and tabs. Window titles, links and folders stay private.">
    <div className="share-layout">
      <div className="btn-row">
        <select aria-label="Workspace to export" value={selected} onChange={e=>{setSource(e.target.value);setText('');setStatus('')}}>
          {list.map(l=><option key={l.name}>{l.name}</option>)}
        </select>
        <button className="btn" disabled={busy || !selected} onClick={()=>act('export')}>Export layout</button>
      </div>
      <textarea aria-label="Workspace data" className="workspace-text" rows={3} value={text} maxLength={16384} spellCheck={false}
        placeholder="Export a layout or paste one here" onChange={e=>{setText(e.target.value); setStatus('')}}/>
      <div className="btn-row">
        <button className="btn" disabled={busy || !text} onClick={()=>act('copy')}>Copy data</button>
        <input className="layout-name" aria-label="Imported workspace name" placeholder="New workspace name" maxLength={40} value={name} onChange={e=>setName(e.target.value)}/>
        <button className="btn" disabled={paused || busy || !name.trim() || !text.trim()} onClick={()=>act('import')}>Import layout</button>
      </div>
      {status && <div className="row-sub" role="status">{status}</div>}
    </div>
  </Section>
}
