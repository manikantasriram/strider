// First run. Every step does the real thing on real windows, and every step can be passed.
import { useEffect, useRef, useState } from 'react'
import { api, errorText } from './api.ts'
import { focusedWindow, layoutKey } from './lib.ts'
import { useStore } from './store.tsx'
import { Choice, Dialog, Keys, Switch } from './ui.tsx'

const STEPS = ['Welcome', 'Your windows are a strip', 'See them all at once', 'Nine workspaces', 'Keep this arrangement']

export default function Tour({ onDone }: { onDone: () => void }) {
  const { settings, update, keyFor, paused } = useStore()
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [bad, setBad] = useState(false)
  const [grid, setGrid] = useState(false)
  const [name, setName] = useState('')
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { body.current?.focus() }, [step])

  async function run(what: () => Promise<string>) {
    setBusy(true)
    setNote('')
    setBad(false)
    try {
      if (paused) throw Error('Tiling is paused. Resume it from the tray icon first.')
      setNote(await what())
    } catch (e) { setNote(errorText(e)); setBad(true) } finally { setBusy(false) }
  }
  /** Act on the busiest display: on the window in focus, or the one after it. */
  async function act(op: string, next = false) {
    const strip = (await api.getStrips()).filter(s => s.columns.length > 1).sort((a, b) => Number(b.primary) - Number(a.primary))[0]
    if (!strip) throw Error('Open two windows on the same display, then try again.')
    const win = next ? strip.columns[((strip.focused ?? 0) + 1) % strip.columns.length]!.windows[0] : focusedWindow(strip)
    if (!win || !await api.windowOp(win.id, op)) throw Error('That window has closed. Try again.')
  }
  function to(n: number) { setNote(''); setBad(false); setStep(n) }
  const last = step === STEPS.length - 1

  return <Dialog title={STEPS[step]!} onClose={onDone} busy={busy} className="tour-dialog">
    <div className="tour-card" key={step}>
      <p className="tour-step">Step {step + 1} of {STEPS.length}</p>
      <div ref={body} tabIndex={-1} className="tour-body">
      {step === 0 && <>
        <p>Strider places your windows side by side and keeps them that way. Nothing overlaps, and you move around with the keyboard.</p>
        <div className="card">
          <div className="row"><div className="row-text"><div className="row-label">Theme</div></div><Choice label="Theme" value={settings.theme} options={[['system', 'Same as Windows'], ['light', 'Light'], ['dark', 'Dark']]} onChange={theme => update({ theme }, true)}/></div>
          <Switch label="Use CapsLock as the Strider key" sub="Shift+CapsLock still turns capitals on and off." checked={settings.capsLayer} onChange={capsLayer => update({ capsLayer }, true)}/>
        </div></>}
      {step === 1 && <>
        <p>New windows join on the right. When they don’t all fit, the strip slides to the one you want. No window is squeezed.</p>
        <p><Keys combo={keyFor('focus-left')}/> <Keys combo={keyFor('focus-right')}/></p>
        <button className="btn" disabled={busy} onClick={() => void run(async () => { await act('focus', true); return 'That was the next window in the strip.' })}>Slide to the next window</button></>}
      {step === 2 && <>
        <p>The grid fits every window on one screen. Press the key again to change the grid, and undo to go back.</p>
        <p><Keys combo={keyFor('bento')}/> <Keys combo={keyFor('undo')}/></p>
        <button className="btn" disabled={busy} onClick={() => void run(async () => {
          await act(grid ? 'undo' : 'bento')
          setGrid(!grid)
          return grid ? 'Back to the strip.' : 'Every window is on screen.'
        })}>{grid ? 'Undo the grid' : 'Show the grid'}</button></>}
      {step === 3 && <>
        <p>Give each kind of work its own set of windows. The others wait out of sight, exactly as you left them.</p>
        <p><Keys combo={keyFor('workspace-1')}/> to <Keys combo={keyFor('workspace-9')}/></p>
        <label className="tour-name">What do you do most? This names workspace 1.
          <input className="layout-name" maxLength={24} placeholder="Build" value={settings.workspaceNames[1] ?? ''} onChange={e => update({ workspaceNames: { ...settings.workspaceNames, 1: e.target.value } })}/></label></>}
      {last && <>
        <p>Save how your windows are arranged now. You can restore it from the tray, or from Workspaces, when those apps are open.</p>
        <form onSubmit={e => { e.preventDefault(); void run(async () => {
          const label = name.trim()
          if (!layoutKey(label)) throw Error('Use at least one letter or number.')
          if ((await api.layoutsList()).some(l => layoutKey(l.name) === layoutKey(label))) throw Error('You already have a layout with that name.')
          await api.layoutSave(label)
          setName('')
          return `Saved ${label}.`
        }) }} className="layout-form"><input className="layout-name" aria-label="Layout name" placeholder="Coding" maxLength={40} value={name} onChange={e => setName(e.target.value)}/><button className="btn" disabled={busy || !name.trim()}>Save layout</button></form>
        <p>Hold {settings.capsLayer ? 'CapsLock' : 'Ctrl+Alt'} for a second at any time to see every shortcut.</p></>}
      <p role="status" className={bad ? 'bad-text' : 'small'}>{note}</p>
      </div>
      <div className="btn-row tour-actions">
        {!last && <button className="btn" disabled={busy} onClick={onDone}>Skip tour</button>}
        {step > 0 && <button className="btn" disabled={busy} onClick={() => to(step - 1)}>Back</button>}
        <button className="btn primary" disabled={busy} onClick={() => last ? onDone() : to(step + 1)}>{last ? 'Finish' : 'Next'}</button>
      </div>
    </div>
  </Dialog>
}
