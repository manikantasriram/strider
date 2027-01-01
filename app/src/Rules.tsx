import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from './api.ts'
import { appName } from './lib.ts'
import { useStore } from './store.tsx'
import type { AppWindow, Layout, Rule, RuleAction } from './types.ts'
import { AppIcon, PageHead, Row, Section, useIcons } from './ui.tsx'

const ACTIONS: [RuleAction, string][] = [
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
    <PageHead title="Rules">Decide what happens when an app opens a window.</PageHead>
    <datalist id="open-apps">{apps.map(a => <option key={a} value={a}/>)}</datalist>
    <Section title="New rule">
      {apps.length > 0 && <div className="row app-row" role="group" aria-label="Open apps">{apps.map(a =>
        <button key={a} className="app-button" aria-pressed={draft.app.toLowerCase() === a.toLowerCase()} onClick={() => setDraft({ ...draft, app: a })}><AppIcon exe={a}/>{appName(a)}</button>)}</div>}
      <form className="row form-grid" onSubmit={add}>
        <label className="field">App<input ref={field} list="open-apps" placeholder="Spotify.exe" maxLength={255} value={draft.app} onChange={e => setDraft({ ...draft, app: e.target.value })}/></label>
        <label className="field">What to do<select value={draft.action} onChange={e => setDraft({ ...draft, action: e.target.value as RuleAction, value: e.target.value === 'slot' ? 1 : 50 })}>
          {ACTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        {needsValue && <label className="field">{draft.action === 'width' ? 'Width in %' : 'Place, from the left'}
          <input type="number" required min={draft.action === 'slot' ? 1 : 5} max={draft.action === 'slot' ? 50 : 300} value={draft.value ?? ''} onChange={e => setDraft({ ...draft, value: Number(e.target.value) })}/></label>}
        <label className="field">Only if the title contains<input maxLength={100} placeholder="Any title" value={draft.titleContains} onChange={e => setDraft({ ...draft, titleContains: e.target.value })}/></label>
        {draft.action !== 'float' && report.displays.length > 1 && <label className="field">Display<select value={draft.display} onChange={e => setDraft({ ...draft, display: e.target.value })}>
          <option value="">The one I’m using</option>
          {report.displays.filter(d => d.enabled).map(d => <option key={d.name} value={d.name}>{d.primary ? 'Main display' : d.name.replace('\\\\.\\', '')}, {d.size}</option>)}</select></label>}
        <button className="primary" disabled={!draft.app.trim()}>Add rule</button>
      </form>
    </Section>

    <Section title="Your rules">
      {!settings.rules.length && <p className="empty-line">No rules yet.</p>}
      {settings.rules.map(r => <Row key={r.app + '\n' + r.titleContains} label={<span className="with-icon"><AppIcon exe={r.app}/>{appName(r.app)}</span>}
        sub={says(r) + (r.titleContains ? (privacy ? ', for some titles' : `, if the title contains “${r.titleContains}”`) : '') + (r.display ? `, on ${r.display.replace('\\\\.\\', '')}` : '')}>
        <button aria-label={`Remove the rule for ${appName(r.app)}`} onClick={() => update({ rules: settings.rules.filter(x => x !== r) }, true)}>Remove</button></Row>)}
    </Section>

    <LayoutLinks/>

    <Section title="Open windows" hint="Why a window is or isn’t in the strip.">
      {!windows.length && <p className="empty-line">No app windows are open.</p>}
      {[...windows].sort((a, b) => Number(a.tiled) - Number(b.tiled)).map(w => <Row key={w.id} label={<span className="with-icon"><AppIcon exe={w.exe}/>{privacy ? appName(w.exe) : w.title || appName(w.exe)}</span>}
        sub={w.reason || (w.tiled ? 'In the strip' : w.mini ? 'On top of other windows' : 'Not in the strip')}>
        {!w.tiled && !w.mini && w.exe && <button onClick={() => { setDraft({ ...BLANK, app: w.exe, action: 'tile' }); field.current?.focus() }}>Make a rule</button>}</Row>)}
      <Row label="Opened something new?"><button onClick={() => void load()}>Look again</button></Row>
    </Section>

    <section className="section" aria-labelledby="left-title">
      <h2 id="left-title">What Strider leaves alone</h2>
      <ul className="plain">
        <li>Dialogs, pop-ups and splash screens</li>
        <li>Windows you can’t resize, and windows that stay on top</li>
        <li>Apps running as administrator, because Windows doesn’t let other apps move them</li>
        <li>Photoshop, Premiere Pro and After Effects draw their own panels, and some of those stay outside the strip</li>
      </ul>
    </section>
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

  return <Section title={docking ? 'When these displays connect' : 'Restore a layout when an app opens'}
    hint={docking ? 'Restore a layout whenever this set of displays is connected again, for example when you dock.' : 'Happens when the first window of the app opens. Switching apps changes nothing.'}>
    {Object.entries(links).map(([id, layout]) => <Row key={id} label={docking ? (id === key ? 'The displays connected now' : id) : appName(id)}
      sub={layouts && !layouts.some(l => l.name === layout) ? `${layout} was deleted` : layout}>
      <button onClick={() => void attempt(async () => {
        const n = await api.layoutApply(layout)
        return n ? `Restored ${layout}` : 'Open one of its apps first.'
      })}>Restore now</button>
      <button className="quiet" aria-label={`Remove the link for ${docking ? id : appName(id)}`} onClick={() => {
        const next = { ...links }
        delete next[id]
        update({ [field]: next }, true)
      }}>Remove</button></Row>)}
    {layouts && !layouts.length ? <p className="empty-line">Save a layout first.</p> : <form className="row form-grid" onSubmit={e => {
      e.preventDefault()
      if (!valid || !name) return
      if (!links[key] && Object.keys(links).length >= 64) { say('Remove a link before adding another.', true); return }
      update({ [field]: { ...links, [key]: name } }, true)
      setApp('')
      setName('')
    }}>
      {!docking && <label className="field">App<input list="open-apps" placeholder="Code.exe" maxLength={255} value={app} onChange={e => setApp(e.target.value)}/>
        {key && !valid && <small>Use the app’s file name, ending in .exe.</small>}</label>}
      <label className="field">Layout<select value={name} onChange={e => setName(e.target.value)}><option value="" disabled>Choose a layout</option>
        {layouts?.map(l => <option key={l.name}>{l.name}</option>)}</select></label>
      <button className="primary" disabled={!valid || !name}>{docking ? 'Link displays' : 'Link app'}</button>
    </form>}
  </Section>
}
