import { useState } from 'react'
import { activeLook, lookOf, looks, readLocal, saveLocal, type Look as LookValues } from './lib.ts'
import { useStore } from './store.tsx'
import { Choice, Color, PageHead, Row, Section, Slider, Switch } from './ui.tsx'

interface Saved { name: string; patch: LookValues }

export default function Look() {
  const { settings, update, boot } = useStore()
  const [before, setBefore] = useState<LookValues | null>(null)
  const dots = settings.indicatorStyle
  const dot = (patch: Partial<typeof dots>) => update({ indicatorStyle: { ...dots, ...patch } })
  const use = (patch: Partial<LookValues>) => { setBefore(before ?? lookOf(settings)); update(patch, true) }
  const active = activeLook(settings)

  return <>
    <PageHead title="Appearance">How Strider looks, and how it marks the window you’re using.</PageHead>
    <Section title="Theme">
      <Row label="Strider’s window"><Choice label="Theme" value={settings.theme} options={[['system', 'Same as Windows'], ['light', 'Light'], ['dark', 'Dark']]} onChange={theme => update({ theme }, true)}/></Row>
      <Switch label="Use my Windows accent color" sub={boot.systemAccent ? undefined : 'Windows has no accent color set.'} disabled={!boot.systemAccent}
        checked={settings.useSystemAccent} onChange={useSystemAccent => update({ useSystemAccent }, true)}/>
    </Section>

    <section className="section" aria-labelledby="looks-title">
      <div className="section-head"><h2 id="looks-title">Looks</h2>{before && <button className="quiet" onClick={() => { update(before, true); setBefore(null) }}>Go back to how it was</button>}</div>
      <p className="hint">Set spacing, dimming, the border, the dots and motion in one click.</p>
      <div className="cards">{looks.map(l => <button key={l.name} className="card" aria-pressed={l.name === active} onClick={() => { if (l.name !== active) use(l.patch) }}>
        <span className={'look-preview ' + l.name.split(' ')[0]!.toLowerCase()} aria-hidden><i/><i/><i/></span><b>{l.name}</b><small>{l.detail}</small></button>)}</div>
      <MyLooks onUse={use}/>
    </section>

    <Section title="Focused window">
      <Switch label="Border" checked={settings.focusBorder} onChange={focusBorder => update({ focusBorder }, true)}/>
      <Color label="Border color" value={settings.borderColor} onChange={borderColor => update({ borderColor })}/>
      <Slider label="Border thickness" value={settings.borderWidth} min={1} max={12} onChange={borderWidth => update({ borderWidth })}/>
      <Switch label="Glow" sub="A soft light around the border." checked={settings.borderGlow} onChange={borderGlow => update({ borderGlow }, true)}/>
    </Section>
    <Section title="Other windows">
      <Switch label="Thin outline" checked={settings.outlineOthers} onChange={outlineOthers => update({ outlineOthers }, true)}/>
      <Color label="Outline color" value={settings.outlineColor} onChange={outlineColor => update({ outlineColor })}/>
      <Switch label="Dim them" checked={settings.dimInactive} onChange={dimInactive => update({ dimInactive }, true)}/>
      <Slider label="How dark" value={settings.dimAmount} min={5} max={90} step={5} unit="%" onChange={dimAmount => update({ dimAmount })}/>
    </Section>
    <Section title="Space and motion">
      <Slider label="Gap between windows" value={settings.innerGap} min={0} max={40} zero="None" onChange={innerGap => update({ innerGap })}/>
      <Slider label="Gap at the screen edges" value={settings.outerGap} min={0} max={40} zero="None" onChange={outerGap => update({ outerGap })}/>
      <Slider label="Animation" sub="How long windows take to glide into place." value={settings.animMs} min={0} max={600} step={20} unit=" ms" zero="Off" onChange={animMs => update({ animMs })}/>
      <Row label="Windows move" sub="One at a time never waits for an app that has stopped responding.">
        <Choice label="Windows move" value={settings.animMode} options={[['async', 'One at a time'], ['defer', 'All together']]} onChange={animMode => update({ animMode }, true)}/></Row>
    </Section>
    <Section title="Dots" hint="A row of dots at the bottom of the screen while you move around, one per window. Click one to jump, drag to reorder.">
      <Switch label="Show the dots" checked={settings.indicator} onChange={indicator => update({ indicator }, true)}/>
      {settings.indicator && <>
        <Row label="Preview"><span className="dots" aria-hidden style={{ gap: dots.spacing, borderRadius: dots.backgroundRadius, background: dots.backgroundColor }}>
          {[0, 1, 2, 3].map(i => <i key={i} style={{ width: i === 1 ? dots.fullWidth : dots.minWidth, height: dots.height, borderRadius: dots.blockRadius, background: i === 1 ? settings.borderColor : dots.blockColor }}/>)}</span></Row>
        <Slider label="Dot width" value={dots.minWidth} min={4} max={40} onChange={minWidth => dot({ minWidth, fullWidth: Math.max(minWidth, dots.fullWidth) })}/>
        <Slider label="Focused dot width" value={dots.fullWidth} min={dots.minWidth} max={120} onChange={fullWidth => dot({ fullWidth })}/>
        <Slider label="Dot height" value={dots.height} min={4} max={30} onChange={height => dot({ height })}/>
        <Slider label="Space between dots" value={dots.spacing} min={0} max={30} onChange={spacing => dot({ spacing })}/>
        <Slider label="Dot corners" value={dots.blockRadius} min={0} max={30} onChange={blockRadius => dot({ blockRadius })}/>
        <Slider label="Background corners" value={dots.backgroundRadius} min={0} max={40} onChange={backgroundRadius => dot({ backgroundRadius })}/>
        <Color label="Background color" value={dots.backgroundColor} onChange={backgroundColor => dot({ backgroundColor })}/>
        <Color label="Dot color" sub="The focused dot uses the border color." value={dots.blockColor} onChange={blockColor => dot({ blockColor })}/>
      </>}
    </Section>
  </>
}

function MyLooks({ onUse }: { onUse: (patch: LookValues) => void }) {
  const { settings, say } = useStore()
  const now = lookOf(settings)
  const [name, setName] = useState('')
  const [mine, setMine] = useState<Saved[]>(() => {
    try {
      const data: unknown = JSON.parse(readLocal('customLooks', '[]'))
      return Array.isArray(data) ? data.filter((l): l is Saved => typeof l?.name === 'string' && l.patch &&
        Object.entries(now).every(([k, v]) => typeof l.patch[k] === typeof v)).slice(0, 12) : []
    } catch { return [] }
  })
  function keep(next: Saved[]) {
    if (!saveLocal('customLooks', JSON.stringify(next))) { say('Strider couldn’t save your looks on this PC.', true); return }
    setMine(next)
    setName('')
  }
  return <>
    {mine.length > 0 && <div className="rows">{mine.map(l => <Row key={l.name} label={l.name}>
      <button onClick={() => onUse(lookOf(l.patch))}>Use</button>
      <button className="quiet" aria-label={`Remove ${l.name}`} onClick={() => keep(mine.filter(x => x !== l))}>Remove</button></Row>)}</div>}
    <form className="inline-form" onSubmit={e => {
      e.preventDefault()
      const wanted = name.trim()
      if (!wanted) return
      if (mine.length >= 12) say('You can keep 12 looks. Remove one first.', true)
      else if (mine.some(l => l.name.toLowerCase() === wanted.toLowerCase())) say('You already have a look with that name.', true)
      else keep([...mine, { name: wanted, patch: now }])
    }}>
      <input aria-label="Name for your own look" placeholder="Name your current look" maxLength={32} value={name} onChange={e => setName(e.target.value)}/>
      <button disabled={!name.trim()}>Save look</button>
    </form>
  </>
}
