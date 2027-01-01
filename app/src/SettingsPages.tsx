import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Mail, PanelTop, Scan as ScanIcon, Undo2 } from 'lucide-react'
import { api, errorText, isTauri } from './api.ts'
import { activeLook, lookOf, looks, plural, readLocal, saveLocal, type Look } from './lib.ts'
import { useStore } from './store.tsx'
import type { Diagnostics as Scan, Edges, Layout, UpdatePrefs, UpdateStatus } from './types.ts'
import { Choice, Dialog, Keys, Mark, Row, Section, Slider, Switch } from './ui.tsx'
import { LayoutLinks } from './Rules.tsx'

const SWIPES: [fingers: number, arrow: string, way: string, what: string, sub: string][] = [
  [3, '←  →', 'left or right', 'Scroll the strip', 'Windows follow your fingers, glide on, and settle on the nearest one.'],
  [3, '↑', 'up', 'Overview', 'See every window at once. Swipe down to close it.'],
  [4, '←  →', 'left or right', 'Move window', 'Carry the focused window left or right along the strip.'],
  [4, '↑', 'up', 'Bento grid', 'Fit every window on one screen.'],
  [4, '↓', 'down', 'Pop out all', 'Put every window back side by side.'],
]
const LOOK_ICONS = [PanelTop, BookOpen, ScanIcon]

export function General({ autostart, setAutostart }: { autostart: boolean; setAutostart: (on: boolean) => void }) {
  const { settings, update, paused, setPaused, attempt, keyFor } = useStore()
  const [before, setBefore] = useState<Look | null>(null)
  const [touchpad, setTouchpad] = useState(true)
  const [width, setWidth] = useState('')
  const edges = settings.reservedEdges
  const edge = (patch: Partial<Edges>) => update({ reservedEdges: { ...edges, ...patch } })
  const use = (patch: Partial<Look>) => { setBefore(before ?? lookOf(settings)); update(patch, true) }
  const active = activeLook(settings)
  useEffect(() => { api.touchpadStatus().then(s => setTouchpad(s.present)).catch(() => {}) }, [])

  return <>
    <section className="section" aria-labelledby="looks-title">
      <div className="actions-heading"><h2 id="looks-title">Workspace presets</h2>
        {before && <button className="quiet" onClick={() => { update(before, true); setBefore(null) }}><Undo2 size={14} aria-hidden/> Restore previous look</button>}</div>
      <div className="profile-grid">{looks.map((l, i) => {
        const Icon = LOOK_ICONS[i]!
        return <button key={l.name} aria-pressed={l.name === active} onClick={() => { if (l.name !== active) use(l.patch) }}>
          <Icon size={18} aria-hidden/><strong>{l.name}</strong><small>{l.detail}</small></button>
      })}</div>
      <p className="small preset-help">Changes spacing, dimming, borders, the indicator and motion. Restore your previous look before closing settings.</p>
    </section>
    <MyLooks onUse={use}/>
    <Backup/>
    <Section title="Startup">
      <Row label="Quit Strider" sub="Puts your windows back and leaves the tray. Closing this window alone keeps tiling on."><button className="btn" onClick={() => void attempt(() => api.quit())}>Quit Strider</button></Row>
      <Switch label="Start Strider with Windows" sub="Starts in the tray when you sign in." checked={autostart} onChange={on => void attempt(async () => setAutostart(await api.setAutostart(on)))}/>
      <Switch label="Restore my layout" sub="Column order, widths, stacks, tabs and workspaces come back after a restart." checked={settings.restoreSession} onChange={restoreSession => update({ restoreSession }, true)}/>
    </Section>
    <Section title="Tiling">
      <Switch label="Pause tiling" sub="Puts every window back where it was until you resume." checked={paused} onChange={on => void attempt(async () => setPaused(await api.setPaused(on)))}/>
      <Row label="Pause for a meeting" sub="Tiling resumes automatically. Resume early with the switch above."><div className="btn-row">{[15, 30, 60].map(n =>
        <button key={n} className="btn" disabled={paused} onClick={() => void attempt(async () => setPaused(await api.pauseFor(n)))}>{n} min</button>)}</div></Row>
      <Switch label="Pause during calls and slides" sub="Recognizes Zoom, Teams, Meet and PowerPoint by their English window titles, on this PC only."
        checked={settings.autoMeetings} onChange={autoMeetings => update({ autoMeetings }, true)}/>
    </Section>
    <Section title="Layout">
      <Slider label="Gap between windows" sub="0 puts windows edge to edge." value={settings.innerGap} min={0} max={40} onChange={innerGap => update({ innerGap })}/>
      <Slider label="Gap at screen edges" value={settings.outerGap} min={0} max={40} onChange={outerGap => update({ outerGap })}/>
      <Row label="Focused window goes" sub="Edge scrolls as little as possible. When full centers only if the strip is wider than the screen.">
        <Choice label="Focused window goes" value={settings.align} options={[['edge', 'Nearest edge'], ['center', 'Center'], ['overflow', 'When full']]} onChange={align => update({ align }, true)}/></Row>
      <Switch label="Keep original height" sub="Windows keep the height they opened with, aligned to the top, instead of filling the screen top to bottom." checked={settings.keepOriginalHeight} onChange={keepOriginalHeight => update({ keepOriginalHeight }, true)}/>
    </Section>
    <Section title="Mouse">
      <Switch label="Scroll the strip with Ctrl+Alt + wheel" sub="Hold Ctrl+Alt and turn the mouse wheel. It snaps to the nearest window when you stop." checked={settings.scrollPan} onChange={scrollPan => update({ scrollPan }, true)}/>
      <Switch label="Focus follows the mouse" sub="Point at a window to use it." checked={settings.focusFollowsMouse} onChange={focusFollowsMouse => update({ focusFollowsMouse }, true)}/>
      <Switch label="Mouse follows focus" sub="The pointer jumps to the window you switch to." checked={settings.mouseFollowsFocus} onChange={mouseFollowsFocus => update({ mouseFollowsFocus }, true)}/>
    </Section>
    <Section title="Touchpad gestures" hint={touchpad ? 'Three- and four-finger swipes on a precision touchpad.' : 'No precision touchpad found on this PC. These swipes need one.'}>
      <Switch label="Swipe gestures" sub="Uses the touchpad directly, so swipes work in every app." checked={settings.gestures} onChange={gestures => update({ gestures }, true)}/>
      {settings.gestures && <>
        <Row label="One-time setup: turn off Windows’ own swipes" sub="In touchpad settings, set three- and four-finger gestures to “Nothing”, so the two don’t fight.">
          <button className="btn primary" onClick={() => void attempt(() => api.openTouchpadSettings())}>Open touchpad settings</button></Row>
        {SWIPES.map(([n, arrow, way, what, sub]) => <Row key={n + way} sub={sub} label={<span className="gesture-label">
          <span className="fingers" role="img" aria-label={`${n} fingers ${way}`}>{Array.from({ length: n }, (_, i) => <i key={i}/>)}</span><b className="gesture-arrow" aria-hidden>{arrow}</b>{what}</span>}/>)}
      </>}
    </Section>
    <Section title="Width presets" hint={<><Keys combo={keyFor('width-up')}/> steps through these. Add your own or remove any.</>}>
      <div className="row presets">
        <div className="chips">{settings.widthPresets.map(p => <span key={p} className="preset">{p}%
          <button aria-label={`Remove ${p}%`} disabled={settings.widthPresets.length < 2} onClick={() => update({ widthPresets: settings.widthPresets.filter(x => x !== p) }, true)}>×</button></span>)}</div>
        <form className="add-preset" onSubmit={e => {
          e.preventDefault()
          const n = Number(width)
          if (!settings.widthPresets.includes(n)) update({ widthPresets: [...settings.widthPresets, n].sort((a, b) => a - b) }, true)
          setWidth('')
        }}><input type="number" required min={5} max={300} placeholder="e.g. 40" aria-label="New width in percent" value={width} onChange={e => setWidth(e.target.value)}/><button className="btn">Add</button></form>
      </div>
      <Switch label="Extra-wide widths" sub="Also adds 150% and 200%: windows wider than the screen." checked={settings.widePresets} onChange={widePresets => update({ widePresets }, true)}/>
    </Section>
    <Section title="Space kept free" hint="Strider never tiles here. Useful for a custom bar or a widget.">
      {(['top', 'bottom', 'left', 'right'] as const).map(side => <Slider key={side} label={side[0]!.toUpperCase() + side.slice(1)} value={edges[side]} min={0} max={400} step={4} zero="None" onChange={v => edge({ [side]: v })}/>)}
    </Section>
    <Section title="Animation">
      <Slider label="Animation length" sub="How long windows take to glide into place." value={settings.animMs} min={0} max={600} step={20} unit=" ms" zero="Off" onChange={animMs => update({ animMs })}/>
      <Row label="Method" sub="One at a time never waits for an app that has stopped responding.">
        <Choice label="Method" value={settings.animMode} options={[['async', 'One at a time'], ['defer', 'All together']]} onChange={animMode => update({ animMode }, true)}/></Row>
    </Section>
  </>
}

function MyLooks({ onUse }: { onUse: (patch: Look) => void }) {
  const { settings, say } = useStore()
  const now = lookOf(settings)
  const [name, setName] = useState('')
  const [mine, setMine] = useState<{ name: string; patch: Look }[]>(() => {
    try {
      const data: unknown = JSON.parse(readLocal('customLooks', '[]'))
      return Array.isArray(data) ? data.filter(l => typeof l?.name === 'string' && l.patch &&
        Object.entries(now).every(([k, v]) => typeof l.patch[k] === typeof v)).slice(0, 12) : []
    } catch { return [] }
  })
  function keep(next: typeof mine) {
    if (!saveLocal('customLooks', JSON.stringify(next))) { say('Strider couldn’t save your presets on this PC.', true); return }
    setMine(next)
    setName('')
  }
  return <Section title="My presets" hint="Save up to 12 combinations of spacing, motion, focus border, dimming and indicator visibility.">
    <form className="row look-form" onSubmit={e => {
      e.preventDefault()
      const wanted = name.trim()
      if (!wanted) return
      if (mine.some(l => l.name.toLowerCase() === wanted.toLowerCase())) say('You already have a preset with that name.', true)
      else keep([...mine, { name: wanted, patch: now }])
    }}>
      <input aria-label="Preset name" placeholder="e.g. Editing" maxLength={32} value={name} onChange={e => setName(e.target.value)}/>
      <button className="btn" disabled={!name.trim() || mine.length >= 12}>Save current</button>
    </form>
    {mine.map(l => <Row key={l.name} label={l.name}><div className="btn-row">
      <button className="btn" onClick={() => onUse(lookOf(l.patch))}>Apply</button>
      <button className="btn" aria-label={`Remove ${l.name}`} onClick={() => keep(mine.filter(x => x !== l))}>Remove</button></div></Row>)}
  </Section>
}

function Backup() {
  const { attempt, adopt } = useStore()
  const [asking, setAsking] = useState(false)
  return <Section title="Settings backup" hint="One file with your settings, shortcuts, rules and saved layouts. Use it to move to another PC.">
    <Row label="Save a backup"><button className="btn" onClick={() => void attempt(async () => {
      const file = await api.exportSettings()
      if (file) return `Saved ${file}`
    })}>Save to a file</button></Row>
    <Row label="Restore a backup" sub="Replaces your settings. Layouts you already have stay."><button className="btn" onClick={() => setAsking(true)}>Open a file</button></Row>
    {asking && <Dialog title="Replace your settings?" onClose={() => setAsking(false)}>
      <p>Your current settings, shortcuts and rules are replaced by the ones in the file. Saved layouts are added to yours.</p>
      <div className="btn-row"><button className="btn" autoFocus onClick={() => setAsking(false)}>Cancel</button>
        <button className="btn primary" onClick={() => { setAsking(false); void attempt(async () => {
          const done = await api.importSettings()
          if (!done) return
          adopt(done.settings, done.report)
          return `Settings restored, with ${plural(done.layouts, 'layout')}.` + (done.skipped.length ? ` You already had ${done.skipped.join(', ')}.` : '')
        }) }}>Choose the file</button></div>
    </Dialog>}
  </Section>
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
    <Section title="Displays" hint={<>Turn Strider off for one display, such as a presentation screen. <Keys combo={keyFor('next-display')}/> sends a window to the next one, or drag it there.</>}>
      {report.displays.map(d => <Switch key={d.name} label={d.name.replace('\\\\.\\', '') + (d.primary ? ' (main)' : '')} sub={`${d.size} · ${plural(d.windows, 'window')} in its strip`}
        checked={!settings.disabledDisplays.includes(d.name)} onChange={on => update({ disabledDisplays: on ? settings.disabledDisplays.filter(x => x !== d.name) : [...settings.disabledDisplays, d.name] }, true)}/>)}
    </Section>
    <Section title="Reconnect preview" hint="Choose which apps to move back when a display you unplugged comes back.">
      <Switch label="Review before restoring" sub="Otherwise Strider puts every window back by itself." checked={settings.previewReconnect} onChange={previewReconnect => update({ previewReconnect }, true)}/>
      {settings.previewReconnect && report.recoveryApps.length > 0 && <>
        {report.recoveryApps.map(a => <Switch key={a} label={a} checked={!skip.includes(a)} onChange={on => setSkip(on ? skip.filter(x => x !== a) : [...skip, a])}/>)}
        <div className="row"><button className="btn primary" disabled={!back.length} onClick={() => void attempt(async () => {
          const n = await api.recoverSelected(back)
          setSkip([])
          await refreshReport()
          return n ? `${plural(n, 'window')} moved back` : 'None of those apps are open'
        })}>Restore selected</button></div>
      </>}
    </Section>
    <LayoutLinks key={report.displayKey} displayKey={report.displayKey}/>
    <Section title="Display profiles" hint="Used when no layout is linked to the displays you connect.">
      <Row label="Remember this arrangement for this display setup" sub={<>Saved like a layout. <Keys combo={keyFor('undo')}/> undoes it when it is applied.</>}>
        <button className="btn primary" onClick={() => void attempt(async () => { await api.saveDisplayProfile(); await load(); return 'Remembered for these displays' })}>Remember</button></Row>
      {profiles.map(p => <Row key={p.name} label={p.name.replace('display profile ', 'Screens: ')} sub={`${plural(p.windows, 'window')} · ${p.apps}`}>
        <button className="btn" aria-label={`Forget ${p.name}`} onClick={() => void attempt(async () => { await api.layoutDelete(p.name); await load() })}>Forget</button></Row>)}
    </Section>
  </>
}

const VERDICTS = { tile: 'Eligible', float: 'Floating', ignore: 'Ignored' } as const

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
    <Section title="Window diagnostics" hint="How Strider sees your windows and displays. Nothing is moved.">
      <Row label={scan ? `${windows.length} scanned` : 'Scanning…'} sub={scan && `${counts.tile} eligible · ${counts.float} floating · ${counts.ignore} ignored`}><div className="btn-row">
        <button className="btn" onClick={() => void look()}>Refresh scan</button>
        <button className="btn" disabled={!scan} onClick={() => void attempt(async () => { await navigator.clipboard.writeText(report()); return 'Report copied. It has no window titles or app names.' })}>Copy report</button></div></Row>
    </Section>
    {scan && <>
      <Section title="Displays">{scan.monitors.map((m, i) => <Row key={i} label={`Display ${i + 1}${m.primary ? ' (main)' : ''}`} sub={`Origin ${m.x}, ${m.y}`}>
        <span className="mono">{m.width} × {m.height} at {m.scalePercent}%</span></Row>)}</Section>
      <section className="section" aria-labelledby="scan-title">
        <div className="actions-heading"><h2 id="scan-title">Windows</h2>
          <Choice label="Show" value={show} options={[['all', 'All'], ...Object.entries(VERDICTS) as [keyof typeof VERDICTS, string][]]} onChange={setShow}/></div>
        <div className="card table" tabIndex={0} role="region" aria-label="Windows found"><table>
          <thead><tr><th scope="col">App</th><th scope="col">Verdict</th><th scope="col">Reason</th><th scope="col">Display</th><th scope="col">Scale</th></tr></thead>
          <tbody>{windows.filter(w => show === 'all' || w.verdict === show).map((w, i) => <tr key={i}>
            <td>{w.app}</td><td>{VERDICTS[w.verdict]}</td><td>{w.reason || 'A normal app window'}</td><td>{w.monitor.replace('\\\\.\\', '')}</td><td>{Math.round(w.dpi / 0.96)}%</td></tr>)}</tbody>
        </table></div>
      </section></>}
  </>
}

export function About() {
  const { boot, report, attempt, update } = useStore()
  return <>
    <div className="about-card"><Mark/><div>
      <div className="about-name">Strider <span className="about-version">{boot.version}</span></div>
      <div className="row-sub">Free and open source, made by Manikanta Sriram.</div></div></div>
    {!boot.packaged && <Updates/>}
    <Section title="Release">
      <Row label={isTauri ? 'Strider for Windows' : 'Browser preview'} sub="No account and no tracking. Strider only goes online to look for updates."><div className="btn-row">
        <button className="btn" onClick={() => void attempt(() => api.releaseHelp('updates'))}>Release notes</button>
        <button className="btn" onClick={() => void attempt(() => api.releaseHelp('privacy'))}>Privacy</button></div></Row>
    </Section>
    <Section title="Help">
      <Row label="Contact support" sub="Questions or feedback at strider.support@gmail.com"><button className="btn" onClick={() => void attempt(() => api.openSupport('feedback'))}><Mail aria-hidden/> Email</button></Row>
      <Row label="Report a bug" sub="Opens an email with Strider’s version filled in."><button className="btn" onClick={() => void attempt(() => api.openSupport('bug'))}>Report</button></Row>
      <Row label="Take the tour again"><button className="btn" onClick={() => { boot.showTour = true; update({ tourDone: false }, true) }}>Start tour</button></Row>
    </Section>
    <Section title="Safety">
      <Row label="Bring back off-screen windows" sub="If a window ever goes missing off the edge of the screen, this pulls it back."><button className="btn" onClick={() => void attempt(async () => {
        const n = await api.rescue()
        return n ? `Brought back ${plural(n, 'window')}` : 'No windows were off-screen'
      })}>Bring back</button></Row>
    </Section>
    <Section title="Status">
      <Row label="Main display"><span className="mono">{report.monitor}</span></Row>
      <Row label="Windows in strips"><span className="mono">{report.windows}</span></Row>
      <Row label="Settings file" sub="Written by this window. You never need to edit it."><span className="mono small">{boot.settingsPath}</span></Row>
    </Section>
    <Section title="Automation" hint="Run actions from a script or a link. Every action in Shortcuts has a name, such as focus-left, bento or workspace-2.">
      <Row label="Run an action"><span className="mono small">strider-app --cmd bento</span></Row>
      <Row label="Restore a saved layout"><span className="mono small">strider-app --layout Coding</span></Row>
      <Row label="Arrange from a layout file"><span className="mono small">strider-app --layout-file coding.json</span></Row>
      <Row label="Switch to an app"><span className="mono small">strider-app --focus code</span></Row>
      <Row label="Show a message"><span className="mono small">strider-app --notify "Build finished"</span></Row>
      <Row label="Link"><span className="mono small">strider://bento</span></Row>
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
    <Row label={error || status?.message || 'Reading update settings'} sub={status ? `Build ${status.build}` : undefined}><div className="btn-row">
      <button className="btn" disabled={!status || status.busy || !isTauri} onClick={() => void attempt(async () => setStatus(await api.checkUpdates(false)))}>Check for updates</button>
      {status?.available && <button className="btn primary" disabled={status.busy} onClick={() => void attempt(async () => setStatus(await api.checkUpdates(true)))}>Update and restart</button>}</div></Row>
    {prefs && <>
      <Switch label="Check automatically" sub="At startup and every six hours." checked={prefs.check} onChange={check => set({ check })}/>
      {prefs.check && <Switch label="Download in the background" sub="Only signed Strider releases are accepted." checked={prefs.download} onChange={download => set({ download })}/>}
      {prefs.check && prefs.download && <Switch label="Install when I quit" sub="Updates run when you choose Quit Strider." checked={prefs.onQuit} onChange={onQuit => set({ onQuit })}/>}
      <Switch label="Include preview builds" sub="Returning to stable waits for a newer build." checked={prefs.beta} onChange={beta => set({ beta })}/>
    </>}
  </Section>
}
