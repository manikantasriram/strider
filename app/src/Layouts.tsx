// Zones: fixed areas of the screen instead of a strip.
import { zonesOf } from './lib.ts'
import { useStore } from './store.tsx'
import { Keys, PageHead, Row, Section, Slider, Switch } from './ui.tsx'

const ZONES: [id: string, name: string, detail: string][] = [
  ['priority', 'Priority', 'Wide center, a narrow zone each side'],
  ['main-side', 'Main + side', 'One big zone, two stacked beside it'],
  ['columns-3', '3 columns', 'Three equal columns'],
  ['columns-2', '2 columns', 'Two equal halves'],
  ['grid-2x2', '2 x 2 grid', 'Four equal quarters'],
  ['rows-2', '2 rows', 'Top and bottom halves'],
]

function ZonePreview({ id }: { id: string }) {
  return <span className="zprev" aria-hidden>{zonesOf(id).map(([x, y, w, h], i) =>
    <span key={i} className="zcell" style={{ left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }}><b>{i + 1}</b></span>)}</span>
}

export default function Layouts() {
  const { settings, update, keyFor } = useStore()
  const current = settings.zoneLayout || 'priority'
  const grid = /^grid-(\d)x(\d)$/.exec(current)
  const rows = Number(grid?.[1] ?? 2)
  const cols = Number(grid?.[2] ?? 3)
  const custom = !ZONES.some(([id]) => id === current)
  const pick = (zoneLayout: string) => update({ zoneLayout }, true)
  return <>
    <PageHead title="Layouts">Press <Keys combo={keyFor('toggle-zones')}/> to use zones on the active display.</PageHead>
    <section className="section" aria-labelledby="zones-title">
      <h2 id="zones-title">Layout</h2>
      <p className="hint">Used when you turn zones on. <Keys combo={keyFor('next-zone-layout')}/> goes through these while zones are on.</p>
      <div className="card"><div className="zgrid" role="radiogroup" aria-labelledby="zones-title">{ZONES.map(([id, name, detail]) =>
        <label key={id} className={'zcard' + (current === id ? ' on' : '')}>
          <input type="radio" name="zone-layout" className="sr-only" checked={current === id} onChange={() => pick(id)}/>
          <ZonePreview id={id}/><span className="zname">{name}</span><span className="zsub">{detail}</span></label>)}</div></div>
    </section>
    <Section title="Custom grid" hint="Any grid up to 6 x 6. Picking it here makes it the layout above.">
      <Slider label="Rows" value={rows} min={1} max={6} unit="" onChange={r => pick(`grid-${r}x${cols}`)}/>
      <Slider label="Columns" value={cols} min={1} max={6} unit="" onChange={c => pick(`grid-${rows}x${c}`)}/>
      <Row label={custom ? 'In use' : 'Preview'} sub={custom ? `Zones use a ${rows} x ${cols} grid.` : 'Move a slider to use this grid.'}><ZonePreview id={`grid-${rows}x${cols}`}/></Row>
    </Section>
    <Section title="Smart Snap" hint="Drop in a gap to snap to the nearest zone.">
      <Switch label="Hold Shift while dragging to pick a zone" sub="On: drag normally and hold Shift to see the zones and drop into one. Off: the zones show on every drag."
        checked={settings.zoneSnapShift} onChange={zoneSnapShift => update({ zoneSnapShift }, true)}/>
    </Section>
    <Section title="Keys in zone mode">
      <Row label="Zones on or off" sub="For the display you’re on."><Keys combo={keyFor('toggle-zones')}/></Row>
      <Row label="Next zone layout"><Keys combo={keyFor('next-zone-layout')}/></Row>
      <Row label="Focus the zone to the left or right"><Keys combo={keyFor('focus-left')}/><Keys combo={keyFor('focus-right')}/></Row>
      <Row label="Move the window to another zone"><Keys combo={keyFor('move-left')}/><Keys combo={keyFor('move-right')}/></Row>
      <Row label="Switch between windows sharing a zone"><Keys combo={keyFor('focus-up')}/><Keys combo={keyFor('focus-down')}/></Row>
    </Section>
  </>
}
