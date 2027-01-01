import { useStore } from './store.tsx'
import { Choice, Color, Keys, PageHead, Row, Section, Slider, Switch } from './ui.tsx'

export default function Look() {
  const { settings, update, boot, keyFor } = useStore()
  const dots = settings.indicatorStyle
  const dot = (patch: Partial<typeof dots>) => update({ indicatorStyle: { ...dots, ...patch } })
  return <>
    <PageHead title="Appearance">Help your eyes find the window you’re working in.</PageHead>
    <Section title="Color">
      <Row label="Theme" sub="For Strider’s own windows."><Choice label="Theme" value={settings.theme} options={[['system', 'Same as Windows'], ['light', 'Light'], ['dark', 'Dark']]} onChange={theme => update({ theme }, true)}/></Row>
      <Switch label="Use my Windows accent color" disabled={!boot.systemAccent} checked={settings.useSystemAccent} onChange={useSystemAccent => update({ useSystemAccent }, true)}
        sub={boot.systemAccent ? <>Settings match the color you picked in Windows (<span className="swatch" style={{ background: boot.systemAccent }}/> {boot.systemAccent}). Off: Strider blue.</> : 'Windows has no accent color set, so Strider blue is used.'}/>
    </Section>
    <Section title="Focus border">
      <Switch label="Show a border around the focused window" checked={settings.focusBorder} onChange={focusBorder => update({ focusBorder }, true)}/>
      <Color label="Border color" value={settings.borderColor} onChange={borderColor => update({ borderColor })}/>
      <Slider label="Border thickness" value={settings.borderWidth} min={1} max={12} onChange={borderWidth => update({ borderWidth })}/>
      <Switch label="Glow" sub="A soft light around the border." checked={settings.borderGlow} onChange={borderGlow => update({ borderGlow }, true)}/>
    </Section>
    <Section title="Other windows">
      <Switch label="Darken every window except the focused one" checked={settings.dimInactive} onChange={dimInactive => update({ dimInactive }, true)}/>
      <Slider label="How dark" value={settings.dimAmount} min={5} max={90} step={5} unit="%" onChange={dimAmount => update({ dimAmount })}/>
      <Switch label="Thin outline around the others" checked={settings.outlineOthers} onChange={outlineOthers => update({ outlineOthers }, true)}/>
      <Color label="Outline color" value={settings.outlineColor} onChange={outlineColor => update({ outlineColor })}/>
    </Section>
    <Section title="Strip indicator" hint={<>A dot island at the bottom of the screen: one dot per window, the focused one stretched. Click a dot to jump, drag to reorder. Hold <Keys combo="Ctrl+Alt"/> to keep it up.</>}>
      <Switch label="Show the strip indicator when moving around" checked={settings.indicator} onChange={indicator => update({ indicator }, true)}/>
      <Row label="Preview"><span className="dots" aria-hidden style={{ gap: dots.spacing, borderRadius: dots.backgroundRadius, background: dots.backgroundColor }}>
        {[0, 1, 2, 3].map(i => <i key={i} style={{ width: i === 1 ? dots.fullWidth : dots.minWidth, height: dots.height, borderRadius: dots.blockRadius, background: i === 1 ? settings.borderColor : dots.blockColor }}/>)}</span></Row>
      <Row label="Jump to a window by its dot"><Keys combo={keyFor('jump-1')}/></Row>
    </Section>
    <Section title="Dot island style" hint="Sizes are at 100% display scaling. Strider scales them for your screen.">
      <Slider label="Dot width" value={dots.minWidth} min={4} max={40} onChange={minWidth => dot({ minWidth, fullWidth: Math.max(minWidth, dots.fullWidth) })}/>
      <Slider label="Focused dot width" sub="The focused window’s dot stretches into a pill." value={dots.fullWidth} min={dots.minWidth} max={120} onChange={fullWidth => dot({ fullWidth })}/>
      <Slider label="Dot height" value={dots.height} min={4} max={30} onChange={height => dot({ height })}/>
      <Slider label="Space between dots" value={dots.spacing} min={0} max={30} onChange={spacing => dot({ spacing })}/>
      <Slider label="Dot corner radius" value={dots.blockRadius} min={0} max={30} onChange={blockRadius => dot({ blockRadius })}/>
      <Slider label="Island corner radius" value={dots.backgroundRadius} min={0} max={40} onChange={backgroundRadius => dot({ backgroundRadius })}/>
      <Color label="Island color" value={dots.backgroundColor} onChange={backgroundColor => dot({ backgroundColor })}/>
      <Color label="Dot color" sub="The focused dot uses the border color." value={dots.blockColor} onChange={blockColor => dot({ blockColor })}/>
    </Section>
  </>
}
