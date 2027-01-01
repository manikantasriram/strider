// The live strips, and controls for any window in them.
import { useEffect, useRef, useState, type Ref } from 'react'
import { AlignCenter, AppWindow, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, ChevronRight, Clock3, Columns2, Eye, EyeOff, Focus, Layers, LayoutGrid, Maximize2, Monitor, MonitorUp, PanelLeft, PanelRight, PanelsTopLeft, Pin, Search, SquareSplitHorizontal, Star, Undo2, Ungroup, X } from 'lucide-react'
import { api, errorText } from './api.ts'
import { appName, displayName, focusedWindow, matches, orderedLayouts, pairable, plural, readList, withTitles } from './lib.ts'
import { useStore, useStrips } from './store.tsx'
import type { Column, Layout, Rule, Strip, Win } from './types.ts'
import { AppIcon, appTint, Choice, Keys, Row, Section, Slide, useIcons } from './ui.tsx'
import { ACTIONS } from './Rules.tsx'

interface Spot { strip: Strip; at: number; column: Column; index: number; win: Win }
const GONE = 'That didn’t work: the window has moved or closed.'

export default function Home({ onPrivacy }: { onPrivacy: () => void }) {
  const { paused, setPaused, attempt, privacy, report, refreshReport, go } = useStore()
  const { strips: live, error, refresh } = useStrips(paused)
  const strips = live && withTitles(live, privacy)
  const [selected, setSelected] = useState<string | null>(null)
  const inspector = useRef<HTMLElement>(null)

  const all: Spot[] = (strips ?? []).flatMap((strip, at) => strip.columns.flatMap((column, index) => column.windows.map(win => ({ strip, at, column, index, win }))))
  const spot = all.find(s => s.win.id === selected)
  useIcons(all.map(s => s.win))
  const minis = report.miniIds.filter(([id]) => id !== report.scratchpad?.[0])

  // Mini windows and the scratchpad are not in the strip: ask again when it changes.
  useEffect(() => { if (live) void refreshReport().catch(() => {}) }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!selected) return
    const frame = requestAnimationFrame(() => inspector.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [selected])

  /** Run something on a window, then look again once it has glided into place. */
  const act = (id: string | undefined, op: string, value?: number) => attempt(async () => {
    if (!id || !await api.windowOp(id, op, value)) throw Error(GONE)
    setTimeout(() => void refresh(), 280)
  })

  return <>
    <header className="page-head home-head">
      <div><h1 tabIndex={-1}>Home</h1>
        <p>{paused ? 'Tiling paused' : !strips ? 'Connecting…' : `${plural(all.length, 'window')} on ${plural(strips.length, 'display')}`}</p></div>
      <div className="btn-row">
        <button className="btn icon" title="Hide window titles in Strider" aria-label="Hide window titles" aria-pressed={privacy} onClick={onPrivacy}><EyeOff aria-hidden/></button>
        <button className="btn" onClick={() => go('workspaces')}><Layers size={15} aria-hidden/> Workspaces <ArrowUpRight size={14} aria-hidden/></button>
      </div>
    </header>
    {privacy && <p className="hint">Window titles are hidden in Strider’s own window. Other apps still show theirs.</p>}
    {!paused && minis.length > 0 && <Section title="Mini windows" hint="These stay on top until you return them, pause or quit.">
      {minis.map(([id, exe]) => <Row key={id} label={appName(exe)}><button className="btn" onClick={() => void act(id, 'mini')}>Return to strip</button></Row>)}
    </Section>}
    {paused && <Section title="Paused"><Row label="Your windows are back where you left them.">
      <button className="btn primary" onClick={() => void attempt(async () => setPaused(await api.setPaused(false)))}>Resume tiling</button></Row></Section>}
    {error && <p className="form-error" role="alert">{error}</p>}

    {!paused && <div className="desk-grid">
      <div className="desktops">
        {!strips && !error && <p className="hint" role="status">Finding your windows…</p>}
        {strips?.length === 0 && <Section title="Strip"><Row label="No displays are being tiled."><button className="btn" onClick={() => go('displays')}>Open displays</button></Row></Section>}
        {strips?.map((strip, i) => <Display key={strip.display} strip={strip} name={displayName(strip, i)} selected={selected} onSelect={id => setSelected(selected === id ? null : id)} act={act} refresh={refresh}/>)}
        {!spot && all.length > 0 && <p className="hint">Select a window to edit it. Press Ctrl+K to switch apps.</p>}
      </div>
      <div className="home-aside">
        {spot && <Inspector ref={inspector} spot={spot} act={act} displays={strips!.length} onClose={() => setSelected(null)}/>}
        <DeskTools items={all} selected={selected} onSelect={id => setSelected(selected === id ? null : id)} act={act} refresh={refresh}/>
      </div>
    </div>}
  </>
}

type Act = (id: string | undefined, op: string, value?: number) => Promise<boolean>

function Display({ strip, name, selected, onSelect, act, refresh }: {
  strip: Strip; name: string; selected: string | null; onSelect: (id: string) => void; act: Act; refresh: () => Promise<void>
}) {
  const { settings, attempt } = useStore()
  // The workspaces that hold something, have a name or are on screen.
  const used = Array.from({ length: 9 }, (_, i) => i + 1).filter(n =>
    n === strip.workspace || settings.workspaceNames[n] || strip.workspaces.some(([w]) => w === n))
  return <section className="section display-section" aria-label={name}>
    <div className="card">
      <div className="display-head">
        <Monitor size={15} aria-hidden/>
        <span className="display-name">{name}</span>
        <span className="mode-pill">{strip.mode}</span>
        <div className="workspace-pills subnav" role="group" aria-label={`Workspaces on ${name}`}>
          {used.map(n => <button key={n} aria-pressed={n === strip.workspace} title={`Show workspace ${n}`} onClick={() => void attempt(async () => {
            if (!await api.showWorkspace(strip.display, n)) throw Error('That workspace can’t be shown right now.')
            await refresh()
          })}>{n === strip.workspace && <Slide id={'ws' + strip.display} className="tab-surface"/>}<span>{n}{settings.workspaceNames[n] ? ' ' + settings.workspaceNames[n] : ''}</span></button>)}
        </div>
        <span className="small">{plural(strip.columns.length, 'column')}</span>
      </div>
      <QuickPair strip={strip} refresh={refresh}/>
      {strip.columns.length === 0 ? <div className="strip-empty">No windows here yet.</div>
        : <div className={'strip-view' + (strip.columns.length > 6 ? ' crowded' : '')} role="group" aria-label="Windows, left to right">
          {strip.columns.map((column, i) => <div key={column.windows.map(w => w.id).join('-')} className={'col-view' + (strip.focused === i ? ' focused' : '')} style={{ flexGrow: column.width }}>
            <div className="col-meta"><span className="col-index" aria-hidden>{i + 1}</span>
              {column.pinned && <Pin role="img" aria-label={`Pinned to the ${column.pinned}`}/>}
              {column.tabbed && <PanelsTopLeft role="img" aria-label="Tabs"/>}
              <span>{column.width}%</span></div>
            {column.windows.filter(w => !column.tabbed || w.active).map(w => <button key={w.id} className={'tile-view' + (selected === w.id ? ' selected' : '')}
              style={{ '--app-tint': appTint(w.exe) }} aria-pressed={selected === w.id} title={w.title} onClick={() => onSelect(w.id)} onDoubleClick={() => void act(w.id, 'focus')}>
              <AppIcon exe={w.exe}/>
              {w.attention && <span className="attn-badge" role="img" aria-label="Wants your attention" title="Wants your attention"/>}
              <span className="tile-title">{w.title}</span>
              <span className="tile-exe">{appName(w.exe)}</span>
            </button>)}
          </div>)}
        </div>}
      <History strip={strip} refresh={refresh}/>
    </div>
  </section>
}

/** Two windows side by side at any split. Nothing moves until "Pair windows". */
function QuickPair({ strip, refresh }: { strip: Strip; refresh: () => Promise<void> }) {
  const choices = pairable(strip)
  const [pair, setPair] = useState<[string, string] | null>(null)
  const [percent, setPercent] = useState(67)
  const [preset, setPreset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [left = '', right = ''] = pair ?? choices.slice(0, 2).map(w => w.id)
  const a = choices.find(w => w.id === left)
  const b = choices.find(w => w.id === right)
  const valid = a && b && left !== right
  const target = focusedWindow(strip)?.id
  const choose = (l: string, r: string) => { setPair([l, r]); setNote('') }
  const resize = (size: number, jump = false) => { setPreset(jump); setPercent(size); setNote('') }

  async function run(op: string) {
    if (busy || (op === 'pair' ? !valid : !target)) return
    setBusy(true)
    setNote('')
    try {
      const done = op === 'pair' ? await api.pairWindows(left, right, percent) : await api.windowOp(target!, op)
      if (!done) setNote(op === 'pair' ? 'Leave focus mode and check that both windows are still open.' : GONE)
      else if (op === 'pair') { setPair([left, right]); setNote('Paired. Save this setup in Workspaces.') }
      await refresh()
    } catch (e) { setNote(errorText(e)) } finally { setBusy(false) }
  }
  const options = (other: string) => choices.map(w => <option key={w.id} value={w.id} disabled={w.id === other}>{w.title}</option>)
  const available = strip.mode === 'strip' && choices.length >= 2
  return <div className="quick-pair" role="group" aria-label="Quick Pair">
    <div className="actions-heading">
      <strong><Columns2 size={16} aria-hidden/> Quick Pair</strong>
      <div className="btn-row">
        <button className="quiet" disabled={busy || !target} onClick={() => void run('overview')}><Eye size={14} aria-hidden/> Overview</button>
        <button className="quiet" disabled={busy || !target} aria-pressed={strip.focusing} onClick={() => void run('focus-mode')}><Focus size={14} aria-hidden/> {strip.focusing ? 'Exit Focus' : 'Focus'}</button>
        {strip.mode === 'strip' && <button className="quiet" disabled={busy || strip.columns.length < 2} onClick={() => void run('bento')}><LayoutGrid size={14} aria-hidden/> Bento</button>}
        {strip.mode === 'bento' && <button className="quiet" disabled={busy} onClick={() => void run('pop-out-all')}><Columns2 size={14} aria-hidden/> Side by side</button>}
        <button className="quiet" disabled={busy || !target || !strip.history.length} onClick={() => void run('undo')}><Undo2 size={14} aria-hidden/> Undo</button>
      </div>
    </div>
    {!available ? <p className="small">{strip.mode === 'bento' ? 'Bento is on. Undo the grid to pair windows again.'
      : strip.mode === 'zones' ? 'Turn off zones to pair windows on this display.' : 'Open two unpinned windows on this display to pair them.'}</p> : <>
      <div className="pair-choices">
        <label>Left window<select value={a ? left : ''} disabled={busy} onChange={e => choose(e.target.value, right)}>
          {!a && <option value="" disabled>Choose a window</option>}{options(right)}</select></label>
        <button className="btn icon" aria-label="Swap windows" title="Swap windows" disabled={busy || !valid} onClick={() => choose(right, left)}><ArrowLeftRight aria-hidden/></button>
        <label>Right window<select value={b ? right : ''} disabled={busy} onChange={e => choose(left, e.target.value)}>
          {!b && <option value="" disabled>Choose a window</option>}{options(left)}</select></label>
      </div>
      {valid && <label className={'split-preview' + (preset ? ' preset-change' : '')} style={{ '--split': percent + '%' }}>
        {([[a, percent], [b, 100 - percent]] as const).map(([w, size]) => <span key={w.id} className="split-pane">
          <span className="pair-app"><AppIcon exe={w.exe}/><span>{appName(w.exe)}</span></span><b>{size}%</b></span>)}
        <input type="range" aria-label="Left window width" min={25} max={75} value={percent} disabled={busy}
          aria-valuetext={`${percent}% left, ${100 - percent}% right`} onChange={e => resize(Number(e.target.value))}/>
      </label>}
      <div className="pair-tools">
        <div className="btn-row">{([[67, 'Wide left'], [50, 'Equal'], [33, 'Wide right']] as const).map(([size, label]) =>
          <button key={size} className={'chip' + (percent === size ? ' on' : '')} aria-pressed={percent === size} disabled={busy} onClick={() => resize(size, true)}>
            <i aria-hidden className="ratio-icon" style={{ '--ratio': size + '%' }}/>{label}</button>)}</div>
        {valid ? <button className="btn primary" disabled={busy || strip.focusing} onClick={() => void run('pair')}>{busy ? 'Pairing…' : 'Pair windows'}</button>
          : <button className="btn" onClick={() => { setPair(null); setNote('') }}>Reset selection</button>}
      </div>
    </>}
    <div className="small" role="status">{available && !valid ? 'A selected window moved or closed. Choose again.' : note}</div>
  </div>
}

function History({ strip, refresh }: { strip: Strip; refresh: () => Promise<void> }) {
  const { attempt } = useStore()
  return <details className="history">
    <summary><Clock3 size={15} aria-hidden/>Timeline <small>{strip.history.length}</small><ChevronRight size={15} aria-hidden/></summary>
    {!strip.history.length && <p>Pair or resize a window to create a restore point.</p>}
    {strip.history.map(([id, label], i) => <button key={id} className="quiet" disabled={strip.focusing} onClick={() => void attempt(async () => {
      if (!await api.rewind(strip.display, id)) throw Error('That step isn’t available any more. Choose a newer one.')
      await refresh()
    })}><Undo2 size={14} aria-hidden/>Before {label}<small>{i === 0 ? 'Latest' : `−${i + 1}`}</small></button>)}
  </details>
}

const WIDTHS = [[25, '¼'], [33, '⅓'], [50, '½'], [66, '⅔'], [75, '¾'], [100, 'Full']] as const

function Inspector({ ref, spot, act, displays, onClose }: { ref: Ref<HTMLElement>; spot: Spot; act: Act; displays: number; onClose: () => void }) {
  const { settings, update, say, keyFor } = useStore()
  const { win, column, index, strip } = spot
  const alone = column.windows.length < 2
  const rule = settings.rules.find(r => !r.titleContains && r.app.toLowerCase() === win.exe.toLowerCase())
  const op = (name: string, value?: number) => () => void act(win.id, name, value)
  const addRule = (action: Rule['action'], value: number | null) => {
    update({ rules: [...settings.rules.filter(r => r !== rule), { app: win.exe, action, value }] }, true)
    say(`Rule added for ${appName(win.exe)}`)
  }
  return <section ref={ref} className="section selected-window" aria-label="Selected window">
    <div className="actions-heading"><h2>Selected window</h2><button className="quiet" aria-label="Close window controls" onClick={onClose}><X size={16} aria-hidden/></button></div>
    <div className="card inspector">
      <div className="insp-head">
        <AppIcon exe={win.exe}/>
        <div><div className="insp-title">{win.title}</div>
          <div className="insp-exe">{win.exe} · column {index + 1} · {column.width}% wide{column.pinned ? ` · pinned ${column.pinned}` : ''}</div></div>
        <button className="btn" onClick={op('focus')}><AppWindow aria-hidden/> Bring to front</button>
      </div>
      <Row label="Width" sub="Share of the screen this column takes.">
        <Choice label="Width" value={WIDTHS.find(([w]) => Math.abs(w - column.width) <= 1)?.[0] ?? null} options={WIDTHS} onChange={w => void act(win.id, 'width', w)}/></Row>
      <Row label="Position" sub="Move the column along the strip, or keep it at a screen edge while the rest scrolls."><div className="btn-row">
        <button className="btn icon" title="Move left" aria-label="Move left" disabled={index === 0} onClick={op('move-left')}><ArrowLeft aria-hidden/></button>
        <button className="btn icon" title="Move right" aria-label="Move right" disabled={index === strip.columns.length - 1} onClick={op('move-right')}><ArrowRight aria-hidden/></button>
        <button className="btn" aria-pressed={column.pinned === 'left'} onClick={op('pin-left')}><PanelLeft aria-hidden/> Pin left</button>
        <button className="btn" aria-pressed={column.pinned === 'right'} onClick={op('pin-right')}><PanelRight aria-hidden/> Pin right</button>
        <button className="btn" onClick={op('center')}><AlignCenter aria-hidden/> Center</button></div></Row>
      <Row label="Stack" sub="Share a column with a neighbor, top and bottom or as tabs."><div className="btn-row">
        <button className="btn" disabled={index === 0} onClick={op('stack-left')}><SquareSplitHorizontal aria-hidden/> Into left</button>
        <button className="btn" disabled={index === strip.columns.length - 1} onClick={op('stack-right')}><Columns2 aria-hidden/> Into right</button>
        <button className="btn" disabled={alone} onClick={op('pop-out')}><Ungroup aria-hidden/> Pop out</button>
        <button className="btn" disabled={alone} aria-pressed={column.tabbed} onClick={op('toggle-tabs')}><PanelsTopLeft aria-hidden/> Tabs</button></div></Row>
      <Row label="Full width and displays"><div className="btn-row">
        <button className="btn" aria-pressed={column.width >= 99} onClick={op('toggle-full')}><Maximize2 aria-hidden/> Full width</button>
        <button className="btn" disabled={displays < 2} onClick={op('next-display')}><MonitorUp aria-hidden/> Next display</button></div></Row>
      <Row label="Workspace" sub="Move it out of sight, arranged, until you go there.">
        <select aria-label="Send to workspace" value="" onChange={e => void act(win.id, 'send-to-workspace-' + e.target.value)}>
          <option value="" disabled>Send to…</option>
          {Array.from({ length: 9 }, (_, i) => i + 1).filter(n => n !== strip.workspace).map(n =>
            <option key={n} value={n}>{n}{settings.workspaceNames[n] ? ` ${settings.workspaceNames[n]}` : ''}</option>)}</select></Row>
      <Row label="Out of the strip" sub={<>The scratchpad shows and hides with <Keys combo={keyFor('scratchpad')}/>.</>}><div className="btn-row">
        <button className="btn" onClick={op('toggle-float')}>Float</button>
        <button className="btn" onClick={op('mini')}>Mini window</button>
        <button className="btn" onClick={op('set-scratchpad')}>Scratchpad</button></div></Row>
      {win.exe && <Row label={`Always for ${appName(win.exe)}`} sub={rule ? `Now: ${ACTIONS.find(([a]) => a === rule.action)?.[1]}${rule.value != null ? ` (${rule.value})` : ''}` : 'Applies to windows of this app that open from now on.'}><div className="btn-row">
        <button className="btn" onClick={() => addRule('width', column.width)}>Open at {column.width}%</button>
        <button className="btn" onClick={() => addRule('float', null)}>Never tile</button>
        {rule && <button className="btn" onClick={() => update({ rules: settings.rules.filter(r => r !== rule) }, true)}>Remove rule</button>}</div></Row>}
    </div>
  </section>
}

/** Saved layouts one click away, and every tiled window on every display. */
function DeskTools({ items, selected, onSelect, act, refresh }: { items: Spot[]; selected: string | null; onSelect: (id: string) => void; act: Act; refresh: () => Promise<void> }) {
  const { go, attempt } = useStore()
  const [query, setQuery] = useState('')
  const [layouts, setLayouts] = useState<Layout[] | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [stars] = useState(() => readList('layoutStars'))
  useEffect(() => {
    let live = true
    Promise.all([api.layoutsList(), api.pinnedLayout()]).then(([list, pin]) => {
      if (!live) return
      setPinned(pin)
      setLayouts(orderedLayouts(orderedLayouts(list, stars), pin ? [pin] : []).slice(0, 3))
    }).catch(() => { if (live) setLayouts([]) })
    return () => { live = false }
  }, [stars])
  const shown = items.filter(s => matches([s.win.title, s.win.exe, appName(s.win.exe), displayName(s.strip, s.at)].join(' '), query))

  return <aside className="desk-tools" aria-label="Workspace tools">
    <section className="card recent">
      <div className="rail-head"><Layers size={16} aria-hidden/><h2>Quick restore</h2>
        <button className="quiet" onClick={() => go('workspaces')}>Manage <ArrowUpRight size={14} aria-hidden/></button></div>
      {layouts?.length === 0 && <div className="rail-empty"><p>Keep your current windows together.</p>
        <button className="btn" onClick={() => go('workspaces')}>Save a layout</button></div>}
      {layouts?.map(l => <div className="recent-item" key={l.name}>
        <span>{l.name === pinned ? <Pin size={13} role="img" aria-label="Pinned"/> : stars.includes(l.name) && <Star size={13} role="img" aria-label="Favorite"/>}<b title={l.name}>{l.name}</b>
          <small>{plural(l.windows, 'window')} · {plural(l.displays, 'display')}</small></span>
        <button className="btn" aria-label={`Apply ${l.name}`} title="Arrange open windows" onClick={() => void attempt(async () => {
          const n = await api.layoutApply(l.name)
          if (!n) throw Error(`Open an app from ${l.name} first.`)
          await refresh()
          return `Arranged ${plural(n, 'window')}`
        })}>Apply</button>
      </div>)}
    </section>
    <section className="card finder">
      <div className="rail-head"><Monitor size={16} aria-hidden/><h2>Open windows</h2><small>{shown.length}</small></div>
      <label className="rail-search"><Search size={15} aria-hidden/>
        <input type="search" aria-label="Filter windows" placeholder="App, window or display" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter' && shown[0] && !e.nativeEvent.isComposing) { e.preventDefault(); void act(shown[0].win.id, 'focus') }
          if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
        }}/></label>
      <div className="window-list">
        {!shown.length && <p role="status">{query ? 'No matching windows.' : 'Open an app to see it here.'}</p>}
        {shown.map(({ win, strip, at, column }) => <div key={win.id} className="found">
          <button className="pick-window" aria-pressed={selected === win.id} title={win.title} onClick={() => onSelect(win.id)}>
            <AppIcon exe={win.exe}/><span><b>{win.title}</b><small>{displayName(strip, at)} · {column.width}%</small></span></button>
          <button className="quiet" aria-label={`Switch to ${win.title}`} title="Switch to window" onClick={() => void act(win.id, 'focus')}><ArrowUpRight size={16} aria-hidden/></button>
        </div>)}
      </div>
    </section>
  </aside>
}
