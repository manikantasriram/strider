// Find a window, run an action, restore a layout or open a page.
import { useEffect, useId, useRef, useState } from 'react'
import { AppWindow, ArrowUpRight, CornerDownLeft, Layers, LayoutDashboard, Search, Wand2, X, type LucideIcon } from 'lucide-react'
import { api, errorText, isBar } from './api.ts'
import { appName, displayName, focusedWindow, matches, orderedLayouts, plural, readList } from './lib.ts'
import { useStore, type PageId } from './store.tsx'
import type { Layout, Strip } from './types.ts'
import { Keys } from './ui.tsx'
import { PAGES } from './App.tsx'

interface Item { icon: LucideIcon; label: string; detail: string; find: string; keys?: string; run: () => Promise<string | void> }

/** Actions for the window in focus, by the name people would look for. */
const ACTIONS: [op: string, label: string, find: string][] = [
  ['overview', 'Overview', 'see every window'],
  ['bento', 'Bento grid', 'arrange fit all'],
  ['pop-out-all', 'Side by side', 'pop out all ungrid'],
  ['fill', 'Fill the screen', '2 3 4 windows'],
  ['toggle-full', 'Full width', 'maximize'],
  ['center', 'Center', 'middle'],
  ['focus-mode', 'Focus mode', 'dim distraction'],
  ['toggle-float', 'Float', 'stop tiling this window'],
  ['next-display', 'Send to next display', 'monitor'],
  ['undo', 'Undo', 'last layout change back'],
]

export default function Finder({ onClose, onPage }: { onClose: () => void; onPage: (page: PageId) => void }) {
  const { paused, privacy, keyFor, say, settings } = useStore()
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useId()
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<{ strips: Strip[]; layouts: Layout[] }>({ strips: [], layouts: [] })

  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    if (!paused) {
      Promise.all([api.getStrips(), api.layoutsList()])
        .then(([strips, layouts]) => setData({ strips, layouts: orderedLayouts(layouts, readList('layoutStars')) }))
        .catch(() => setError('Strider couldn’t read your windows. Pages still work.'))
    }
    return () => d.close()
  }, [paused])

  const items: Item[] = []
  data.strips.forEach((strip, i) => {
    for (const w of strip.columns.flatMap(c => c.windows)) {
      items.push({
        icon: AppWindow, label: privacy ? appName(w.exe) : w.title || appName(w.exe),
        detail: `${appName(w.exe)} · ${displayName(strip, i)}`, find: 'switch go to window ' + w.exe,
        run: async () => { if (!await api.windowOp(w.id, 'focus')) throw Error('That window has closed.') },
      })
    }
  })
  const main = data.strips.find(s => s.primary) ?? data.strips[0]
  const target = main && focusedWindow(main)
  if (target) {
    for (const [op, label, find] of ACTIONS) {
      items.push({
        icon: Wand2, label, detail: 'Action', find: 'run ' + find, keys: keyFor(op),
        run: async () => { if (!await api.windowOp(target.id, op)) throw Error('That didn’t work: the window has moved or closed.') },
      })
    }
  }
  if (main) {
    for (let n = 1; n <= 9; n++) {
      const name = settings.workspaceNames[n]
      items.push({
        icon: Layers, label: name ? `Workspace ${n}, ${name}` : `Workspace ${n}`, detail: 'Show', find: 'switch', keys: keyFor(`workspace-${n}`),
        run: async () => { await api.showWorkspace(main.display, n) },
      })
    }
  }
  for (const l of data.layouts) {
    items.push({
      icon: LayoutDashboard, label: l.name, detail: 'Apply layout', find: 'saved arrange ' + l.apps,
      run: async () => {
        const n = await api.layoutApply(l.name)
        if (!n) throw Error(`Open an app from ${l.name} first.`)
        return `Applied ${l.name} to ${plural(n, 'window')}`
      },
    })
  }
  for (const p of PAGES) items.push({ icon: p.icon, label: p.label, detail: 'Settings', find: 'settings ' + p.find, run: async () => onPage(p.id) })

  const shown = items.filter(i => matches(`${i.label} ${i.detail} ${i.find}`, query)).slice(0, 60)
  const current = Math.min(chosen, shown.length - 1)
  useEffect(() => {
    dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [current, query])

  async function run(item: Item | undefined) {
    if (busy || !item) return
    setBusy(true)
    try {
      const text = await item.run()
      if (text) say(text)
      // Opening a page from the small bar already closes it.
      if (!(isBar && item.detail === 'Settings')) onClose()
    } catch (e) { setError(errorText(e)); setBusy(false) }
  }

  return <dialog ref={dialog} className="quick-find" aria-label="Quick search"
    onCancel={e => { e.preventDefault(); if (!busy) onClose() }}
    onClick={e => { if (!busy && e.target === dialog.current) onClose() }}>
    <div>
      <div className="find-input">
        <Search size={18} aria-hidden/>
        <input autoFocus role="combobox" aria-expanded="true" aria-controls={list} aria-autocomplete="list" spellCheck={false}
          aria-label="Find windows, layouts and settings" aria-activedescendant={current >= 0 ? `${list}-${current}` : undefined}
          placeholder="Find windows, layouts and settings…" value={query}
          onChange={e => { setQuery(e.target.value); setChosen(0); setError('') }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]
            if (e.key === 'Enter') { e.preventDefault(); void run(shown[current]) }
            else if (step && shown.length) {
              e.preventDefault()
              setChosen(Math.abs(step) === 1 ? (current + step + shown.length) % shown.length : Math.max(0, Math.min(shown.length - 1, current + step)))
            }
          }}/>
        <button className="btn icon" disabled={busy} aria-label="Close search" onClick={onClose}><X aria-hidden/></button>
      </div>
      {error && <p className="find-notice bad-text" role="alert">{error}</p>}
      <div id={list} role="listbox" aria-label="Results" className="find-results" aria-busy={busy}>
        {shown.map((item, i) => <div key={i} id={`${list}-${i}`} role="option" aria-selected={i === current}
          onMouseDown={e => e.preventDefault()} onClick={() => void run(item)}>
          <item.icon size={16} aria-hidden/><span>{item.label}</span>
          {item.keys ? <Keys combo={item.keys}/> : <small>{item.detail}</small>}<ArrowUpRight size={14} aria-hidden/>
        </div>)}
      </div>
      {!shown.length && <p className="find-notice" role="status">No matches for “{query}”. Try an app name or a setting.</p>}
      <div className="find-footer" aria-hidden><span>{paused ? 'Tiling paused · Settings only' : '↑ ↓  Navigate'}</span><span><CornerDownLeft size={13}/> Select</span><span>Esc  Close</span></div>
    </div>
  </dialog>
}
