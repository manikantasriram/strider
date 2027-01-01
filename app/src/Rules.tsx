import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from './api.ts'
import { appName } from './lib.ts'
import { useStore } from './store.tsx'
import type { AppWindow, Layout, Rule, RuleAction } from './types.ts'
import { AppIcon, Row, Section, useIcons } from './ui.tsx'

export const ACTIONS: [RuleAction, string][] = [
  ['float', 'Never tile it'], ['tile', 'Always tile it'], ['width', 'Open at a width'], ['adaptive', 'Fit the width to the screen'],
  ['slot', 'Open at a place in the strip'], ['pin-left', 'Pin to the left edge'], ['pin-right', 'Pin to the right edge'],
]
function says(r: Rule) {
  if (r.action === 'width') return `Opens at ${r.value}%`
  if (r.action === 'slot') return `Opens as window ${r.value} in the strip`
  return ACTIONS.find(([a]) => a === r.action)?.[1] ?? r.action
}
const same = (a: Rule, b: Rule) => a.app.toLowerCase() === b.app.toLowerCase() && (a.titleContains ?? '').toLowerCase() === (b.titleContains ?? '').toLowerCase()
const BLANK: Rule = { app: '', action: 'float', value: 50, titleContains: '', display: '' }

export default function Rules() {
  const { settings, update, report, privacy, say } = useStore()
  const [windows, setWindows] = useState<AppWindow[]>([])
  const [draft, setDraft] = useState<Rule>(BLANK)
  const field = useRef<HTMLInputElement>(null)
  const load = useCallback(() => api.listWindows().then(setWindows).catch(() => setWindows([])), [])
  useEffect(() => { void load() }, [load])
  const apps = [...new Set(windows.map(w => w.exe).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  useIcons(windows)
  const needsValue = draft.action === 'width' || draft.action === 'slot'

  function add(e: FormEvent) {
    e.preventDefault()
    const rule: Rule = { app: draft.app.trim(), action: draft.action, value: needsValue ? Number(draft.value) : null,
      titleContains: draft.titleContains?.trim() ?? '', display: draft.action === 'float' ? '' : draft.display ?? '' }
    if (!rule.app) return
    update({ rules: [...settings.rules.filter(r => !same(r, rule)), rule] }, true)
    setDraft(BLANK)
    say(`Rule added for ${appName(rule.app)}. It applies when its next window opens.`)
  }

  return <>
    <datalist id="open-apps">{apps.map(a => <option key={a} value={a}/>)}</datalist>
    <LayoutLinks/>
    <Section title="Your rules">
      {!settings.rules.length && <div className="row empty">No rules yet.</div>}
      {settings.rules.map(r => <div className="row" key={r.app + '\n' + r.titleContains}>
        <AppIcon exe={r.app} className="tile-app row-icon"/>
        <div className="row-text"><div className="row-label">{appName(r.app)}</div>
          <div className="row-sub">{says(r) + (r.titleContains ? (privacy ? ', for some titles' : `, if the title contains “${r.titleContains}”`) : '') + (r.display ? `, on ${r.display.replace('\\\\.\\', '')}` : '')}</div></div>
        <div className="row-control"><button className="btn" aria-label={`Remove the rule for ${appName(r.app)}`} onClick={() => update({ rules: settings.rules.filter(x => x !== r) }, true)}>Remove</button></div>
      </div>)}
    </Section>
    <Section title="Add a rule" hint="Rules apply when a window opens. Fitting the width uses 67%, 50% or 33% of the space on small, regular or wide screens.">
      {apps.length > 0 && <div className="row app-chips" role="group" aria-label="Open apps">{apps.map(a =>
        <button key={a} className={'app-chip' + (draft.app.toLowerCase() === a.toLowerCase() ? ' on' : '')} aria-pressed={draft.app.toLowerCase() === a.toLowerCase()} title={a} onClick={() => setDraft({ ...draft, app: a })}>
          <AppIcon exe={a} className="tile-app chip-icon"/><span>{appName(a)}</span></button>)}</div>}
      <form className="row rule-form" onSubmit={add}>
        <input ref={field} aria-label="App" list="open-apps" placeholder="App, e.g. Spotify.exe" maxLength={255} value={draft.app} onChange={e => setDraft({ ...draft, app: e.target.value })}/>
        <select aria-label="What to do" value={draft.action} onChange={e => setDraft({ ...draft, action: e.target.value as RuleAction, value: e.target.value === 'slot' ? 1 : 50 })}>
          {ACTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        {needsValue && <input type="number" required aria-label={draft.action === 'width' ? 'Width in %' : 'Place, from the left'} min={draft.action === 'slot' ? 1 : 5} max={draft.action === 'slot' ? 50 : 300}
          value={draft.value ?? ''} onChange={e => setDraft({ ...draft, value: Number(e.target.value) })}/>}
        <input aria-label="Only if the title contains" maxLength={100} placeholder="Title contains (optional)" value={draft.titleContains} onChange={e => setDraft({ ...draft, titleContains: e.target.value })}/>
        {draft.action !== 'float' && report.displays.length > 1 && <select aria-label="Display" value={draft.display} onChange={e => setDraft({ ...draft, display: e.target.value })}>
          <option value="">Current display</option>
          {report.displays.filter(d => d.enabled).map(d => <option key={d.name} value={d.name}>{d.primary ? 'Main display' : d.name.replace('\\\\.\\', '')}, {d.size}</option>)}</select>}
        <button className="btn primary" disabled={!draft.app.trim()}>Add rule</button>
      </form>
    </Section>
    <Section title="Open windows" hint="Why a window is or isn’t in the strip.">
      <Row label="Opened something new?"><button className="btn" onClick={() => void load()}>Refresh list</button></Row>
      <div className="window-checks" role="group" aria-label="Open windows" tabIndex={0}>
        {!windows.length && <div className="row empty">No visible app windows.</div>}
        {[...windows].sort((a, b) => Number(a.tiled) - Number(b.tiled)).map(w => <Row key={w.id} label={privacy ? appName(w.exe) : w.title || appName(w.exe)}
          sub={w.reason || (w.tiled ? 'Tiled' : w.mini ? 'On top of other windows' : 'Outside the strip')}>
          {!w.tiled && !w.mini && w.exe && <button className="btn" onClick={() => { setDraft({ ...BLANK, app: w.exe, action: 'tile' }); field.current?.focus() }}>Use in rule</button>}</Row>)}
      </div>
    </Section>
    <Section title="Compatibility" hint="Some windows keep their original position.">
      <ul className="plain">
        <li>Photoshop, Premiere Pro and After Effects draw their own panels, and some of those stay outside the strip.</li>
        <li><b>Dialogs</b>: file pickers, properties, message boxes.</li>
        <li><b>Popups</b> without a title bar, like splash screens and previews.</li>
        <li><b>Fixed-size windows</b> you can’t resize.</li>
        <li><b>Always-on-top</b> windows.</li>
        <li><b>Apps running as administrator</b>: Windows doesn’t let Strider move them.</li>
      </ul>
    </Section>
  </>
}

/** Link an app, or the displays connected now, to a saved layout. */
export function LayoutLinks({ displayKey }: { displayKey?: string }) {
  const { settings, update, attempt, say } = useStore()
  const docking = displayKey !== undefined
  const field = docking ? 'displayWorkspaces' : 'appWorkspaces'
  const links = settings[field]
  const [layouts, setLayouts] = useState<Layout[] | null>(null)
  const [app, setApp] = useState('')
  const [name, setName] = useState('')
  useEffect(() => {
    let live = true
    api.layoutsList().then(l => { if (live) setLayouts(l) }).catch(() => { if (live) setLayouts([]) })
    return () => { live = false }
  }, [])
  const key = docking ? displayKey : app.trim().toLowerCase()
  const valid = Boolean(key) && (docking || /^[^/:\\]+\.exe$/.test(key))

  return <Section title={docking ? 'When displays reconnect' : 'When an app opens'}
    hint={docking ? 'Restore a layout whenever this set of displays is connected again, for example when you dock.' : 'Arrange your open windows when the first window of an app opens. Switching apps leaves your layout alone.'}>
    {Object.entries(links).map(([id, layout]) => <Row key={id} label={docking ? (id === key ? 'The displays connected now' : id) : appName(id)}
      sub={layouts && !layouts.some(l => l.name === layout) ? `${layout} was deleted` : layout}><div className="btn-row">
      <button className="btn" aria-label={`Apply ${layout} now`} onClick={() => void attempt(async () => {
        const n = await api.layoutApply(layout)
        return n ? `Arranged ${layout}` : 'Open one of its apps first.'
      })}>Apply now</button>
      <button className="quiet" aria-label={`Remove the link for ${docking ? 'these displays' : appName(id)}`} onClick={() => {
        const next = { ...links }
        delete next[id]
        update({ [field]: next }, true)
      }}>Remove</button></div></Row>)}
    {layouts && !layouts.length ? <Row label="Save a layout in Workspaces first."/> : <form className="row rule-form auto-link" onSubmit={e => {
      e.preventDefault()
      if (!valid || !name) return
      if (!links[key] && Object.keys(links).length >= 64) { say('Remove a link before adding another.', true); return }
      update({ [field]: { ...links, [key]: name } }, true)
      setApp('')
      setName('')
    }}>
      {!docking && <input aria-label="App that opens" list="open-apps" placeholder="App, e.g. Code.exe" maxLength={255} value={app} onChange={e => setApp(e.target.value)}/>}
      <select aria-label={docking ? 'Layout for these displays' : 'Layout for this app'} value={name} onChange={e => setName(e.target.value)}><option value="" disabled>Choose a layout</option>
        {layouts?.map(l => <option key={l.name}>{l.name}</option>)}</select>
      <button className="btn primary" disabled={!valid || !name}>{docking ? 'Link displays' : 'Link app'}</button>
      {!docking && key && !valid && <small>Use the app’s file name, ending in .exe.</small>}
    </form>}
  </Section>
}
