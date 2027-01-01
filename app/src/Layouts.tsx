import { useCallback, useEffect, useState } from 'react'
import { BriefcaseBusiness, Code2, Film, GraduationCap, Headphones, PenTool, Pin, Play, Search, Star, Trash2 } from 'lucide-react'
import { api, errorText } from './api.ts'
import { appName, matches, orderedLayouts, parseSplit, plural, readList, readLocal, saveLocal, templates, zonesOf, type Template } from './lib.ts'
import { useStore } from './store.tsx'
import type { Layout, Strip } from './types.ts'
import { Dialog, Keys, PageHead, Row, Section, Slider, Switch } from './ui.tsx'
import { SaveDialog } from './Home.tsx'
import { PairDialog } from './Pair.tsx'

const TEMPLATE_ICONS = [Code2, Film, GraduationCap, BriefcaseBusiness, PenTool, Headphones]

const ZONES: [id: string, name: string, detail: string][] = [
  ['priority', 'Priority', 'A wide center with one zone each side'],
  ['main-side', 'Main and side', 'One big zone with two beside it'],
  ['columns-3', 'Three columns', 'Equal thirds'],
  ['columns-2', 'Two columns', 'Equal halves'],
  ['grid-2x2', 'Quarters', 'Two by two'],
  ['rows-2', 'Two rows', 'Top and bottom'],
]

export default function Layouts() {
  const { paused, attempt, say, keyFor, settings, update } = useStore()
  const [list, setList] = useState<Layout[] | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [stars, setStars] = useState(() => readList('layoutStars'))
  const [filter, setFilter] = useState('')
  const [dialog, setDialog] = useState<{ kind: 'save' } | { kind: 'delete' | 'start' | 'pin'; name: string } | null>(null)
  const [template, setTemplate] = useState<{ strips: Strip[]; template: Template } | null>(null)
  const [split, setSplit] = useState('')

  const load = useCallback(async () => {
    const [next, pin] = await Promise.all([api.layoutsList(), api.pinnedLayout()])
    setList(next)
    setPinned(pin)
  }, [])
  useEffect(() => { void load().catch(e => say(errorText(e), true)) }, [load, say])

  function star(name: string) {
    const next = stars.includes(name) ? stars.filter(s => s !== name) : [...stars, name]
    if (saveLocal('layoutStars', JSON.stringify(next))) setStars(next)
    else say('Strider couldn’t save your favorites on this PC.', true)
  }
  const preview = (t: Template) => void attempt(async () => setTemplate({ strips: await api.getStrips(), template: t }))
  const shown = orderedLayouts(list ?? [], stars).filter(l => matches(l.name + ' ' + l.apps, filter))

  return <>
    <PageHead title="Layouts" actions={<>
      <button disabled={paused} onClick={() => void attempt(async () => {
        const name = await api.importLayout()
        if (!name) return
        await load()
        return `Added ${name}. Choose Arrange when its apps are open.`
      })}>Open a layout file</button>
      <button className="primary" disabled={paused} onClick={() => setDialog({ kind: 'save' })}>Save current layout</button>
    </>}>Keep an arrangement and bring it back on every display.</PageHead>

    <section className="section" aria-label="Saved layouts">
      {(list?.length ?? 0) > 4 && <label className="filter"><Search size={16} aria-hidden/>
        <input type="search" aria-label="Filter layouts" placeholder="Filter by name or app" value={filter} onChange={e => setFilter(e.target.value)}/></label>}
      {list && !shown.length && <p className="empty-line">{list.length ? 'No layout matches.' : 'Nothing saved yet. Arrange your windows, then save them here.'}</p>}
      <ul className="layout-list">
        {shown.map(l => <li key={l.name}>
          <div className="row-text"><div className="row-label">{l.name}{pinned === l.name && <span className="tag">Pinned</span>}</div>
            <div className="row-sub">{plural(l.windows, 'window')}{l.displays > 1 ? ` on ${l.displays} displays` : ''}: {l.apps || 'no apps'}. Saved {new Date(l.savedAt * 1000).toLocaleDateString()}</div></div>
          <div className="buttons">
            <button className="icon-button" aria-pressed={stars.includes(l.name)} aria-label={`Favorite ${l.name}`} title="Favorite" onClick={() => star(l.name)}><Star size={16} aria-hidden/></button>
            <button className="icon-button" disabled={paused} aria-pressed={pinned === l.name} aria-label={`Pin ${l.name} to a shortcut`} title={`Start with ${keyFor('start-workspace')}`}
              onClick={() => pinned === l.name ? void attempt(async () => { await api.pinLayout(null); setPinned(null) }) : setDialog({ kind: 'pin', name: l.name })}><Pin size={16} aria-hidden/></button>
            <button className="icon-button" aria-label={`Delete ${l.name}`} title="Delete" onClick={() => setDialog({ kind: 'delete', name: l.name })}><Trash2 size={16} aria-hidden/></button>
            <button className="quiet" aria-label={`Share ${l.name} as a file`} onClick={() => void attempt(async () => {
              const file = await api.exportLayout(l.name)
              if (file) return `Saved ${file}. It holds app names and sizes, never titles or files.`
            })}>Share</button>
            <button disabled={paused} aria-label={`Arrange open windows like ${l.name}`} onClick={() => void attempt(async () => {
              const n = await api.layoutApply(l.name)
              if (!n) throw Error(`Open an app from ${l.name} first.`)
              return `${plural(n, 'window')} arranged`
            })}>Arrange</button>
            <button className="primary" disabled={paused} aria-label={`Start ${l.name}`} onClick={() => setDialog({ kind: 'start', name: l.name })}><Play size={14} aria-hidden/>Start</button>
          </div>
        </li>)}
      </ul>
      <p className="hint">Arrange moves the windows you have open. Start opens missing apps first. <Keys combo={keyFor('start-workspace')}/> starts the pinned layout.</p>
      <div className="rows"><Switch label="Minimize everything else" sub="When a layout is restored, windows that aren’t part of it go to the taskbar."
        checked={settings.layoutHidesOthers} onChange={layoutHidesOthers => update({ layoutHidesOthers }, true)}/></div>
    </section>

    <section className="section" aria-labelledby="templates-title">
      <h2 id="templates-title">Start from a template</h2>
      <p className="hint">Two open windows, side by side. You choose which before anything moves.</p>
      <div className="cards">{templates.map((t, i) => {
        const Icon = TEMPLATE_ICONS[i]!
        return <button key={t.name} className="card" disabled={paused} onClick={() => preview(t)}>
          <span className="card-split" aria-hidden><i style={{ width: t.split + '%' }}><Icon size={18}/></i><i/></span>
          <b>{t.name}</b><small>{t.detail}</small></button>
      })}</div>
      <form className="inline-form" onSubmit={e => {
        e.preventDefault()
        try { preview({ name: 'Shared split', split: parseSplit(split), left: /$^/, right: /$^/, detail: '' }); setSplit('') }
        catch { say('That isn’t a Strider split. Copy it again from the pairing window.', true) }
      }}>
        <input aria-label="Split someone shared with you" placeholder="Paste a split someone shared" maxLength={800} value={split} onChange={e => setSplit(e.target.value)}/>
        <button disabled={!split.trim() || paused}>Preview</button>
      </form>
    </section>

    <Zones/>

    {dialog?.kind === 'save' && <SaveDialog onClose={() => setDialog(null)} onSaved={() => void load()}/>}
    {dialog?.kind === 'delete' && <Dialog title={`Delete “${dialog.name}”?`} onClose={() => setDialog(null)}>
      <p>Your open windows stay where they are.</p>
      <div className="buttons end"><button autoFocus onClick={() => setDialog(null)}>Cancel</button>
        <button className="danger" onClick={() => void attempt(async () => {
          await api.layoutDelete(dialog.name)
          saveLocal('extras.' + dialog.name, '')
          if (stars.includes(dialog.name)) star(dialog.name)
          setDialog(null)
          await load()
          return `Deleted ${dialog.name}`
        })}>Delete layout</button></div>
    </Dialog>}
    {(dialog?.kind === 'start' || dialog?.kind === 'pin') && <StartDialog name={dialog.name} pin={dialog.kind === 'pin'} onClose={() => setDialog(null)} onPinned={() => setPinned(dialog.name)}/>}
    {template && <PairDialog {...template} onClose={() => setTemplate(null)} onDone={() => say('Windows paired. Save the layout to keep it.')}/>}
  </>
}

function StartDialog({ name, pin, onClose, onPinned }: { name: string; pin: boolean; onClose: () => void; onPinned: () => void }) {
  const { say, keyFor } = useStore()
  const [apps, setApps] = useState<string[] | null>(null)
  const [extras, setExtras] = useState(() => readLocal('extras.' + name))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { api.layoutApps(name).then(setApps).catch(e => setError(errorText(e))) }, [name])
  async function run() {
    setBusy(true)
    setError('')
    try {
      if (pin) {
        await api.pinLayout(name)
        onPinned()
        say(`${keyFor('start-workspace')} now starts ${name}`)
      } else {
        const items = [...new Set(extras.split(/\r?\n/).map(s => s.trim()).filter(Boolean))]
        say(await api.startLayout(name, items))
        saveLocal('extras.' + name, items.join('\n'))
      }
      onClose()
    } catch (e) { setError(errorText(e)); setBusy(false) }
  }
  return <Dialog title={pin ? `Pin “${name}”` : `Start “${name}”`} onClose={onClose} busy={busy}>
    <p>{apps?.length ? `Opens ${apps.map(appName).join(', ')} if they aren’t open. ` : apps ? 'Strider can’t open the apps in this layout by itself, so open them first. ' : ''}Then it arranges the windows.</p>
    {pin && <p>{keyFor('start-workspace')} will start this layout from anywhere.</p>}
    {!pin && <label className="field">Folders and websites to open too
      <textarea rows={4} maxLength={12288} spellCheck={false} value={extras} placeholder={'C:\\Projects\nhttps://example.com'} onChange={e => setExtras(e.target.value)}/>
      <small>Up to six, one per line. Local folders and https links only.</small></label>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <div className="buttons end"><button disabled={busy} onClick={onClose}>Cancel</button>
      <button className="primary" disabled={busy || !apps} onClick={() => void run()}>{busy ? 'Starting' : pin ? 'Pin layout' : 'Start layout'}</button></div>
  </Dialog>
}

function ZonePreview({ id }: { id: string }) {
  return <span className="zone-preview" aria-hidden>{zonesOf(id).map(([x, y, w, h], i) =>
    <i key={i} style={{ left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }}><b>{i + 1}</b></i>)}</span>
}

function Zones() {
  const { settings, update, keyFor } = useStore()
  const current = settings.zoneLayout || 'priority'
  const grid = /^grid-(\d)x(\d)$/.exec(current)
  const rows = Number(grid?.[1] ?? 2)
  const cols = Number(grid?.[2] ?? 3)
  const custom = !ZONES.some(([id]) => id === current)
  const pick = (zoneLayout: string) => update({ zoneLayout }, true)
  return <Section title="Zones" hint={<>Fixed areas instead of a strip. Turn them on for the display you’re using with <Keys combo={keyFor('toggle-zones')}/>.</>}>
    <div className="cards zone-cards" role="radiogroup" aria-label="Zone layout">
      {[...ZONES, ...(custom ? [[current, 'Your grid', `${rows} by ${cols}`] as const] : [])].map(([id, name, detail]) => <label key={id} className="card">
        <input type="radio" name="zone-layout" className="sr-only" checked={current === id} onChange={() => pick(id)}/>
        <ZonePreview id={id}/><b>{name}</b><small>{detail}</small></label>)}
    </div>
    <Slider label="Rows in your own grid" value={rows} min={1} max={6} unit="" onChange={r => pick(`grid-${r}x${cols}`)}/>
    <Slider label="Columns in your own grid" value={cols} min={1} max={6} unit="" onChange={c => pick(`grid-${rows}x${c}`)}/>
    <Switch label="Show zones only while I hold Shift" sub="Off: zones appear every time you drag a window." checked={settings.zoneSnapShift} onChange={zoneSnapShift => update({ zoneSnapShift }, true)}/>
    <Row label="Next zone layout"><Keys combo={keyFor('next-zone-layout')}/></Row>
  </Section>
}
