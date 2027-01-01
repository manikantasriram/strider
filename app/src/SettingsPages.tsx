import { useEffect, useMemo, useState } from 'react'
import { api, errorText, isTauri } from './api.ts'
import { plural } from './lib.ts'
import { useStore } from './store.tsx'
import type { Diagnostics as Scan, Edges, Layout, UpdatePrefs, UpdateStatus } from './types.ts'
import { Choice, Dialog, Keys, Mark, PageHead, Row, Section, Slider, Switch } from './ui.tsx'
import { LayoutLinks } from './Rules.tsx'

const SWIPES: [fingers: number, way: string, what: string][] = [
  [3, 'left or right', 'Scroll the strip'], [3, 'up', 'Overview, and down to close it'], [4, 'left or right', 'Move the window'],
  [4, 'up', 'Fit every window in a grid'], [4, 'down', 'Put every window side by side again'],
]

export function General({ autostart, setAutostart }: { autostart: boolean; setAutostart: (on: boolean) => void }) {
  const { settings, update, paused, setPaused, attempt, adopt, keyFor } = useStore()
  const [touchpad, setTouchpad] = useState(true)
  const [width, setWidth] = useState('')
  const [restoring, setRestoring] = useState(false)
  const edges = settings.reservedEdges
  const edge = (patch: Partial<Edges>) => update({ reservedEdges: { ...edges, ...patch } })
  useEffect(() => { api.touchpadStatus().then(s => setTouchpad(s.present)).catch(() => {}) }, [])

  return <>
    <PageHead title="Settings"/>
    <Section title="Startup">
      <Switch label="Start Strider with Windows" checked={autostart} onChange={on => void attempt(async () => setAutostart(await api.setAutostart(on)))}/>
      <Switch label="Bring my layout back after a restart" sub="Order, widths, stacks, tabs and workspaces." checked={settings.restoreSession} onChange={restoreSession => update({ restoreSession }, true)}/>
      <Row label="Quit Strider" sub="Puts your windows back. Closing this window keeps Strider running in the tray."><button onClick={() => void attempt(() => api.quit())}>Quit</button></Row>
    </Section>
    <Section title="Pausing">
      <Switch label="Pause tiling" sub="Puts every window back until you resume." checked={paused} onChange={on => void attempt(async () => setPaused(await api.setPaused(on)))}/>
      <Row label="Pause for a while" sub="Tiling comes back by itself.">{[15, 30, 60].map(n =>
        <button key={n} disabled={paused} onClick={() => void attempt(async () => setPaused(await api.pauseFor(n)))}>{n} minutes</button>)}</Row>
      <Switch label="Pause during calls and slideshows" sub="Recognizes Zoom, Teams, Meet and PowerPoint by their English window titles. Nothing leaves this PC."
        checked={settings.autoMeetings} onChange={autoMeetings => update({ autoMeetings }, true)}/>
    </Section>
    <Section title="Moving around">
      <Row label="Bring the focused window"><Choice label="Bring the focused window" value={settings.align} options={[['edge', 'Just into view'], ['center', 'To the center'], ['overflow', 'To the center if the strip is too wide']]} onChange={align => update({ align }, true)}/></Row>
      <Switch label="Focus follows the mouse" sub="Point at a window to use it." checked={settings.focusFollowsMouse} onChange={focusFollowsMouse => update({ focusFollowsMouse }, true)}/>
      <Switch label="Mouse follows focus" sub="The pointer jumps to the window you switch to." checked={settings.mouseFollowsFocus} onChange={mouseFollowsFocus => update({ mouseFollowsFocus }, true)}/>
      <Switch label="Scroll the strip with Ctrl+Alt and the wheel" checked={settings.scrollPan} onChange={scrollPan => update({ scrollPan }, true)}/>
    </Section>
    <Section title="Touchpad" hint={touchpad ? undefined : 'No precision touchpad found on this PC. Swipes need one.'}>
      <Switch label="Three and four finger swipes" checked={settings.gestures} onChange={gestures => update({ gestures }, true)}/>
      {settings.gestures && <>
        <Row label="Turn off Windows’ own swipes once" sub="In touchpad settings, set three and four finger gestures to “Nothing”, so the two don’t fight."><button onClick={() => void attempt(() => api.openTouchpadSettings())}>Open touchpad settings</button></Row>
        {SWIPES.map(([n, way, what]) => <Row key={n + way} label={what}><span>{n} fingers {way}</span></Row>)}
      </>}
    </Section>
    <Section title="Widths" hint={<>The steps that <Keys combo={keyFor('width-up')}/> goes through.</>}>
      <div className="row"><ul className="chips">{settings.widthPresets.map(p => <li key={p}>{p}%
        <button aria-label={`Remove ${p}%`} disabled={settings.widthPresets.length < 2} onClick={() => update({ widthPresets: settings.widthPresets.filter(x => x !== p) }, true)}>×</button></li>)}</ul>
        <form className="row-control" onSubmit={e => {
          e.preventDefault()
          const n = Number(width)
          if (!settings.widthPresets.includes(n)) update({ widthPresets: [...settings.widthPresets, n].sort((a, b) => a - b) }, true)
          setWidth('')
        }}><input type="number" required min={5} max={300} className="short" aria-label="New width in percent" placeholder="40" value={width} onChange={e => setWidth(e.target.value)}/><button>Add width</button></form></div>
      <Switch label="Wider than the screen" sub="Adds 150% and 200%." checked={settings.widePresets} onChange={widePresets => update({ widePresets }, true)}/>
      <Switch label="Keep the original height" sub="Windows line up at the top instead of filling the height." checked={settings.keepOriginalHeight} onChange={keepOriginalHeight => update({ keepOriginalHeight }, true)}/>
    </Section>
    <Section title="Space kept free" hint="Strider never tiles here. Useful for a custom bar or a widget.">
      {(['top', 'bottom', 'left', 'right'] as const).map(side => <Slider key={side} label={side[0]!.toUpperCase() + side.slice(1)} value={edges[side]} min={0} max={400} step={4} zero="None" onChange={v => edge({ [side]: v })}/>)}
    </Section>
    <Section title="Backup" hint="One file with your settings, shortcuts, rules and saved layouts. Use it to move to another PC.">
      <Row label="Save a backup"><button onClick={() => void attempt(async () => {
        const file = await api.exportSettings()
        if (file) return `Saved ${file}`
      })}>Save to a file</button></Row>
      <Row label="Restore a backup" sub="Replaces your settings. Layouts you already have stay."><button onClick={() => setRestoring(true)}>Open a file</button></Row>
    </Section>
    {restoring && <Dialog title="Replace your settings?" onClose={() => setRestoring(false)}>
      <p>Your current settings, shortcuts and rules are replaced by the ones in the file. Saved layouts are added to yours.</p>
      <div className="buttons end"><button autoFocus onClick={() => setRestoring(false)}>Cancel</button>
        <button className="primary" onClick={() => { setRestoring(false); void attempt(async () => {
          const done = await api.importSettings()
          if (!done) return
          adopt(done.settings, done.report)
          return `Settings restored, with ${plural(done.layouts, 'layout')}.` + (done.skipped.length ? ` You already had ${done.skipped.join(', ')}.` : '')
        }) }}>Choose the file</button></div>
    </Dialog>}
  </>
}

export function Displays() {
  const { settings, update, report, refreshReport, attempt, keyFor } = useStore()
  const [skip, setSkip] = useState<string[]>([])
  const [profiles, setProfiles] = useState<Layout[]>([])
  const load = () => api.layoutsList().then(l => setProfiles(l.filter(x => x.name.startsWith('display profile')))).catch(() => {})
  useEffect(() => {
    void load()
    const tick = () => { if (!document.hidden) void refreshReport().catch(() => {}) }
    tick()
    const timer = setInterval(tick, 3500)
    return () => clearInterval(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const back = report.recoveryApps.filter(a => !skip.includes(a))

  return <>
    <PageHead title="Displays"/>
    <Section title="Connected now" hint={<>Move a window to the next display with <Keys combo={keyFor('next-display')}/>, or drag it there.</>}>
      {report.displays.map(d => <Switch key={d.name} label={d.primary ? 'Main display' : d.name.replace('\\\\.\\', '')} sub={`${d.size}, ${plural(d.windows, 'window')}`}
        checked={!settings.disabledDisplays.includes(d.name)} onChange={on => update({ disabledDisplays: on ? settings.disabledDisplays.filter(x => x !== d.name) : [...settings.disabledDisplays, d.name] }, true)}/>)}
    </Section>
    <Section title="When a display comes back">
      <Switch label="Ask me which apps to move back" sub="Otherwise Strider puts every window back by itself." checked={settings.previewReconnect} onChange={previewReconnect => update({ previewReconnect }, true)}/>
      {settings.previewReconnect && report.recoveryApps.length > 0 && <>
        {report.recoveryApps.map(a => <Switch key={a} label={a} checked={!skip.includes(a)} onChange={on => setSkip(on ? skip.filter(x => x !== a) : [...skip, a])}/>)}
        <div className="row"><button className="primary" disabled={!back.length} onClick={() => void attempt(async () => {
          const n = await api.recoverSelected(back)
          setSkip([])
          await refreshReport()
          return n ? `${plural(n, 'window')} moved back` : 'None of those apps are open'
        })}>Move them back</button></div>
      </>}
    </Section>
    <LayoutLinks key={report.displayKey} displayKey={report.displayKey}/>
    <Section title="Arrangements by display setup" hint="Used when no layout is linked to the displays you connect.">
      <Row label="Remember how things are now"><button onClick={() => void attempt(async () => { await api.saveDisplayProfile(); await load(); return 'Remembered for these displays' })}>Remember</button></Row>
      {profiles.map(p => <Row key={p.name} label={p.name.replace('display profile ', '')} sub={`${plural(p.windows, 'window')}: ${p.apps}`}>
        <button aria-label={`Forget ${p.name}`} onClick={() => void attempt(async () => { await api.layoutDelete(p.name); await load() })}>Forget</button></Row>)}
    </Section>
  </>
}

const VERDICTS = { tile: 'Can be tiled', float: 'Floats', ignore: 'Left alone' } as const

export function Diagnostics() {
  const { attempt } = useStore()
  const [scan, setScan] = useState<Scan | null>(null)
  const [show, setShow] = useState<'all' | keyof typeof VERDICTS>('all')
  const look = () => attempt(async () => setScan(await api.diagnostics()))
  useEffect(() => { void look() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const windows = scan?.windows ?? []
  const counts = useMemo(() => Object.fromEntries(Object.keys(VERDICTS).map(v => [v, windows.filter(w => w.verdict === v).length])), [windows])

  function report() {
    // Only counts, reasons and screen sizes: no titles, app names or paths.
    const reasons: Record<string, number> = {}
    for (const w of windows) {
      const key = `${w.verdict}: ${w.reason || 'eligible'}`
      reasons[key] = (reasons[key] ?? 0) + 1
    }
    return JSON.stringify({ type: 'Strider diagnostics', counts, reasons, monitors: scan!.monitors.map(({ name: _, ...m }) => m) }, null, 2)
  }
  return <>
    <PageHead title="Diagnostics" actions={<>
      <button onClick={() => void look()}>Scan again</button>
      <button disabled={!scan} onClick={() => void attempt(async () => { await navigator.clipboard.writeText(report()); return 'Report copied. It has no window titles or app names.' })}>Copy report</button></>}>
      How Strider sees your windows and displays. Nothing is moved.</PageHead>
    {scan && <>
      <Section title="Displays">{scan.monitors.map((m, i) => <Row key={i} label={m.primary ? 'Main display' : `Display ${i + 1}`} sub={`At ${m.x}, ${m.y}`}>
        <span>{m.width} × {m.height} at {m.scalePercent}%</span></Row>)}</Section>
      <section className="section" aria-labelledby="scan-title">
        <div className="section-head"><h2 id="scan-title">Windows</h2>
          <Choice label="Show" value={show} options={[['all', `All ${windows.length}`], ...Object.entries(VERDICTS).map(([v, label]) => [v, `${label} ${counts[v]}`] as [keyof typeof VERDICTS, string])]} onChange={setShow}/></div>
        <div className="table" tabIndex={0} role="region" aria-label="Windows found"><table>
          <thead><tr><th scope="col">App</th><th scope="col">Strider</th><th scope="col">Why</th><th scope="col">Display</th><th scope="col">Scale</th></tr></thead>
          <tbody>{windows.filter(w => show === 'all' || w.verdict === show).map((w, i) => <tr key={i}>
            <td>{w.app}</td><td>{VERDICTS[w.verdict]}</td><td>{w.reason || 'A normal app window'}</td><td>{w.monitor.replace('\\\\.\\', '')}</td><td>{Math.round(w.dpi / 0.96)}%</td></tr>)}</tbody>
        </table></div>
      </section></>}
  </>
}

export function About() {
  const { boot, report, attempt, update } = useStore()
  return <>
    <PageHead title="Updates and help"/>
    <div className="about-card"><Mark/><div><b>Strider {boot.version}</b><span>Free and open source, made by Manikanta Sriram.</span></div></div>
    {!boot.packaged && <Updates/>}
    <Section title="Help">
      <Row label="A window has gone missing" sub="Brings back any window that is off the edge of the screen."><button onClick={() => void attempt(async () => {
        const n = await api.rescue()
        return n ? `Brought back ${plural(n, 'window')}` : 'No window was off screen'
      })}>Bring windows back</button></Row>
      <Row label="Take the tour again"><button onClick={() => { boot.showTour = true; update({ tourDone: false }, true) }}>Start tour</button></Row>
      <Row label="Ask a question or send an idea" sub="strider.support@gmail.com"><button onClick={() => void attempt(() => api.openSupport('feedback'))}>Write an email</button></Row>
      <Row label="Report a problem" sub="Opens an email with your Strider version filled in."><button onClick={() => void attempt(() => api.openSupport('bug'))}>Report</button></Row>
    </Section>
    <Section title="Use it from scripts" hint="Every action in Shortcuts has a name, such as focus-left, bento or workspace-2.">
      <Row label="Run an action"><code>strider-app --cmd bento</code></Row>
      <Row label="Restore a saved layout"><code>strider-app --layout Coding</code></Row>
      <Row label="Arrange from a layout file"><code>strider-app --layout-file coding.json</code></Row>
      <Row label="Switch to an app"><code>strider-app --focus code</code></Row>
      <Row label="Show a message"><code>strider-app --notify "Build finished"</code></Row>
      <Row label="From a link"><code>strider://bento</code></Row>
    </Section>
    <Section title="About this copy">
      <Row label="What changed"><button onClick={() => void attempt(() => api.releaseHelp('updates'))}>Release notes</button></Row>
      <Row label="Privacy" sub="No account and no tracking. Strider only goes online to look for updates."><button onClick={() => void attempt(() => api.releaseHelp('privacy'))}>Read more</button></Row>
      <Row label="Main display"><span>{report.monitor}</span></Row>
      <Row label="Settings file"><code>{boot.settingsPath}</code></Row>
    </Section>
  </>
}

function Updates() {
  const { attempt } = useStore()
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const off = api.onUpdate(setStatus)
    api.updateStatus().then(setStatus).catch(e => setError(errorText(e)))
    return off
  }, [])
  const set = (patch: Partial<UpdatePrefs>) => void attempt(async () => setStatus(await api.updateOptions({ ...status!.prefs, ...patch })))
  const prefs = status?.prefs
  return <Section title="Updates">
    <Row label={error || status?.message || 'Reading update settings'} sub={status ? `Build ${status.build}` : undefined}>
      <button disabled={!status || status.busy || !isTauri} onClick={() => void attempt(async () => setStatus(await api.checkUpdates(false)))}>Check now</button>
      {status?.available && <button className="primary" disabled={status.busy} onClick={() => void attempt(async () => setStatus(await api.checkUpdates(true)))}>Update and restart</button>}
    </Row>
    {prefs && <>
      <Switch label="Look for updates" sub="At startup and every six hours." checked={prefs.check} onChange={check => set({ check })}/>
      {prefs.check && <Switch label="Download them in the background" sub="Strider only accepts updates with its own signature." checked={prefs.download} onChange={download => set({ download })}/>}
      {prefs.check && prefs.download && <Switch label="Install when I quit" checked={prefs.onQuit} onChange={onQuit => set({ onQuit })}/>}
      <Switch label="Include test versions" checked={prefs.beta} onChange={beta => set({ beta })}/>
    </>}
  </Section>
}
