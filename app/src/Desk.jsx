import { useEffect, useRef, useState } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { ArrowUpRight, Expand, Layers, Minimize, Search, Star, Pin, Monitor } from 'lucide-react'
import { api, isTauri } from './api'
import { appName, displayName, matches, orderedLayouts, readFavorites } from './workspace'

// Native fullscreen covers the taskbar. Keep maximize and F11 independent.
export function FullScreen({ onError }) {
  const [full, setFull] = useState(false)
  const pending = useRef(false)
  async function change(next) {
    if (pending.current) return
    pending.current = true
    try {
      if (isTauri) {
        const win = getCurrentWindow()
        await win.setFullscreen(next ?? !await win.isFullscreen())
        setFull(await win.isFullscreen())
      } else if (document.fullscreenElement) await document.exitFullscreen()
      else if (next !== false) await document.documentElement.requestFullscreen()
    } catch {
      onError('Full screen unavailable. Try the Windows maximize button.')
    } finally { pending.current = false }
  }
  useEffect(() => {
    let live = true
    const sync = async () => {
      try {
        const actual = isTauri ? await getCurrentWindow().isFullscreen() : Boolean(document.fullscreenElement)
        if (live) setFull(actual)
      } catch { /* Some browser previews do not expose fullscreen. */ }
    }
    const key = event => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'F11') {
        event.preventDefault()
        if (!event.repeat) change()
      } else if (event.key === 'Escape' && full) {
        event.preventDefault()
        change(false)
      }
    }
    sync()
    window.addEventListener('keydown', key)
    window.addEventListener('resize', sync)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      live = false
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', sync)
      document.removeEventListener('fullscreenchange', sync)
    }
  }, [full])
  const label = full ? 'Exit full screen' : 'Full screen'
  const Icon = full ? Minimize : Expand
  return <button className="btn icon fullscreen" title={label + ' (F11)'} aria-label={label}
    aria-keyshortcuts="F11" onClick={() => change()}><Icon aria-hidden/></button>
}

// Show all managed windows, including background tabs and non-primary displays.
export function DeskTools({ items, icons, select, refresh, navigate, revision, selected }) {
  const [query, setQuery] = useState('')
  const [layouts, setLayouts] = useState([])
  const [pinned, setPinned] = useState(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [stars, setStars] = useState([])
  useEffect(() => {
    let current = true
    Promise.all([api.layoutsList(),api.pinnedWorkspace()]).then(([list,pin]) => {
      if (!current) return
      const favorites = readFavorites()
      setStars(favorites)
      setPinned(pin)
      const next = orderedLayouts(list, favorites)
      setLayouts(next.sort((a,b) => Number(b.name === pin) - Number(a.name === pin)).slice(0,3))
    }).catch(() => { if (current) setNotice('Could not load saved workspaces.') })
    return () => { current = false }
  }, [revision])
  const visible = items.filter(w => matches([w.title, w.exe, displayName(w.strip,w.si)].join(' '),query))
  async function act(run) {
    if (busy) return
    setBusy(true);setNotice('')
    try {
      setNotice(await run())
      await refresh()
    } catch(e) { setNotice(e.message || String(e)) }
    finally { setBusy(false) }
  }
  function focus(w) {
    act(async () => (await api.windowOp(w.id,'focus')) ? '' : 'Window closed or moved. Choose another.')
  }
  return <aside className="desk-tools" aria-label="Workspace tools">
    <section className="card recent">
      <div className="rail-head"><Layers size={16} aria-hidden/><h2>Quick restore</h2>
        <button className="quiet" onClick={() => navigate('workspaces')}>Manage <ArrowUpRight size={14} aria-hidden/></button>
      </div>
      {!layouts.length && <div className="rail-empty"><p>Keep your current windows together.</p>
        <button className="btn" onClick={() => navigate('workspaces')}>Save a workspace</button></div>}
      {layouts.map(l => <div className="recent-item" key={l.name}>
        <span>{l.name === pinned ? <Pin size={13} aria-label="Pinned"/> : stars.includes(l.name) ? <Star size={13} aria-label="Favorite"/> : null}<b title={l.name}>{l.name}</b>
          <small>{l.windows} window{l.windows === 1 ? '' : 's'} · {l.displays} display{l.displays === 1 ? '' : 's'}</small></span>
        <button className="btn" disabled={busy} aria-label={'Apply ' + l.name} title="Arrange open windows"
          onClick={() => act(async () => {
            const n = await api.layoutApply(l.name)
            return n ? 'Arranged ' + n + (n === 1 ? ' window' : ' windows') : 'Open an app from this layout first.'
          })}>Apply</button>
      </div>)}
      {notice && <p className="rail-note" role="status">{notice}</p>}
    </section>
    <section className="card finder">
      <div className="rail-head"><Monitor size={16} aria-hidden/><h2>Open windows</h2><small>{visible.length}</small></div>
      <label className="rail-search"><Search size={15} aria-hidden/>
        <input type="search" aria-label="Filter windows" placeholder="App, window or display" value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter' && visible.length && !e.nativeEvent.isComposing) { e.preventDefault(); focus(visible[0]) }
            if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
          }}/>
      </label>
      <div className="window-list">
        {!visible.length && <p role="status">{query ? 'No matching windows.' : 'Open an app to see it here.'}</p>}
        {visible.map(w => {
          const title = w.title || appName(w.exe)
          const icon = icons(w.exe)
          return <div key={w.id} className="found">
            <button className="pick-window" aria-pressed={selected === w.id}
              onClick={() => select(w.id)} title={title}>
              {icon ? <img src={icon} alt=""/> : <i aria-hidden data-initial={appName(w.exe)[0]?.toUpperCase()}/>}
              <span><b><span className="sr-only">Edit </span>{title}</b><small>{displayName(w.strip,w.si)} · {w.col.width}%</small></span>
            </button>
            <button disabled={busy} className="quiet" aria-label={'Switch to ' + title} title="Switch to window"
              onClick={() => focus(w)}><ArrowUpRight size={16} aria-hidden/></button>
          </div>
        })}
      </div>
    </section>
  </aside>
}
