// The picture of a display, and the controls for one window in it.
import { useRef, type KeyboardEvent } from 'react'
import { AlignCenter, ArrowLeft, ArrowRight, Columns2, Layers2, Maximize2, MonitorUp, PanelLeft, PanelRight, PictureInPicture2, PanelsTopLeft, Pin, Ungroup, Wind, type LucideIcon } from 'lucide-react'
import { appName } from './lib.ts'
import { useStore } from './store.tsx'
import type { Column, Strip, Win } from './types.ts'
import { AppIcon, Choice, Keys } from './ui.tsx'

export interface Spot { strip: Strip; column: Column; index: number; win: Win }

export function useTitle() {
  const { privacy } = useStore()
  return (w: Win) => privacy ? appName(w.exe) : w.title || appName(w.exe)
}

export function Stage({ strip, title, selected, onSelect, onOpen, onShow }: {
  strip: Strip; title: string; selected: string | undefined
  onSelect: (id: string) => void; onOpen: (id: string) => void; onShow: (workspace: number) => void
}) {
  const { settings } = useStore()
  const name = useTitle()
  const windows = useRef<HTMLDivElement>(null)
  // Show the workspaces that hold something, have a name or are on screen.
  const used = Array.from({ length: 9 }, (_, i) => i + 1).filter(n =>
    n === strip.workspace || settings.workspaceNames[n] || strip.workspaces.some(([w]) => w === n))

  function arrows(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    const all = [...windows.current!.querySelectorAll<HTMLButtonElement>('button')]
    const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + step]
    if (!next) return
    e.preventDefault()
    next.focus()
    next.click()
  }

  return <div className="stage">
    <div className="stage-head">
      <h2>{title}</h2>
      <div className="pills" role="group" aria-label={`Workspaces on ${title}`}>
        {used.map(n => {
          const label = settings.workspaceNames[n]
          const count = strip.workspaces.find(([w]) => w === n)?.[1] ?? 0
          return <button key={n} aria-current={n === strip.workspace ? 'true' : undefined} title={`${count} window${count === 1 ? '' : 's'}`}
            onClick={() => onShow(n)}><b>{n}</b>{label}</button>
        })}
      </div>
    </div>
    {strip.columns.length === 0
      ? <p className="stage-empty">No windows here yet. Open an app and it joins the strip.</p>
      : <div className="windows" ref={windows} role="group" aria-label="Windows, left to right" onKeyDown={arrows}>
        {strip.columns.map((column, i) => <div key={column.windows.map(w => w.id).join()} className="column" style={{ flexGrow: column.width }}>
          {column.windows.map((w, j) => <button key={w.id} className={'window' + (strip.focused === i && w.active ? ' focused' : '') + (column.tabbed && !w.active ? ' tab' : '')}
            aria-pressed={w.id === selected} title={`${name(w)}. Double-click to switch to it.`} onClick={() => onSelect(w.id)} onDoubleClick={() => onOpen(w.id)}>
            <span className="bar"><AppIcon exe={w.exe}/><span className="window-title">{name(w)}</span>
              {w.attention && <span className="attention" role="img" aria-label="Wants your attention"/>}
              {j === 0 && <small>{column.pinned ? <Pin size={14} role="img" aria-label={`Pinned to the ${column.pinned}`}/> : column.width + '%'}</small>}</span>
            <span className="lines" aria-hidden/>
          </button>)}
        </div>)}
      </div>}
  </div>
}

const WIDTHS = [[25, '¼'], [33, '⅓'], [50, '½'], [66, '⅔'], [75, '¾'], [100, 'Full']] as const

export function Inspector({ spot, act, displays, onSave }: {
  spot: Spot | undefined; act: (id: string | undefined, op: string, value?: number) => Promise<boolean>; displays: number; onSave: () => void
}) {
  const { settings, update, say, keyFor } = useStore()
  const name = useTitle()
  if (!spot) return <aside className="inspector" aria-label="Selected window"><h2>No window selected</h2><p>Open an app to see what you can do with it.</p></aside>
  const { win, column, index, strip } = spot
  const alone = column.windows.length < 2
  const rule = settings.rules.find(r => !r.titleContains && r.app.toLowerCase() === win.exe.toLowerCase())
  const others = settings.rules.filter(r => r !== rule)

  const actions: [op: string, label: string, icon: LucideIcon, off?: boolean, on?: boolean][] = [
    ['move-left', 'Move left', ArrowLeft, index === 0],
    ['move-right', 'Move right', ArrowRight, index === strip.columns.length - 1],
    ['toggle-full', 'Full width', Maximize2, false, column.width >= 99],
    ['center', 'Center', AlignCenter],
    ['stack-left', 'Stack left', Layers2, index === 0],
    ['stack-right', 'Stack right', Layers2, index === strip.columns.length - 1],
    ['pop-out', 'Pop out of stack', Ungroup, alone],
    ['toggle-tabs', 'Stack as tabs', PanelsTopLeft, alone, column.tabbed],
    ['pin-left', 'Pin to left edge', PanelLeft, false, column.pinned === 'left'],
    ['pin-right', 'Pin to right edge', PanelRight, false, column.pinned === 'right'],
    ['toggle-float', 'Float', Wind],
    ['mini', 'Mini window', PictureInPicture2],
    ['set-scratchpad', 'Use as scratchpad', Columns2],
    ['next-display', 'Send to next display', MonitorUp, displays < 2],
  ]

  return <aside className="inspector" aria-label="Selected window">
    <header><AppIcon exe={win.exe}/><div><h2 title={name(win)}>{name(win)}</h2>
      <p>{appName(win.exe)}, column {index + 1} of {strip.columns.length}</p></div></header>
    <button className="wide" onClick={() => void act(win.id, 'focus')}>Switch to this window</button>
    <div className="inspector-part">
      <Choice label="Column width" value={WIDTHS.find(([w]) => Math.abs(w - column.width) <= 1)?.[0] ?? null} options={WIDTHS} onChange={w => void act(win.id, 'width', w)}/>
    </div>
    <ul className="actions">
      {actions.filter(a => !a[3]).map(([op, label, Icon, , on]) => <li key={op}>
        <button aria-pressed={on} onClick={() => void act(win.id, op)}><Icon size={16} aria-hidden/><span>{label}</span>{keyFor(op) && <Keys combo={keyFor(op)}/>}</button>
      </li>)}
    </ul>
    <label className="field">Send to workspace
      <select value="" onChange={e => void act(win.id, 'send-to-workspace-' + e.target.value)}>
        <option value="" disabled>Choose one</option>
        {Array.from({ length: 9 }, (_, i) => i + 1).filter(n => n !== strip.workspace).map(n =>
          <option key={n} value={n}>{n}{settings.workspaceNames[n] ? `, ${settings.workspaceNames[n]}` : ''}</option>)}
      </select>
    </label>
    {win.exe && <div className="inspector-part">
      <h3>Every time {appName(win.exe)} opens</h3>
      <div className="buttons">
        {rule ? <button onClick={() => update({ rules: others }, true)}>Remove its rule</button> : <>
          <button onClick={() => { update({ rules: [...others, { app: win.exe, action: 'width', value: column.width }] }, true); say(`${appName(win.exe)} will open at ${column.width}%`) }}>Use {column.width}%</button>
          <button onClick={() => { update({ rules: [...others, { app: win.exe, action: 'float', value: null }] }, true); say(`${appName(win.exe)} won’t be tiled from now on`) }}>Never tile it</button>
        </>}
      </div>
    </div>}
    <button className="primary wide" onClick={onSave}>Save this layout</button>
  </aside>
}
