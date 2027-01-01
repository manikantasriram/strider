// Saved layouts and templates, the nine numbered workspaces and the scratchpad.
import { useCallback, useEffect, useState } from 'react'
import { BriefcaseBusiness, Code2, Film, GraduationCap, Headphones, PenTool, Pin, Play, Search, Star } from 'lucide-react'
import { api, errorText } from './api.ts'
import { appName, displayName, layoutKey, matches, orderedLayouts, pairable, parseSplit, plural, readList, readLocal, saveLocal, splitText, suggest, templates, withTitles, type Template } from './lib.ts'
import { useStore, useStrips } from './store.tsx'
import type { Layout, Strip } from './types.ts'
import { Choice, Dialog, Keys, PageHead, Row, Section, Switch } from './ui.tsx'

type Ask = { kind: 'replace' | 'delete' | 'start' | 'pin'; name: string }

export default function Workspaces() {
  const { paused, keyFor, say } = useStore()
  const [list, setList] = useState<Layout[] | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [name, setName] = useState('')
  const load = useCallback(async () => {
    const [next, pin] = await Promise.all([api.layoutsList(), api.pinnedLayout()])
    setList(next)
    setPinned(pin)
    return next
  }, [])
  useEffect(() => { void load().catch(e => say(errorText(e), true)) }, [load, say])
  return <>
    <PageHead title="Workspaces">Save every display. Start your pinned layout with <Keys combo={keyFor('start-workspace')}/>.</PageHead>
    <div className="workspace-columns">
      <div className="saved-stack">
        <Saved list={list} load={load} pinned={pinned} setPinned={setPinned} name={name} setName={setName}/>
        <Share list={list ?? []} load={load}/>
      </div>
      <Templates paused={paused} onApplied={label => { setName(label); say('Windows paired. Save the current layout to keep it.') }}/>
    </div>
    <Numbered/>
  </>
}

function Saved({ list, load, pinned, setPinned, name, setName }: {
  list: Layout[] | null; load: () => Promise<Layout[]>; pinned: string | null; setPinned: (name: string | null) => void; name: string; setName: (name: string) => void
}) {
  const { paused, attempt, say, keyFor, settings, update } = useStore()
  const [stars, setStars] = useState(() => readList('layoutStars'))
  const [filter, setFilter] = useState('')
  const [ask, setAsk] = useState<Ask | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (what: () => Promise<string | void>) => { setBusy(true); await attempt(what); setBusy(false) }
  function star(label: string) {
    const next = stars.includes(label) ? stars.filter(s => s !== label) : [...stars, label]
    if (saveLocal('layoutStars', JSON.stringify(next))) setStars(next)
    else say('Strider couldn’t save your favorites on this PC.', true)
  }
  const save = (replace = false) => run(async () => {
    const key = layoutKey(name)
    if (!key) throw Error('Use at least one letter or number.')
    const same = (await load()).find(l => layoutKey(l.name) === key)?.name
    if (same && !replace) { setAsk({ kind: 'replace', name: same }); return }
    const n = await api.layoutSave(same ?? name.trim())
    setName('')
    setFilter('')
    await load()
    return `Saved ${same ?? name.trim()} with ${plural(n, 'window')}`
  })
  const remove = (label: string) => run(async () => {
    await api.layoutDelete(label)
    saveLocal('extras.' + label, '')
    if (stars.includes(label)) star(label)
    await load()
    return `Deleted ${label}`
  })
  const shown = orderedLayouts(list ?? [], stars).filter(l => matches(l.name + ' ' + l.apps, filter))

  return <Section title="Saved layouts" hint="Start opens missing apps first. Apply only moves the windows you have open.">
    <form className="row layout-form" onSubmit={e => { e.preventDefault(); if (name.trim()) void save() }}>
      <input className="layout-name" value={name} onChange={e => setName(e.target.value)} placeholder="Name this layout" aria-label="Layout name" maxLength={40}/>
      <button className="btn primary" disabled={!name.trim() || busy || paused}>Save current layout</button>
    </form>
    {(list?.length ?? 0) > 1 && <label className="filter-layouts"><Search size={15} aria-hidden/>
      <input type="search" aria-label="Filter saved layouts" placeholder="Filter by name or app" value={filter} onChange={e => setFilter(e.target.value)}/></label>}
    {list && !shown.length && <div className="row empty">{list.length ? 'No matching layouts.' : 'No saved layouts yet.'}</div>}
    {shown.map(l => <Row key={l.name} label={l.name}
      sub={`${plural(l.windows, 'window')}${l.displays > 1 ? ` on ${l.displays} displays` : ''} · ${l.apps || 'No apps'} · ${new Date(l.savedAt * 1000).toLocaleDateString()}`}>
      <div className="btn-row">
        <button className="btn icon star" disabled={busy || paused} aria-pressed={pinned === l.name} aria-label={`Pin ${l.name}`} title={`Start with ${keyFor('start-workspace')}`}
          onClick={() => pinned === l.name ? void run(async () => { await api.pinLayout(null); setPinned(null); return 'Shortcut cleared' }) : setAsk({ kind: 'pin', name: l.name })}><Pin aria-hidden/></button>
        <button className="btn primary" disabled={busy || paused} aria-label={`Start ${l.name}`} onClick={() => setAsk({ kind: 'start', name: l.name })}><Play size={13} aria-hidden/> Start</button>
        <button className="btn icon star" aria-label={`Favorite ${l.name}`} title="Favorite" aria-pressed={stars.includes(l.name)} onClick={() => star(l.name)}><Star aria-hidden/></button>
        <button className="btn" disabled={busy || paused} aria-label={`Apply ${l.name}`} onClick={() => void run(async () => {
          const n = await api.layoutApply(l.name)
          if (!n) throw Error(`Open an app from ${l.name} first.`)
          return `Arranged ${plural(n, 'window')}`
        })}>Apply</button>
        <button className="quiet" disabled={busy} aria-label={`Delete ${l.name}`} onClick={() => setAsk({ kind: 'delete', name: l.name })}>Delete</button>
      </div>
    </Row>)}
    <Switch label="Minimize everything else" sub="When a layout is restored, windows that aren’t part of it go to the taskbar."
      checked={settings.layoutHidesOthers} onChange={layoutHidesOthers => update({ layoutHidesOthers }, true)}/>
    {(ask?.kind === 'delete' || ask?.kind === 'replace') && <Dialog title={`${ask.kind === 'delete' ? 'Delete' : 'Replace'} “${ask.name}”?`} onClose={() => setAsk(null)}>
      <p>{ask.kind === 'delete' ? 'This removes the saved layout. Open windows stay where they are.' : 'Your current window arrangement will replace the saved layout.'}</p>
      <div className="btn-row"><button className="btn" autoFocus onClick={() => setAsk(null)}>Cancel</button>
        <button className="btn primary" onClick={() => { setAsk(null); void (ask.kind === 'delete' ? remove(ask.name) : save(true)) }}>{ask.kind === 'delete' ? 'Delete layout' : 'Replace layout'}</button></div>
    </Dialog>}
    {(ask?.kind === 'start' || ask?.kind === 'pin') && <StartDialog name={ask.name} pin={ask.kind === 'pin'} onClose={() => setAsk(null)} onPinned={() => setPinned(ask.name)}/>}
  </Section>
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
  return <Dialog title={`${pin ? 'Pin' : 'Start'} “${name}”`} onClose={onClose} busy={busy}>
    <p>{apps?.length ? `Opens ${apps.map(appName).join(', ')} if they aren’t open. ` : apps ? 'Strider can’t open the apps in this layout by itself, so open them first. ' : ''}Then it arranges the windows.</p>
    {pin && <p>{keyFor('start-workspace')} will start this layout from anywhere.</p>}
    {!pin && <label className="extra-list">Open folders and websites
      <textarea className="workspace-text" rows={4} maxLength={12288} spellCheck={false} value={extras} placeholder={'C:\\Projects\nhttps://example.com'} onChange={e => setExtras(e.target.value)}/>
      <small>Up to six local folders or https links, one per line. Saved on this PC. Only Start opens them.</small></label>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <div className="btn-row"><button className="btn" disabled={busy} onClick={onClose}>Cancel</button>
      <button className="btn primary" disabled={busy || !apps} onClick={() => void run()}>{busy ? 'Starting…' : pin ? 'Pin layout' : 'Start layout'}</button></div>
  </Dialog>
}

function Share({ list, load }: { list: Layout[]; load: () => Promise<Layout[]> }) {
  const { paused, attempt } = useStore()
  const [source, setSource] = useState('')
  const selected = list.find(l => l.name === source)?.name ?? list[0]?.name ?? ''
  return <Section title="Share a layout" hint="A file with app names, column sizes, stacks and tabs. Window titles, links and folders stay private.">
    <div className="share-layout"><div className="btn-row">
      <select aria-label="Layout to share" value={selected} disabled={!list.length} onChange={e => setSource(e.target.value)}>
        {!list.length && <option value="">Nothing saved yet</option>}
        {list.map(l => <option key={l.name}>{l.name}</option>)}</select>
      <button className="btn" disabled={!selected} onClick={() => void attempt(async () => {
        const file = await api.exportLayout(selected)
        if (file) return `Saved ${file}`
      })}>Save as a file</button>
      <button className="btn" disabled={paused} onClick={() => void attempt(async () => {
        const name = await api.importLayout()
        if (!name) return
        await load()
        return `Added ${name}. Choose Apply when its apps are open.`
      })}>Open a layout file</button>
    </div></div>
  </Section>
}

const ICONS = [Code2, Film, GraduationCap, BriefcaseBusiness, PenTool, Headphones]

/** Two open windows at a fitting split. The choice is shown before anything moves. */
function Templates({ paused, onApplied }: { paused: boolean; onApplied: (name: string) => void }) {
  const { attempt, say, privacy } = useStore()
  const [open, setOpen] = useState<{ template: Template; strips: Strip[] } | null>(null)
  const [data, setData] = useState('')
  const preview = (template: Template) => void attempt(async () => setOpen({ template, strips: withTitles(await api.getStrips(), privacy) }))
  return <section className="section" aria-labelledby="templates-title">
    <h2 id="templates-title">Start with a template</h2>
    <div className="template-grid">{templates.map((t, i) => {
      const Icon = ICONS[i]!
      return <button key={t.name} className={`template t${i}`} disabled={paused} onClick={() => preview(t)}>
        <span className="mini-split" aria-hidden><i style={{ width: t.split + '%' }}><Icon size={18}/></i><i/></span>
        <b>{t.name}</b><small>{t.detail}</small></button>
    })}</div>
    <details className="portable"><summary>Share a split</summary>
      <p>Copy a split from the preview or paste one here. App names and files stay private.</p>
      <form className="layout-form" onSubmit={e => {
        e.preventDefault()
        try { preview({ name: 'Shared split', split: parseSplit(data), left: /$^/, right: /$^/, detail: '' }); setData('') }
        catch { say('That isn’t a Strider split. Copy it again from the preview.', true) }
      }}><input className="layout-name" aria-label="Shared split" placeholder="Paste a split" maxLength={800} value={data} onChange={e => setData(e.target.value)}/>
        <button className="btn" disabled={!data.trim() || paused}>Preview</button></form>
    </details>
    {open && <TemplateDialog {...open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onApplied(open.template.name) }}/>}
  </section>
}

function TemplateDialog({ template, strips, onClose, onDone }: { template: Template; strips: Strip[]; onClose: () => void; onDone: () => void }) {
  const start = (i: number) => suggest(strips[i], template)
  const [at, setAt] = useState(() => Math.max(0, strips.findIndex(s => suggest(s, template))))
  const [pair, setPair] = useState(() => start(at))
  const [percent, setPercent] = useState(template.split)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function apply() {
    if (!pair) return
    setBusy(true)
    try {
      if (!await api.pairWindows(pair[0], pair[1], percent)) throw Error('Leave focus mode and check that both windows are still open.')
      onDone()
    } catch (e) { setError(errorText(e)); setBusy(false) }
  }
  return <Dialog title={template.name} onClose={onClose} busy={busy} className="confirm-layout editor">
    {strips.length > 1 && <label>Display<select value={at} onChange={e => { const i = Number(e.target.value); setAt(i); setPair(start(i)); setError('') }}>
      {strips.map((s, i) => <option key={s.display} value={i}>{displayName(s, i)}</option>)}</select></label>}
    {pair ? <>
      <div className="mini-split" aria-hidden><i style={{ width: percent + '%' }}>{percent}%</i><i>{100 - percent}%</i></div>
      <input type="range" aria-label="Left window width" min={25} max={75} value={percent} aria-valuetext={`${percent}% left, ${100 - percent}% right`} onChange={e => setPercent(Number(e.target.value))}/>
      {([0, 1] as const).map(i => <label key={i}>{i ? 'Right' : 'Left'}<select value={pair[i]} onChange={e => setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>
        {pairable(strips[at]).map(w => <option key={w.id} value={w.id} disabled={w.id === pair[1 - i]}>{w.title}</option>)}</select></label>)}
      <label>Share split<input readOnly className="layout-name" value={splitText(percent)} onFocus={e => e.target.select()}/></label>
    </> : <p>Open two unpinned windows on one display in strip mode.</p>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <div className="btn-row"><button className="btn" disabled={busy} onClick={onClose}>Cancel</button>
      <button className="btn primary" disabled={busy || !pair} onClick={() => void apply()}>Apply split</button></div>
  </Dialog>
}

function Numbered() {
  const { settings, update, paused, attempt, keyFor, report, refreshReport, privacy } = useStore()
  const { strips: live, refresh } = useStrips(paused)
  const strips = live && withTitles(live, privacy)
  const [display, setDisplay] = useState('')
  const [pick, setPick] = useState('')
  const strip = strips?.find(s => s.display === display) ?? strips?.find(s => s.primary) ?? strips?.[0]
  const windows = (strips ?? []).flatMap(s => s.columns.flatMap(c => c.windows))
  useEffect(() => { if (live) void refreshReport().catch(() => {}) }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  const scratch = report.scratchpad
  const again = () => setTimeout(() => { void refresh(); void refreshReport() }, 280)

  return <>
    <section className="section" aria-labelledby="numbered-title">
      <div className="actions-heading"><h2 id="numbered-title">Nine workspaces per display</h2>
        {strips && strips.length > 1 && strip && <Choice label="Display" value={strip.display} onChange={setDisplay} options={strips.map((s, i) => [s.display, displayName(s, i)] as const)}/>}</div>
      <p className="hint">One shows at a time. The others keep their windows arranged, out of sight. Pausing or quitting brings every window back.</p>
      <ol className="workspace-grid">{Array.from({ length: 9 }, (_, i) => i + 1).map(n => {
        const count = strip?.workspaces.find(([w]) => w === n)?.[1] ?? 0
        const here = strip?.workspace === n
        return <li key={n} className={'zcard' + (here ? ' on' : '')}>
          <div className="workspace-line"><b>{n}</b><Keys combo={keyFor(`workspace-${n}`)}/></div>
          <input className="layout-name" aria-label={`Name of workspace ${n}`} placeholder="Name" maxLength={24} value={settings.workspaceNames[n] ?? ''}
            onChange={e => update({ workspaceNames: { ...settings.workspaceNames, [n]: e.target.value } })}/>
          <div className="workspace-line"><span className="small">{count ? plural(count, 'window') : 'Empty'}</span>
            <button className="btn" disabled={paused || !strip || here} aria-label={`${here ? 'Showing' : 'Show'} workspace ${n}`} onClick={() => void attempt(async () => {
              if (!await api.showWorkspace(strip!.display, n)) throw Error('That workspace can’t be shown right now.')
              await refresh()
            })}>{here ? 'Showing' : 'Show'}</button></div>
        </li>
      })}</ol>
      <p className="hint after">Send the window you’re using with <Keys combo={keyFor('send-to-workspace-1')}/> to <Keys combo="9"/>.</p>
    </section>
    <Section title="Scratchpad" hint="One window that appears on top of everything with a key press, and hides with the same key.">
      {scratch ? <Row label={appName(scratch[1])} sub={scratch[2] ? 'On screen now' : 'Hidden'}><div className="btn-row">
        <button className="btn" onClick={() => void attempt(async () => { await api.showScratchpad(!scratch[2]); again() })}>{scratch[2] ? 'Hide' : 'Show'}</button>
        <button className="btn" onClick={() => void attempt(async () => { await api.windowOp(scratch[0], 'mini'); again() })}>Return to strip</button></div>
      </Row> : <Row label="Choose a window" sub={paused ? 'Resume tiling first.' : undefined}><div className="btn-row">
        <select aria-label="Window for the scratchpad" value={windows.some(w => w.id === pick) ? pick : ''} disabled={!windows.length} onChange={e => setPick(e.target.value)}>
          <option value="" disabled>{windows.length ? 'Choose a window' : 'No windows open'}</option>
          {windows.map(w => <option key={w.id} value={w.id}>{w.title}</option>)}</select>
        <button className="btn primary" disabled={!windows.some(w => w.id === pick)} onClick={() => void attempt(async () => {
          if (!await api.windowOp(pick, 'set-scratchpad')) throw Error('That window has closed.')
          again()
        })}>Use as scratchpad</button></div>
      </Row>}
      <Row label="Show or hide it"><Keys combo={keyFor('scratchpad')}/></Row>
      <Row label="Make the window you’re using the scratchpad"><Keys combo={keyFor('set-scratchpad')}/></Row>
    </Section>
  </>
}
