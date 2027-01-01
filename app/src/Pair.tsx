import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { api, errorText } from './api.ts'
import { appName, displayName, pairable, splitText, suggest, type Template } from './lib.ts'
import { useStore } from './store.tsx'
import type { Strip } from './types.ts'
import { Dialog } from './ui.tsx'
import { useTitle } from './Stage.tsx'

/** Choose two windows and how they share the screen. Nothing moves until "Pair windows". */
export function PairDialog({ strips, display, template, onClose, onDone }: {
  strips: Strip[]; display?: string; template?: Template; onClose: () => void; onDone: () => void
}) {
  const { say } = useStore()
  const title = useTitle()
  const start = (i: number): [string, string] => {
    const open = pairable(strips[i])
    return (template && suggest(strips[i], template)) || [open[0]?.id ?? '', open[1]?.id ?? '']
  }
  const [at, setAt] = useState(() => {
    const wanted = display ? strips.findIndex(s => s.display === display) : strips.findIndex(s => template && suggest(s, template))
    return Math.max(0, wanted)
  })
  const [pair, setPair] = useState(() => start(at))
  const [percent, setPercent] = useState(template?.split ?? 50)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const strip = strips[at]
  const open = pairable(strip)
  const [a, b] = pair.map(id => open.find(w => w.id === id))
  const ready = open.length > 1 && a && b && a.id !== b.id

  async function apply() {
    setBusy(true)
    setError('')
    try {
      if (!await api.pairWindows(pair[0], pair[1], percent)) throw Error('Leave focus mode and check that both windows are still open.')
      onDone()
      onClose()
    } catch (e) { setError(errorText(e)); setBusy(false) }
  }
  const choose = (i: 0 | 1, label: string) => <label className="field">{label}
    <select value={pair[i]} onChange={e => setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>
      {open.map(w => <option key={w.id} value={w.id} disabled={w.id === pair[1 - i]}>{title(w)}</option>)}
    </select>
  </label>

  return <Dialog title={template?.name ?? 'Pair two windows'} onClose={onClose} busy={busy} className="wide-dialog">
    {strips.length > 1 && <label className="field">Display
      <select value={at} onChange={e => { const i = Number(e.target.value); setAt(i); setPair(start(i)); setError('') }}>
        {strips.map((s, i) => <option key={s.display} value={i}>{displayName(s, i)}</option>)}
      </select></label>}
    {open.length < 2 ? <p>{strip?.mode === 'bento' ? 'The grid is on. Press Undo to leave it first.' : strip?.mode === 'zones' ? 'Turn zones off on this display first.'
      : 'Open two windows on this display first. Pinned windows can’t be paired.'}</p> : <>
      <div className="split" style={{ '--split': percent + '%' }}>
        <div aria-hidden><span>{appName(a?.exe)}<b>{percent}%</b></span><span>{appName(b?.exe)}<b>{100 - percent}%</b></span></div>
        <input type="range" aria-label="Left window width" min={25} max={75} value={percent} aria-valuetext={`${percent}% left, ${100 - percent}% right`} onChange={e => setPercent(Number(e.target.value))}/>
      </div>
      <div className="pair-fields">{choose(0, 'Left')}
        <button className="icon-button" aria-label="Swap sides" title="Swap sides" onClick={() => setPair([pair[1], pair[0]])}><ArrowLeftRight size={17} aria-hidden/></button>
        {choose(1, 'Right')}</div>
    </>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <div className="buttons end">
      <button className="quiet" onClick={() => navigator.clipboard.writeText(splitText(percent)).then(() => say('Split copied'), () => setError('Windows didn’t allow copying.'))}>Copy split</button>
      <button onClick={onClose} disabled={busy}>Cancel</button>
      <button className="primary" disabled={busy || !ready} onClick={() => void apply()}>Pair windows</button>
    </div>
  </Dialog>
}
