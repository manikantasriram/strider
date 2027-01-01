import { useEffect, useState } from 'react'
import { api } from './api.ts'
import { appName, displayName, plural } from './lib.ts'
import { useStore, useStrips } from './store.tsx'
import { Choice, Keys, PageHead, Row, Section, useIcons, AppIcon } from './ui.tsx'
import { useTitle } from './Stage.tsx'

export default function Workspaces() {
  const { settings, update, paused, attempt, keyFor, report, refreshReport } = useStore()
  const { strips, refresh } = useStrips(paused)
  const title = useTitle()
  const [display, setDisplay] = useState('')
  const [pick, setPick] = useState('')
  const strip = strips?.find(s => s.display === display) ?? strips?.find(s => s.primary) ?? strips?.[0]
  const windows = (strips ?? []).flatMap(s => s.columns.flatMap(c => c.windows))
  useIcons(windows)
  useEffect(() => { if (strips) void refreshReport().catch(() => {}) }, [strips]) // eslint-disable-line react-hooks/exhaustive-deps
  const scratch = report.scratchpad
  const again = () => setTimeout(() => { void refresh(); void refreshReport() }, 280)

  return <>
    <PageHead title="Workspaces">Nine per display. Only one shows at a time; the rest keep their windows, arranged, out of sight.</PageHead>
    {strips && strips.length > 1 && strip && <Choice label="Display" value={strip.display} onChange={setDisplay}
      options={strips.map((s, i) => [s.display, displayName(s, i)] as const)}/>}
    <ol className="workspace-grid">
      {Array.from({ length: 9 }, (_, i) => i + 1).map(n => {
        const count = strip?.workspaces.find(([w]) => w === n)?.[1] ?? 0
        const here = strip?.workspace === n
        return <li key={n} className={here ? 'here' : undefined}>
          <div className="workspace-top"><b>{n}</b><Keys combo={keyFor(`workspace-${n}`)}/></div>
          <input aria-label={`Name of workspace ${n}`} placeholder="No name" maxLength={24} value={settings.workspaceNames[n] ?? ''}
            onChange={e => update({ workspaceNames: { ...settings.workspaceNames, [n]: e.target.value } })}/>
          <div className="workspace-bottom"><span>{count ? plural(count, 'window') : 'Empty'}</span>
            <button disabled={paused || !strip || here} onClick={() => void attempt(async () => {
              if (!await api.showWorkspace(strip!.display, n)) throw Error('That workspace can’t be shown right now.')
              await refresh()
            })}>{here ? 'Showing' : 'Show'}</button></div>
        </li>
      })}
    </ol>
    <p className="hint">Send the window you’re using to another workspace with <Keys combo={keyFor('send-to-workspace-1')}/> to <Keys combo="9"/>. Pausing or quitting Strider brings every window back.</p>

    <Section title="Scratchpad" hint="One window that appears on top of everything with a key press, and hides with the same key.">
      {scratch ? <Row label={appName(scratch[1])} sub={scratch[2] ? 'On screen now' : 'Hidden'}>
        <button onClick={() => void attempt(async () => { await api.showScratchpad(!scratch[2]); again() })}>{scratch[2] ? 'Hide' : 'Show'}</button>
        <button className="quiet" onClick={() => void attempt(async () => { await api.windowOp(scratch[0], 'mini'); again() })}>Tile it again</button>
      </Row> : <Row label="Choose a window" sub={paused ? 'Resume tiling first.' : undefined}>
        <select aria-label="Window for the scratchpad" value={pick} disabled={!windows.length} onChange={e => setPick(e.target.value)}>
          <option value="" disabled>{windows.length ? 'Choose a window' : 'No windows open'}</option>
          {windows.map(w => <option key={w.id} value={w.id}>{title(w)}</option>)}
        </select>
        <button className="primary" disabled={!windows.some(w => w.id === pick)} onClick={() => void attempt(async () => {
          if (!await api.windowOp(pick, 'set-scratchpad')) throw Error('That window has closed.')
          again()
        })}>Use as scratchpad</button>
      </Row>}
      <Row label="Show or hide it"><Keys combo={keyFor('scratchpad')}/></Row>
      <Row label="Make the window you’re using the scratchpad"><Keys combo={keyFor('set-scratchpad')}/></Row>
    </Section>

    {windows.length > 0 && <Section title={`On screen now${strips!.length > 1 ? ', all displays' : ''}`}>
      {windows.map(w => <Row key={w.id} label={<span className="with-icon"><AppIcon exe={w.exe}/>{title(w)}</span>}>
        <button onClick={() => void attempt(async () => { if (!await api.windowOp(w.id, 'focus')) throw Error('That window has closed.') })}>Switch to it</button>
      </Row>)}
    </Section>}
  </>
}
