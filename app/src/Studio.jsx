import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ChevronRight, Clock3, Code2, PenTool, Film, GraduationCap, Headphones, BriefcaseBusiness, Play, Pin, Square, Timer, Undo2 } from 'lucide-react'
import { api } from './api'
import { appName, displayName } from './workspace'
import { templates, suggest, recipe, parseRecipe, clockText, readLocal, saveLocal } from './recipes'

export function Clock() {
  const [until, setUntil] = useState(() => {
    const date = Number(readLocal('timer'))
    return date > Date.now() && date <= Date.now() + 25 * 60000 ? date : 0
  })
  const [now, setNow] = useState(Date.now)
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!until) return
    function tick() {
      const current = Date.now()
      setNow(current)
      if (current >= until) {
        setUntil(0)
        saveLocal('timer', 0)
        setDone(true)
      }
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [until])
  function change(minutes) {
    const time = Date.now()
    const next = minutes ? time + minutes * 60000 : 0
    setDone(false)
    setNow(time)
    setUntil(next)
    saveLocal('timer', next)
  }
  return <div className="session-clock">
    <span><Timer size={15} aria-hidden/><b>{until ? clockText((until - now) / 1000) : done ? 'Time’s up' : 'Timer'}</b></span>
    {until ? <button className="quiet" onClick={() => change(0)} aria-label="Stop timer"><Square size={13} aria-hidden/></button> :
      [25,5].map(n => <button className="quiet" key={n} aria-label={'Start ' + n + 'm timer'} onClick={() => change(n)}>{n}m</button>)}
    <span className="sr-only" role="status">{done ? 'Timer finished' : ''}</span>
  </div>
}

export function History({ strip, refresh }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const entries = strip.history ?? []
  async function rewind(id) {
    if (busy) return
    setBusy(true)
    try {
      setErr('')
      if (!await api.rewind(strip.display, id)) throw Error('Layout unavailable. Exit Focus or choose a more recent change.')
      await refresh()
    } catch (e) { setErr(e.message || String(e)) }
    finally { setBusy(false) }
  }
  return <details className="history">
    <summary><Clock3 size={15} aria-hidden/>Timeline <small>{entries.length}</small><ChevronRight size={15} aria-hidden/></summary>
    {!entries.length && <p>Pair or resize a window to create a restore point.</p>}
    {err && <p role="alert">{err}</p>}
    {entries.map(([id,label], i) => <button key={id} className="quiet" disabled={busy || strip.focusing} onClick={() => rewind(id)}>
      <Undo2 size={14} aria-hidden/>Before {label}<small>{i === 0 ? 'Latest' : '−' + (i + 1)}</small></button>)}
  </details>
}

const icons = [Code2,Film,GraduationCap,BriefcaseBusiness,PenTool,Headphones]

export function Templates({ paused, onApplied, privacy }) {
  const [template, setTemplate] = useState(null)
  const [strips, setStrips] = useState([])
  const [display, setDisplay] = useState(0)
  const [pair, setPair] = useState([])
  const [percent, setPercent] = useState(50)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState('')
  const dialog = useRef(null)
  const strip = strips[display]
  const windows = strip?.mode === 'strip' ? strip.columns.filter(c => !c.pinned).flatMap(c => c.windows) : []
  function pick(next, index, layout) {
    setDisplay(index)
    setPair(suggest(next[index], layout) ?? [])
    setError('')
  }
  async function preview(layout) {
    if (busy || paused) return
    setBusy(true)
    setError('')
    try {
      const result = await api.getStrips()
      setStrips(result)
      setPercent(layout[1])
      setTemplate(layout)
      pick(result, Math.max(0, result.findIndex(s => suggest(s,layout))), layout)
    } catch (e) { setError(String(e)) }
    finally { setBusy(false) }
  }
  useEffect(() => { if (template) dialog.current?.showModal() }, [template])
  async function apply() {
    if (busy || paused || !pair[0] || !pair[1] || pair[0] === pair[1]) return
    setBusy(true)
    try {
      if (!await api.pairWindows(pair[0], pair[1], percent)) throw Error('Exit Focus and check both windows are still available.')
      setTemplate(null)
      onApplied(template[0])
    } catch (e) { setError(e.message || String(e)) }
    finally { setBusy(false) }
  }
  return <section className="section">
    <h2>Start with a template</h2>
    <div className="template-grid">{templates.map((t,i) => {
      const Icon = icons[i]
      return <motion.button key={t[0]} whileTap={{scale:0.98}} disabled={paused || busy} className={'template t' + i} onClick={() => preview(t)}>
        <span className="mini-split" aria-hidden><i style={{width:t[1]+'%'}}><Icon size={18}/></i><i/></span>
        <b>{t[0]}</b><small>{t[4]}</small>
      </motion.button>
    })}</div>
    <details className="portable"><summary>Share a split</summary>
      <p>Copy a split from the preview or paste one here. App names and files stay private.</p>
      <form className="layout-form" onSubmit={e => {
        e.preventDefault()
        try { preview(['Custom split',parseRecipe(data),/$^/,/$^/]) }
        catch { setError('Paste a valid Strider split between 25% and 75%.') }
      }}>
        <input className="layout-name" aria-label="Shared layout" placeholder="Paste layout" maxLength={800} value={data} onChange={e => setData(e.target.value)}/>
        <button className="btn" disabled={!data || paused || busy}>Preview</button>
      </form>
    </details>
    {!template && error && <p role="alert">{error}</p>}
    {template && <dialog ref={dialog} className="confirm-layout editor" onCancel={e => { if (busy) e.preventDefault(); else {setTemplate(null); setError('')} }} aria-labelledby="template-title">
      <h2 id="template-title">{template[0]}</h2>
      {strips.length > 1 && <select aria-label="Display" value={display} onChange={e => pick(strips,Number(e.target.value),template)}>
        {strips.map((s,i) => <option key={i} value={i}>{displayName(s,i)}</option>)}
      </select>}
      {pair.length ? <>
        <div className="mini-split" aria-hidden><i style={{width:percent+'%'}}>{percent}%</i><i>{100-percent}%</i></div>
        <input type="range" aria-label="Template split" value={percent} min={25} max={75} onChange={e => setPercent(Number(e.target.value))}/>
        {[0,1].map(i => <label key={i}>{i ? 'Right' : 'Left'}<select value={pair[i]} onChange={e => setPair(i ? [pair[0],e.target.value] : [e.target.value,pair[1]])}>
          {windows.map((w,n) => <option key={w.id} value={w.id} disabled={w.id === pair[1-i]}>{privacy ? appName(w.exe) + ' ' + (n+1) : w.title || w.exe}</option>)}
        </select></label>)}
        <label>Share split<input readOnly className="layout-name" onFocus={e => e.target.select()} value={recipe(percent)}/></label>
      </> : <p>Open two unpinned windows on one display in strip mode.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="btn-row"><button className="btn" disabled={busy} onClick={() => {setTemplate(null);setError('')}}>Cancel</button>
        <button className="btn primary" disabled={busy || paused || !pair.length || strip.focusing} onClick={apply}>Apply split</button></div>
      {strip?.focusing && <p>Exit Focus to pair windows.</p>}
    </dialog>}
  </section>
}

export function WorkspaceAction({ paused, layout, pinned, onPin, show, onApplied, shortcut }) {
  const [pending, setPending] = useState(null)
  const [extras,setExtras] = useState('')
  const [busy, setBusy] = useState(false)
  const [apps, setApps] = useState([])
  const [error, setError] = useState('')
  const modal = useRef(null)
  useEffect(() => { if (pending) modal.current?.showModal() }, [pending])
  async function ask(action) {
    setBusy(true)
    try {
      setExtras(readLocal('extras.'+layout))
      setApps((await api.workspaceApps(layout)).map(appName))
      setPending(action)
      setError('')
    } catch(e) { show(String(e)) }
    finally { setBusy(false) }
  }
  async function run(action) {
    setBusy(true)
    try {
      if (action === 'start') {
        const items = [...new Set(extras.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]
        const result = await api.startWorkspace(layout,items)
        show(saveLocal('extras.'+layout,items.join('\n')) ? result : result + ' · Could not remember links')
        onApplied()
      }
      else {
        await api.pinWorkspace(pinned ? null : layout)
        onPin(pinned ? null : layout)
        show(pinned ? 'Shortcut cleared' : 'Pinned ' + layout + ' · ' + shortcut)
      }
      setPending(null)
    } catch(e) { if (pending) setError(String(e)); else show(String(e)) }
    finally { setBusy(false) }
  }
  return <>
    <button className="btn icon star" disabled={busy || paused} aria-pressed={pinned} aria-label={(pinned ? 'Unpin ' : 'Pin ') + layout}
      title={'Pin to ' + shortcut} onClick={() => pinned ? run('pin') : ask('pin')}><Pin aria-hidden/></button>
    <button className="btn primary" disabled={paused || busy} onClick={() => ask('start')}><Play aria-hidden size={13}/> Start</button>
    {pending && <dialog className="confirm-layout" ref={modal} onCancel={e => busy ? e.preventDefault() : setPending(null)} aria-label="Workspace actions">
      <h2>{pending === 'pin' ? 'Pin to ' + shortcut : 'Start'} · {layout}</h2>
      <p>{apps.length ? 'Open if missing: ' + apps.join(', ') + '. ' : ''}Arrange matching windows. Open other apps yourself.</p>
      {pending === 'start' && <label className="extra-list">Open folders and websites
        <textarea className="workspace-text" value={extras} rows={4} maxLength={12288} onChange={e=>setExtras(e.target.value)} placeholder={'C:\\Projects\nhttps://example.com'}/>
        <small>Up to six local folders or HTTPS links, one per line. Saved on this PC. Only Start opens them.</small>
      </label>}
      {pending === 'pin' && <p>This replaces the current shortcut. It can open supported apps saved in this workspace.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="btn-row"><button className="btn" autoFocus disabled={busy} onClick={() => setPending(null)}>Cancel</button>
        <button className="btn primary" disabled={busy || paused} onClick={() => run(pending)}>{busy ? 'Working…' : pending === 'pin' ? 'Pin workspace' : 'Start workspace'}</button></div>
    </dialog>}
  </>
}
