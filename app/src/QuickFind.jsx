import { useEffect, useRef, useState } from 'react'
import { AppWindow, ArrowUpRight, CornerDownLeft, LayoutDashboard, PanelsTopLeft, Search, Undo2, X } from 'lucide-react'
import { api } from './api'
import { appName, displayName, focusedId, matches, orderedLayouts, readFavorites } from './workspace'

export default function QuickFind({ pages, navigate, enabled, onClose, onChange, privacy, standalone }) {
  const dialog = useRef(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    modal.querySelector("input")?.focus()
    let disposed = false
    if (enabled) {
      Promise.all([api.getStrips(), api.layoutsList()]).then(([strips, layouts]) => {
        if (!disposed) setData({ strips, layouts: orderedLayouts(layouts, readFavorites()) })
      }).catch(() => { if (!disposed) setError('Could not load windows. Settings are still available.') })
    }
    return () => { disposed = true; modal.close() }
  }, [enabled])

  const options = pages.map(page => ({
    icon: page.icon, label: page.label, detail: 'Settings', keys: page.keys,
    run: () => navigate(page.id),
  }))
  if (data && enabled) {
    for (const layout of data.layouts) {
      options.push({
        icon: PanelsTopLeft, label: layout.name, detail: 'Apply layout', keys: 'saved ' + layout.apps,
        run: async () => {
          const count = await api.layoutApply(layout.name)
          if (!count) throw new Error('Open an app from this layout, then try again.')
          return 'Applied ' + layout.name + ' to ' + count + (count === 1 ? ' window' : ' windows')
        },
      })
    }
    data.strips.forEach((strip, i) => {
      const name = displayName(strip, i)
      const id = focusedId(strip)
      if (!id) return
      for (const [op, label, Icon] of [['focus-mode', strip.focusing ? 'Exit Focus' : 'Focus mode', PanelsTopLeft], ['undo', 'Undo layout change', Undo2], ['bento', 'Bento grid', LayoutDashboard]]) {
        if (op === 'bento' && (strip.mode !== 'strip' || strip.columns.length < 2)) continue
        options.push({
          icon: Icon, label, detail: name, keys: 'arrange windows',
          run: async () => {
            if (!await api.windowOp(id, op)) throw new Error('The display changed. Reopen search.')
          },
        })
      }
      for (const win of strip.columns.flatMap(column => column.windows)) {
        options.push({
          icon: AppWindow, label: privacy ? appName(win.exe) : win.title || win.exe || 'Untitled window',
          detail: appName(win.exe) + ' · ' + name, keys: win.exe + ' switch focus window',
          run: async () => {
            if (!await api.windowOp(win.id, 'focus')) throw new Error('This window is no longer available.')
          },
        })
      }
    })
  }
  const filtered = options.filter(item => matches([item.label, item.detail, item.keys].join(' '), query))
  const current = Math.min(selected, filtered.length - 1)
  useEffect(() => {
    if (current >= 0) dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [current, query, data])

  async function choose(item) {
    if (busy || !item) return
    setBusy(true)
    try {
      const result = await item.run()
      if (item.detail !== 'Settings') onChange(result)
      if (!standalone || item.detail !== 'Settings') onClose()
    } catch (e) { setError(e.message || String(e)); setBusy(false) }
  }

  return <dialog ref={dialog} className="quick-find" aria-label="Quick search"
    onCancel={e => { e.preventDefault(); if (!busy) onClose() }}
    onClick={e => { if (!busy && e.target === dialog.current) onClose() }}>
    <div>
      <div className="find-input">
        <Search size={18} aria-hidden/>
        <input autoFocus type="text" role="combobox" aria-label="Find windows, layouts and settings"
          aria-controls="find-list" aria-expanded="true" aria-autocomplete="list"
          aria-activedescendant={current >= 0 ? 'find-' + current : undefined}
          placeholder="Find windows, layouts and settings…" value={query}
          onChange={e => { setQuery(e.target.value); setSelected(0) }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') { e.preventDefault(); choose(filtered[current]) }
            if (['ArrowDown','ArrowUp'].includes(e.key) && filtered.length) {
              e.preventDefault()
              setSelected((current + (e.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length)
            }
          }}/>
        <button className="btn icon" disabled={busy} aria-label="Close search" onClick={onClose}><X aria-hidden/></button>
      </div>
      {error && <p className="find-notice" role="alert">{error}</p>}
      <div id="find-list" role="listbox" aria-label="Results" className="find-results" aria-busy={busy}>
        {filtered.map(({ label, detail, icon: Icon }, index) => (
          <div role="option" id={'find-' + index} key={index} aria-selected={current === index}
            onMouseDown={e => e.preventDefault()} onClick={() => choose(filtered[index])}>
            <Icon size={16} aria-hidden/><span>{label}</span><small>{detail}</small><ArrowUpRight size={14} aria-hidden/>
          </div>
        ))}
      </div>
      {!filtered.length && <p className="find-notice" role="status">{!data && enabled && !error ? 'Loading windows…' : 'No matches. Try an app name or a setting.'}</p>}
      <div className="find-footer"><span>{enabled ? '↑ ↓  Navigate' : 'Tiling paused · Settings only'}</span><span><CornerDownLeft size={13} aria-hidden/> Select</span><span>Esc  Close</span></div>
    </div>
  </dialog>
}
