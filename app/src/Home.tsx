import { useEffect, useRef, useState } from 'react'
import { Columns2, Eye, EyeOff, Focus, LayoutGrid, Search, Square, Undo2 } from 'lucide-react'
import { api } from './api.ts'
import { appName, clockText, displayName, focusedWindow, layoutKey, orderedLayouts, plural, readList, readLocal, saveLocal } from './lib.ts'
import { useStore, useStrips } from './store.tsx'
import type { Layout, Strip } from './types.ts'
import { Dialog, Keys, useIcons } from './ui.tsx'
import { Inspector, Stage, type Spot } from './Stage.tsx'
import { PairDialog } from './Pair.tsx'

export default function Home({ onFind, onPrivacy }: { onFind: () => void; onPrivacy: () => void }) {
  const { paused, setPaused, attempt, say, privacy, keyFor, report, refreshReport, settings, go } = useStore()
  const { strips, error, refresh } = useStrips(paused)
  const [selected, setSelected] = useState<string | null>(null)
  const [pairing, setPairing] = useState<Strip | null>(null)
  const [saving, setSaving] = useState(false)

  const all: Spot[] = (strips ?? []).flatMap(strip => strip.columns.flatMap((column, index) => column.windows.map(win => ({ strip, column, index, win }))))
  const main = strips?.find(s => s.primary) ?? strips?.[0]
  const focus = main && focusedWindow(main)
  const spot = all.find(s => s.win.id === selected) ?? all.find(s => s.win.id === focus?.id)
  useIcons(all.map(s => s.win))

  // The scratchpad and mini windows are not in the strip: ask again when it changes.
  useEffect(() => { if (strips) void refreshReport().catch(() => {}) }, [strips]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Run something on a window, then look again once it has glided into place. */
  const act = (id: string | undefined, op: string, value?: number) => attempt(async () => {
    if (!id || !await api.windowOp(id, op, value)) throw Error('That didn’t work: the window has moved or closed.')
    setTimeout(() => void refresh(), 280)
  })

  return <>
    <h1 className="sr-only" tabIndex={-1}>Home</h1>
    <div className="command-row">
      <button className="command-field" onClick={onFind}><Search size={18} aria-hidden/>Jump to a window, run an action, restore a layout</button>
      <Keys combo={keyFor('command-bar')}/>
    </div>

    {paused && <section className="empty-state">
      <h2>Tiling is paused</h2>
      <p>Your windows are back where you left them.</p>
      <button className="primary" onClick={() => void attempt(async () => setPaused(await api.setPaused(false)))}>Resume tiling</button>
    </section>}
    {error && <p className="warning" role="alert">{error}</p>}
    {!paused && strips?.length === 0 && <section className="empty-state">
      <h2>No display is being tiled</h2>
      <p>Turn Strider on for a display to see its windows here.</p>
      <button onClick={() => go('displays')}>Open displays</button>
    </section>}

    {!paused && strips && strips.length > 0 && <div className="desk">
      <div className="stages">
        {strips.map((strip, i) => <section className="display" key={strip.display} aria-label={displayName(strip, i)}>
          <Stage strip={strip} title={displayName(strip, i)} selected={spot?.win.id} onSelect={setSelected}
            onOpen={id => void act(id, 'focus')} onShow={n => void attempt(async () => {
              if (!await api.showWorkspace(strip.display, n)) throw Error('That workspace can’t be shown right now.')
              await refresh()
            })}/>
          <div className="stage-foot">
            <span>{strip.columns.length ? `${plural(strip.columns.flatMap(c => c.windows).length, 'window')} in ${plural(strip.columns.length, 'column')}` : ''}</span>
            <div className="buttons">
              <button disabled={!strip.columns.length} onClick={() => void act(focusedWindow(strip)?.id, 'overview')}><Eye size={16} aria-hidden/>Overview</button>
              {strip.mode === 'bento'
                ? <button onClick={() => void act(focusedWindow(strip)?.id, 'pop-out-all')}><Columns2 size={16} aria-hidden/>Side by side</button>
                : <button disabled={strip.columns.length < 2 || strip.mode === 'zones'} onClick={() => void act(focusedWindow(strip)?.id, 'bento')}><LayoutGrid size={16} aria-hidden/>Grid</button>}
              <button disabled={!strip.columns.length} aria-pressed={strip.focusing} onClick={() => void act(focusedWindow(strip)?.id, 'focus-mode')}><Focus size={16} aria-hidden/>{strip.focusing ? 'Leave focus mode' : 'Focus mode'}</button>
              <button disabled={!strip.history.length} onClick={() => void act(focusedWindow(strip)?.id, 'undo')}><Undo2 size={16} aria-hidden/>Undo</button>
            </div>
          </div>
          {strip.history.length > 1 && <History strip={strip} onDone={refresh}/>}
        </section>)}
        <div className="tiles">
          <Restore onRestored={refresh}/>
          <section className="tile">
            <h2>Pair two windows</h2>
            <p>Put two windows side by side and choose the split.</p>
            <button disabled={!main} onClick={() => main && setPairing(main)}>Choose windows</button>
          </section>
          <section className="tile">
            <h2>Scratchpad</h2>
            {report.scratchpad
              ? <><p>{appName(report.scratchpad[1])} is {report.scratchpad[2] ? 'on screen' : 'tucked away'}.</p>
                <div className="buttons">
                  <button onClick={() => void attempt(async () => { await api.showScratchpad(!report.scratchpad![2]); setTimeout(() => void refreshReport(), 250) })}>{report.scratchpad[2] ? 'Hide it' : 'Show it'}</button>
                  <button className="quiet" onClick={() => void act(report.scratchpad![0], 'mini')}>Tile it again</button>
                </div></>
              : <><p>Keep one window a key press away, on top of everything.</p>
                <button disabled={!spot} onClick={() => void act(spot?.win.id, 'set-scratchpad')}>{spot ? `Use ${appName(spot.win.exe)}` : 'Open a window first'}</button></>}
          </section>
          <Timer/>
        </div>
      </div>
      <Inspector spot={spot} act={act} displays={strips.length} onSave={() => setSaving(true)}/>
    </div>}

    {!paused && report.miniIds.filter(([id]) => id !== report.scratchpad?.[0]).length > 0 && <section className="section">
      <h2>Mini windows</h2><p className="hint">They stay on top until you return them, pause tiling or quit.</p>
      <div className="rows">{report.miniIds.filter(([id]) => id !== report.scratchpad?.[0]).map(([id, exe]) => <div className="row" key={id}>
        <div className="row-text"><div className="row-label">{appName(exe)}</div></div>
        <button onClick={() => void act(id, 'mini')}>Return to the strip</button>
      </div>)}</div>
    </section>}

    <div className="page-foot">
      <button className="quiet" aria-pressed={privacy} onClick={onPrivacy}>{privacy ? <Eye size={16} aria-hidden/> : <EyeOff size={16} aria-hidden/>}{privacy ? 'Show window titles' : 'Hide window titles'}</button>
      {privacy && <span>Titles are hidden in Strider’s window only.</span>}
    </div>

    {pairing && <PairDialog strips={strips ?? []} display={pairing.display} onClose={() => setPairing(null)} onDone={() => { say('Windows paired'); void refresh() }}/>}
    {saving && <SaveDialog suggestion={settings.workspaceNames[main?.workspace ?? 1] ?? ''} onClose={() => setSaving(false)}/>}
  </>
}

function History({ strip, onDone }: { strip: Strip; onDone: () => Promise<void> }) {
  const { attempt } = useStore()
  return <details className="history">
    <summary>Go back further</summary>
    <ol>{strip.history.map(([id, label]) => <li key={id}>
      <button className="quiet" disabled={strip.focusing} onClick={() => void attempt(async () => {
        if (!await api.rewind(strip.display, id)) throw Error('That step isn’t available any more. Choose a newer one.')
        await onDone()
      })}><Undo2 size={15} aria-hidden/>Before {label}</button>
    </li>)}</ol>
  </details>
}

/** Save what is on screen. Asks before replacing a layout of the same name. */
export function SaveDialog({ suggestion = '', onClose, onSaved }: { suggestion?: string; onClose: () => void; onSaved?: () => void }) {
  const { say } = useStore()
  const [name, setName] = useState(suggestion)
  const [replacing, setReplacing] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    setError('')
    try {
      const key = layoutKey(name)
      if (!key) throw Error('Use at least one letter or number.')
      const same = (await api.layoutsList()).find(l => layoutKey(l.name) === key)?.name
      if (same && replacing !== same) { setReplacing(same); return }
      const n = await api.layoutSave(same ?? name.trim())
      say(`Saved ${same ?? name.trim()} with ${plural(n, 'window')}`)
      onSaved?.()
      onClose()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  return <Dialog title="Save this layout" onClose={onClose} busy={busy}>
    <form onSubmit={e => { e.preventDefault(); void save() }}>
      <label className="field">Name
        <input autoFocus maxLength={40} value={name} placeholder="Coding" onChange={e => { setName(e.target.value); setReplacing('') }}/>
      </label>
      {replacing && <p role="alert">You already have “{replacing}”. Save again to replace it.</p>}
      {error && <p className="bad-text" role="alert">{error}</p>}
      <div className="buttons end">
        <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy || !name.trim()}>{replacing ? 'Replace layout' : 'Save layout'}</button>
      </div>
    </form>
  </Dialog>
}

/** The pinned layout, or the newest favorite. */
function Restore({ onRestored }: { onRestored: () => Promise<void> }) {
  const { attempt, say, go } = useStore()
  const [layouts, setLayouts] = useState<Layout[] | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([api.layoutsList(), api.pinnedLayout()]).then(([list, pin]) => {
      if (live) setLayouts(orderedLayouts(orderedLayouts(list, readList('layoutStars')), pin ? [pin] : []))
    }).catch(() => { if (live) setLayouts([]) })
    return () => { live = false }
  }, [])
  const first = layouts?.[0]
  return <section className="tile">
    <h2>{first?.name ?? 'Saved layouts'}</h2>
    <p>{first ? `Saved layout, ${plural(first.windows, 'window')}` : 'Save how your windows are arranged and bring it back later.'}</p>
    {first ? <div className="buttons">
      <button onClick={() => void attempt(async () => {
        const n = await api.layoutApply(first.name)
        if (!n) throw Error(`Open an app from ${first.name} first.`)
        say(`Restored ${first.name}: ${plural(n, 'window')} arranged`)
        await onRestored()
      })}>Restore</button>
      <button className="quiet" onClick={() => go('layouts')}>All layouts</button>
    </div> : <button onClick={() => go('layouts')}>Open layouts</button>}
  </section>
}

const LONGEST = 25
function Timer() {
  const [until, setUntil] = useState(() => {
    const at = Number(readLocal('timer'))
    return at > Date.now() && at <= Date.now() + LONGEST * 60_000 ? at : 0
  })
  const [now, setNow] = useState(Date.now)
  const [done, setDone] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!until) return
    const tick = () => {
      setNow(Date.now())
      if (Date.now() >= until) { setUntil(0); saveLocal('timer', '0'); setDone(true) }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [until])
  function set(minutes: number) {
    const at = minutes ? Date.now() + minutes * 60_000 : 0
    setDone(false)
    setNow(Date.now())
    setUntil(at)
    saveLocal('timer', String(at))
    requestAnimationFrame(() => button.current?.focus())
  }
  return <section className="tile">
    <h2>{until ? clockText((until - now) / 1000) : done ? 'Time’s up' : 'Timer'}</h2>
    <p role="status">{until ? 'Running while this window is open.' : done ? 'Take a break, or start again.' : 'A short countdown for one piece of work.'}</p>
    <div className="buttons">{until
      ? <button ref={button} onClick={() => set(0)}><Square size={14} aria-hidden/>Stop</button>
      : [25, 5].map((n, i) => <button key={n} ref={i ? undefined : button} onClick={() => set(n)}>{n} minutes</button>)}</div>
  </section>
}
