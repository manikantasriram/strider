import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Info, KeyRound, Keyboard, LayoutDashboard, ListChecks, Mail, Monitor, Palette, SlidersHorizontal } from 'lucide-react'
import { api, isTauri, showWindow } from './api'

// One spring for the whole app: quick, settles without a wobble.
const SPRING = { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 }

const PAGES = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'look', label: 'Look', icon: Palette },
  { id: 'hotkeys', label: 'Hotkeys', icon: Keyboard },
  { id: 'zones', label: 'Zones', icon: LayoutDashboard },
  { id: 'rules', label: 'Rules', icon: ListChecks },
  { id: 'displays', label: 'Displays', icon: Monitor },
  { id: 'license', label: 'Licence', icon: KeyRound },
  { id: 'about', label: 'About', icon: Info },
]

const MODS = ['Ctrl', 'Win', 'Alt', 'Shift']

export default function App() {
  const [boot, setBoot] = useState(null) // keys, defaults, path, version
  const [settings, setSettings] = useState(null)
  const [report, setReport] = useState(null)
  const [paused, setPaused] = useState(false)
  const [autostart, setAutostart] = useState(false)
  // The app opens settings at index.html#license when the trial ends.
  const [page, setPage] = useState(() => {
    const h = window.location.hash.slice(1)
    return PAGES.some((p) => p.id === h) ? h : 'general'
  })
  const [license, setLicense] = useState(null)
  const [error, setError] = useState(null)
  const [status, setStatus] = useState('')
  const timer = useRef(null)

  useEffect(() => {
    api.getState()
      .then((s) => {
        setBoot(s)
        setSettings(s.settings)
        setReport(s.report)
        setPaused(s.report.paused)
        setAutostart(s.autostart)
      })
      .catch((e) => setError(String(e)))
    api.licenseStatus().then(setLicense).catch(() => {})
    const offs = [
      api.onPausedChanged(setPaused),
      api.onLicenseChanged(setLicense),
      api.onOpenPage((p) => { if (PAGES.some((x) => x.id === p)) setPage(p) }),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  async function apply(next) {
    setStatus('Applying…')
    try {
      const res = await api.applySettings(next)
      setSettings(res.settings)
      setReport(res.report)
      setError(null)
      setStatus('Saved')
    } catch (e) {
      setError(String(e))
      setStatus('')
    }
  }

  // Every change applies live. Debounced, so dragging a slider doesn't send
  // dozens of updates.
  function update(patch, { now = false } = {}) {
    const next = { ...settings, ...patch }
    setSettings(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => apply(next), now ? 0 : 150)
  }

  const ready = Boolean(settings && report && boot)
  // Show the window only once the first real frame is painted: no white
  // flash and no half-drawn page.
  useEffect(() => {
    if (ready || (error && !settings)) requestAnimationFrame(() => requestAnimationFrame(() => showWindow()))
  }, [ready, error, settings])

  if (error && !settings) {
    return <div className="fatal"><h1>Strider</h1><p>{error}</p></div>
  }
  if (!ready) {
    return <Skeleton />
  }

  return (
    <MotionConfig transition={SPRING} reducedMotion="user">
    <div className="shell">
      <nav className="side">
        <div className="brand">
          <StripMark />
          <div>
            <div className="brand-name">Strider</div>
            <div className="brand-sub">{license && !license.allowed ? 'Trial ended' : paused ? 'Paused' : `Tiling ${report.windows} window${report.windows === 1 ? '' : 's'}`}</div>
          </div>
        </div>
        {PAGES.map((p) => (
          <button key={p.id} className={`nav ${page === p.id ? 'on' : ''}`} onClick={() => setPage(p.id)} aria-current={page === p.id ? 'page' : undefined}>
            {page === p.id && <motion.span layoutId="nav-pill" className="nav-pill" aria-hidden />}
            <p.icon className="nav-icon" size={18} strokeWidth={1.75} aria-hidden /><span className="nav-label">{p.label}</span>
          </button>
        ))}
        <div className="side-foot">
          {!isTauri && <div className="preview-tag">Browser preview: sample data</div>}
          <div className="side-version">Strider {boot.version}</div>
          <div className={`save-status ${error ? 'bad' : ''}`}>{error ?? status}</div>
        </div>
      </nav>

      <main className="content">
        {license && !license.allowed && page !== 'license' && (
          <div className="banner" role="alert">
            <span>{license.status.state === 'expired' ? 'Your free trial has ended, so tiling is paused and your windows are back where they were.' : 'Strider needs to check your licence, so tiling is paused.'}</span>
            <button className="btn primary" onClick={() => setPage('license')}>{license.status.state === 'expired' ? 'Buy or enter key' : 'Check licence'}</button>
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={page}
          className="page"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.09 } }}
        >
        {page === 'general' && (
          <General
            settings={settings}
            update={update}
            paused={paused}
            onPause={async (p) => setPaused(await api.setPaused(p))}
            autostart={autostart}
            onAutostart={async (on) => {
              try { setAutostart(await api.setAutostart(on)) } catch (e) { setError(String(e)) }
            }}
          />
        )}
        {page === 'look' && <Look settings={settings} update={update} />}
        {page === 'hotkeys' && <Hotkeys report={report} keys={boot.keys} update={update} />}
        {page === 'zones' && <Zones settings={settings} update={update} />}
        {page === 'rules' && <Rules settings={settings} update={update} />}
        {page === 'displays' && <Displays settings={settings} report={report} update={update} />}
        {page === 'license' && license && <License license={license} setLicense={setLicense} setStatus={setStatus} />}
        {page === 'about' && <About boot={boot} report={report} setStatus={setStatus} />}
        </motion.div>
        </AnimatePresence>
      </main>
    </div>
    </MotionConfig>
  )
}

function Skeleton() {
  return (
    <div className="shell" aria-busy="true" aria-label="Loading settings">
      <nav className="side">
        <div className="sk sk-brand" />
        {PAGES.map((p) => <div key={p.id} className="sk sk-nav" />)}
      </nav>
      <main className="content">
        <div className="sk sk-title" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
      </main>
    </div>
  )
}

function StripMark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="7" width="7" height="18" rx="2" className="mark-dim" />
      <rect x="10" y="4" width="12" height="24" rx="2.5" className="mark-on" />
      <rect x="24" y="7" width="7" height="18" rx="2" className="mark-dim" />
    </svg>
  )
}

function Section({ title, hint, children }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {hint && <p className="hint">{hint}</p>}
      <div className="card">{children}</div>
    </section>
  )
}

function Row({ label, sub, children }) {
  return (
    <div className="row">
      <div className="row-text">
        <div className="row-label">{label}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      <div className="row-control">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="track"><span className="thumb" /></span>
    </label>
  )
}

function Slider({ value, min, max, step = 1, unit, onChange, zeroLabel, label }) {
  return (
    <div className="slider">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="slider-value">{value === 0 && zeroLabel ? zeroLabel : `${value}${unit}`}</span>
    </div>
  )
}

function Segmented({ value, options, onChange }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  )
}

function General({ settings, update, paused, onPause, autostart, onAutostart }) {
  const [newPreset, setNewPreset] = useState('')
  const presets = settings.widthPresets
  return (
    <>
      <header className="page-head">
        <h1>General</h1>
        <p>Changes apply right away. There's nothing to save.</p>
      </header>

      <Section title="Startup">
        <Row label="Start Strider with Windows" sub="On by default. Strider runs quietly in the tray from sign-in with your saved settings, so you never need to keep this window open.">
          <Toggle checked={autostart} onChange={onAutostart} label="Start with Windows" />
        </Row>
      </Section>

      <Section title="Tiling">
        <Row label="Pause tiling" sub="Puts every window back where it was until you resume.">
          <Toggle checked={paused} onChange={onPause} label="Pause tiling" />
        </Row>
        <Row label="Restore my layout" sub="Column order, widths, stacks and tabs come back after a restart.">
          <Toggle checked={settings.restoreSession} onChange={(v) => update({ restoreSession: v }, { now: true })} label="Restore layout" />
        </Row>
      </Section>

      <Section title="Layout">
        <Row label="Gap between windows" sub="0 puts windows edge to edge.">
          <Slider label="Gap between windows" value={settings.innerGap} min={0} max={40} unit=" px" onChange={(v) => update({ innerGap: v })} />
        </Row>
        <Row label="Gap at screen edges">
          <Slider label="Gap at screen edges" value={settings.outerGap} min={0} max={40} unit=" px" onChange={(v) => update({ outerGap: v })} />
        </Row>
        <Row label="Focused window goes" sub="Edge scrolls as little as possible. Center always puts it in the middle.">
          <Segmented value={settings.align} options={[['edge', 'Nearest edge'], ['center', 'Center']]} onChange={(v) => update({ align: v }, { now: true })} />
        </Row>
        <Row label="Keep original height" sub="Windows keep the height they opened with, aligned to the top, instead of filling the screen top to bottom.">
          <Toggle checked={settings.keepOriginalHeight} onChange={(v) => update({ keepOriginalHeight: v }, { now: true })} label="Keep original height" />
        </Row>
        <Row label="Scroll the strip with Ctrl+Alt + wheel" sub="Hold Ctrl+Alt and turn the mouse wheel or swipe two fingers on the touchpad; it snaps to the nearest window when you stop.">
          <Toggle checked={settings.scrollPan} onChange={(v) => update({ scrollPan: v }, { now: true })} label="Scroll to pan" />
        </Row>
      </Section>

      <Section title="Width presets" hint="Cycle width steps through these. Add your own or remove any.">
        <div className="row presets">
          <div className="chips">
            {presets.map((p) => (
              <span key={p} className="preset">
                {p}%
                <button aria-label={`Remove ${p}%`} disabled={presets.length <= 1} onClick={() => update({ widthPresets: presets.filter((x) => x !== p) }, { now: true })}>×</button>
              </span>
            ))}
          </div>
          <form className="add-preset" onSubmit={(e) => {
            e.preventDefault()
            const n = parseInt(newPreset, 10)
            if (n >= 5 && n <= 300 && !presets.includes(n)) update({ widthPresets: [...presets, n].sort((a, b) => a - b) }, { now: true })
            setNewPreset('')
          }}>
            <input type="number" min="5" max="300" placeholder="e.g. 40" value={newPreset} onChange={(e) => setNewPreset(e.target.value)} aria-label="New preset percent" />
            <button className="btn" type="submit">Add</button>
          </form>
        </div>
        <Row label="Extra-wide widths" sub="Also adds 150 % and 200 %: windows wider than the screen.">
          <Toggle checked={settings.widePresets} onChange={(v) => update({ widePresets: v }, { now: true })} label="Extra-wide widths" />
        </Row>
      </Section>

      <Section title="Animation">
        <Row label="Animation length" sub="How long windows take to glide into place.">
          <Slider label="Animation length" value={settings.animMs} min={0} max={600} step={20} unit=" ms" zeroLabel="Off" onChange={(v) => update({ animMs: v })} />
        </Row>
        <Row label="Method" sub="One at a time is smoother on this PC and never waits on a frozen app.">
          <Segmented value={settings.animMode} options={[['async', 'One at a time'], ['defer', 'All together']]} onChange={(v) => update({ animMode: v }, { now: true })} />
        </Row>
      </Section>
    </>
  )
}

function Look({ settings, update }) {
  return (
    <>
      <header className="page-head">
        <h1>Look</h1>
        <p>Help your eyes find the window you're working in.</p>
      </header>
      <Section title="Focus border">
        <Row label="Show a border around the focused window">
          <Toggle checked={settings.focusBorder} onChange={(v) => update({ focusBorder: v }, { now: true })} label="Focus border" />
        </Row>
        <Row label="Colour">
          <input type="color" className="color" value={settings.borderColor} onChange={(e) => update({ borderColor: e.target.value })} aria-label="Border colour" />
        </Row>
        <Row label="Thickness">
          <Slider label="Border thickness" value={settings.borderWidth} min={1} max={12} unit=" px" onChange={(v) => update({ borderWidth: v })} />
        </Row>
      </Section>
      <Section title="Dim inactive windows">
        <Row label="Darken every window except the focused one">
          <Toggle checked={settings.dimInactive} onChange={(v) => update({ dimInactive: v }, { now: true })} label="Dim inactive" />
        </Row>
        <Row label="How dark">
          <Slider label="Dim amount" value={settings.dimAmount} min={5} max={90} step={5} unit=" %" onChange={(v) => update({ dimAmount: v })} />
        </Row>
      </Section>
      <Section title="Strip indicator" hint="A dot island at the bottom of the screen: one dot per window, the focused one stretched. Hover a dot to see its title, click to jump, drag to reorder. Hold Ctrl+Alt to keep it up.">
        <Row label="Show the strip indicator when moving around">
          <Toggle checked={settings.indicator} onChange={(v) => update({ indicator: v }, { now: true })} label="Strip indicator" />
        </Row>
      </Section>
      <IndicatorStyle style={settings.indicatorStyle} onChange={(s) => update({ indicatorStyle: s })} />
    </>
  )
}

function IndicatorStyle({ style, onChange }) {
  const set = (k) => (v) => onChange({ ...style, [k]: v })
  return (
    <Section title="Dot island style" hint="Sizes are at 100 % display scaling; Strider scales them for your screen.">
      <Row label="Dot width"><Slider label="Dot width" value={style.minWidth} min={4} max={40} unit=" px" onChange={set('minWidth')} /></Row>
      <Row label="Focused dot width" sub="The focused window's dot stretches into a pill."><Slider label="Focused dot width" value={style.fullWidth} min={style.minWidth} max={120} unit=" px" onChange={set('fullWidth')} /></Row>
      <Row label="Dot height"><Slider label="Dot height" value={style.height} min={4} max={30} unit=" px" onChange={set('height')} /></Row>
      <Row label="Space between dots"><Slider label="Dot spacing" value={style.spacing} min={0} max={30} unit=" px" onChange={set('spacing')} /></Row>
      <Row label="Dot corner radius"><Slider label="Dot corner radius" value={style.blockRadius} min={0} max={30} unit=" px" onChange={set('blockRadius')} /></Row>
      <Row label="Island corner radius"><Slider label="Island corner radius" value={style.backgroundRadius} min={0} max={40} unit=" px" onChange={set('backgroundRadius')} /></Row>
      <Row label="Island colour"><input type="color" className="color" value={style.backgroundColor} onChange={(e) => set('backgroundColor')(e.target.value)} aria-label="Indicator background colour" /></Row>
      <Row label="Dot colour" sub="The focused dot uses the focus border colour."><input type="color" className="color" value={style.blockColor} onChange={(e) => set('blockColor')(e.target.value)} aria-label="Indicator block colour" /></Row>
    </Section>
  )
}


function parseCombo(s) {
  const parts = (s || '').split('+')
  return { mods: new Set(parts.slice(0, -1)), key: parts[parts.length - 1] || '' }
}

function formatCombo(mods, key) {
  return [...MODS.filter((m) => mods.has(m)), key].join('+')
}

function Hotkeys({ report, keys, update }) {
  // The combos active right now; editing one row sends all of them.
  const active = Object.fromEntries(report.hotkeys.filter((h) => h.combo).map((h) => [h.action, h.combo]))

  function change(action, combo) {
    update({ hotkeys: { ...active, [action]: combo } }, { now: true })
  }

  return (
    <>
      <header className="page-head">
        <h1>Hotkeys</h1>
        <p>Pick modifiers and a key. If Windows or another app already uses a combo, Strider keeps the old one and tells you.</p>
      </header>
      <section className="section">
        <div className="card">
          {report.hotkeys.map((h) => {
            const value = parseCombo(h.ok ? h.combo : h.requested)
            const needsMod = !['Ctrl', 'Win', 'Alt'].some((m) => value.mods.has(m))
            return (
              <div className="row hk" key={h.action} data-action={h.action}>
                <div className="row-text">
                  <div className="row-label cap">{h.label}</div>
                  <Badge h={h} />
                </div>
                <div className="row-control hk-edit">
                  {MODS.map((m) => (
                    <button
                      key={m}
                      className={`chip ${value.mods.has(m) ? 'on' : ''}`}
                      aria-pressed={value.mods.has(m)}
                      onClick={() => {
                        const mods = new Set(value.mods)
                        mods.has(m) ? mods.delete(m) : mods.add(m)
                        if (['Ctrl', 'Win', 'Alt'].some((x) => mods.has(x))) change(h.action, formatCombo(mods, value.key))
                      }}
                    >{m}</button>
                  ))}
                  <span className="plus">+</span>
                  <select value={value.key} onChange={(e) => change(h.action, formatCombo(value.mods, e.target.value))} aria-label={`Key for ${h.label}`}>
                    {keys.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  {needsMod && <span className="warn">needs Ctrl, Win or Alt</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div className="actions">
          <button className="btn" onClick={() => update({ hotkeys: {} }, { now: true })}>Reset to defaults</button>
        </div>
      </section>
    </>
  )
}

function Badge({ h }) {
  if (!h.ok) return <div className="badge bad">{h.note || 'Taken by Windows or another app'}</div>
  if (h.note) return <div className="badge warn">Active · {h.note}</div>
  return <div className="badge good">Active</div>
}

const RULE_ACTIONS = [
  ['float', 'Always float'],
  ['tile', 'Always tile'],
  ['width', 'Open at width (%)'],
  ['slot', 'Fixed spot on the strip (#)'],
  ['pin-left', 'Pin to left edge'],
  ['pin-right', 'Pin to right edge'],
]

// ---- Zones (FancyZones-style) -------------------------------------------

/** Zones of a layout id, in fractions, mirroring crates/layout/src/zones.rs. */
function zonesOf(id) {
  const even = (n, horizontal) => Array.from({ length: n }, (_, i) =>
    horizontal ? [i / n, 0, 1 / n, 1] : [0, i / n, 1, 1 / n])
  if (id === 'priority') return [[0, 0, 0.25, 1], [0.25, 0, 0.5, 1], [0.75, 0, 0.25, 1]]
  if (id === 'main-side') return [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]]
  let m = /^columns-(\d)$/.exec(id)
  if (m) return even(Number(m[1]), true)
  m = /^rows-(\d)$/.exec(id)
  if (m) return even(Number(m[1]), false)
  m = /^grid-(\d)x(\d)$/.exec(id)
  if (m) {
    const [r, c] = [Number(m[1]), Number(m[2])]
    const out = []
    for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) out.push([x / c, y / r, 1 / c, 1 / r])
    return out
  }
  return []
}

const ZONE_LAYOUTS = [
  ['priority', 'Priority', 'Wide centre, a narrow zone each side'],
  ['main-side', 'Main + side', 'One big zone, two stacked beside it'],
  ['columns-3', '3 columns', 'Three equal columns'],
  ['columns-2', '2 columns', 'Two equal halves'],
  ['grid-2x2', '2 x 2 grid', 'Four equal quarters'],
  ['rows-2', '2 rows', 'Top and bottom halves'],
]

function ZonePreview({ id, big = false }) {
  return (
    <div className={`zprev ${big ? 'big' : ''}`} aria-hidden>
      {zonesOf(id).map(([x, y, w, h], i) => (
        <span key={i} className="zcell" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}>
          <b>{i + 1}</b>
        </span>
      ))}
    </div>
  )
}

function Zones({ settings, update }) {
  const current = settings.zoneLayout || 'priority'
  const grid = /^grid-(\d)x(\d)$/.exec(current)
  const [rows, cols] = grid ? [Number(grid[1]), Number(grid[2])] : [2, 3]
  const isCustom = !ZONE_LAYOUTS.some(([id]) => id === current)
  const pick = (id) => update({ zoneLayout: id }, { now: true })
  return (
    <>
      <header className="page-head">
        <h1>Zones</h1>
        <p>Split a display into fixed zones, like FancyZones. Every window lives in a zone; hold Shift while dragging a window to drop it into another.</p>
      </header>

      <Section title="Layout" hint="Used when you turn zones on. Ctrl+Alt+Shift+Z cycles through these while zones are on.">
        <div className="zgrid" role="radiogroup" aria-label="Zone layout">
          {ZONE_LAYOUTS.map(([id, name, sub]) => (
            <button key={id} type="button" role="radio" aria-checked={current === id}
              className={`zcard ${current === id ? 'on' : ''}`} onClick={() => pick(id)}>
              <ZonePreview id={id} />
              <span className="zname">{name}</span>
              <span className="zsub">{sub}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Custom grid" hint="Any grid up to 6 x 6. Picking it here makes it the layout above.">
        <Row label="Rows">
          <Slider label="Grid rows" value={rows} min={1} max={6} unit="" onChange={(r) => pick(`grid-${r}x${cols}`)} />
        </Row>
        <Row label="Columns">
          <Slider label="Grid columns" value={cols} min={1} max={6} unit="" onChange={(c) => pick(`grid-${rows}x${c}`)} />
        </Row>
        <Row label={isCustom ? 'In use' : 'Preview'} sub={isCustom ? `Zones use a ${rows} x ${cols} grid.` : 'Move a slider to use this grid.'}>
          <ZonePreview id={`grid-${rows}x${cols}`} />
        </Row>
      </Section>

      <Section title="Snapping">
        <Row label="Hold Shift while dragging to pick a zone" sub="On: drag normally and hold Shift to see the zones and drop into one. Off: the zones show on every drag.">
          <Toggle checked={settings.zoneSnapShift !== false} onChange={(v) => update({ zoneSnapShift: v }, { now: true })} label="Hold Shift to pick a zone" />
        </Row>
      </Section>

      <Section title="Keys in zone mode">
        <Row label="Ctrl+Alt+Z" sub="Zones on or off for the display you're on" />
        <Row label="Ctrl+Alt+Shift+Z" sub="Next zone layout" />
        <Row label="Ctrl+Alt+Left / Right" sub="Focus the window in the zone to the left / right" />
        <Row label="Ctrl+Alt+Shift+Left / Right" sub="Move the window to the previous / next zone" />
        <Row label="Ctrl+Alt+Up / Down" sub="Switch between windows sharing a zone" />
      </Section>
    </>
  )
}

function Rules({ settings, update }) {
  const [apps, setApps] = useState([])
  const [draft, setDraft] = useState({ app: '', action: 'float', value: 50 })
  useEffect(() => { api.listWindows().then(setApps).catch(() => setApps([])) }, [])
  const exes = [...new Set(apps.map((a) => a.exe))].sort((a, b) => a.localeCompare(b))
  const needsValue = draft.action === 'width' || draft.action === 'slot'

  function add(e) {
    e.preventDefault()
    if (!draft.app.trim()) return
    const rule = { app: draft.app.trim(), action: draft.action, value: needsValue ? Number(draft.value) : null }
    update({ rules: [...settings.rules.filter((r) => r.app.toLowerCase() !== rule.app.toLowerCase()), rule] }, { now: true })
    setDraft({ app: '', action: 'float', value: 50 })
  }

  return (
    <>
      <header className="page-head">
        <h1>Rules</h1>
        <p>Choose apps that should always float, or give an app a fixed width or spot on the strip. Rules apply to windows that open after you add them.</p>
      </header>
      <Section title="Your rules">
        {settings.rules.length === 0 && <div className="row empty">No rules yet.</div>}
        {settings.rules.map((r) => (
          <div className="row" key={r.app} data-rule={r.app}>
            <div className="row-text">
              <div className="row-label mono">{r.app}</div>
              <div className="row-sub">{RULE_ACTIONS.find(([a]) => a === r.action)?.[1]}{r.value != null ? `: ${r.value}` : ''}</div>
            </div>
            <div className="row-control">
              <button className="btn" onClick={() => update({ rules: settings.rules.filter((x) => x !== r) }, { now: true })}>Remove</button>
            </div>
          </div>
        ))}
      </Section>
      <Section title="Add a rule">
        <form className="row rule-form" onSubmit={add}>
          <input list="open-apps" placeholder="App, e.g. Spotify.exe" value={draft.app} onChange={(e) => setDraft({ ...draft, app: e.target.value })} aria-label="App" />
          <datalist id="open-apps">{exes.map((x) => <option key={x} value={x} />)}</datalist>
          <select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })} aria-label="Rule">
            {RULE_ACTIONS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
          </select>
          {needsValue && <input type="number" className="small-num" min={draft.action === 'slot' ? 1 : 5} max={draft.action === 'slot' ? 50 : 300} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} aria-label="Value" />}
          <button className="btn" type="submit">Add rule</button>
        </form>
      </Section>
      <Section title="Already automatic" hint="These never go into the strip. They float on top, where they opened.">
        <ul className="plain">
          <li><b>Dialogs</b>: file pickers, properties, message boxes.</li>
          <li><b>Popups</b> without a title bar or resizable frame, like splash screens and previews.</li>
          <li><b>Fixed-size windows</b> you can't resize.</li>
          <li><b>Always-on-top</b> windows.</li>
          <li><b>Apps running as administrator</b>: Windows doesn't let Strider move them.</li>
        </ul>
      </Section>
    </>
  )
}

function Displays({ settings, report, update }) {
  const off = new Set(settings.disabledDisplays)
  return (
    <>
      <header className="page-head">
        <h1>Displays</h1>
        <p>Every display keeps its own strip, focus and scroll position, and so does every virtual desktop. Windows stop at a display's edge instead of spilling onto the next one.</p>
      </header>
      <Section title="Displays" hint="Turn Strider off for one display, such as a presentation screen.">
        {report.displays.map((d) => (
          <Row key={d.name} label={`${d.name.replace('\\\\.\\', '')}${d.primary ? ' (main)' : ''}`} sub={`${d.size} · ${d.windows} window${d.windows === 1 ? '' : 's'} in its strip`}>
            <Toggle
              checked={!off.has(d.name)}
              label={`Strider on ${d.name}`}
              onChange={(on) => update({ disabledDisplays: on ? settings.disabledDisplays.filter((x) => x !== d.name) : [...settings.disabledDisplays, d.name] }, { now: true })}
            />
          </Row>
        ))}
      </Section>
      <p className="hint">Send the focused window to the next display with Ctrl+Alt+N, or drag it there.</p>
    </>
  )
}

function About({ boot, report, setStatus }) {
  return (
    <>
      <header className="page-head">
        <h1>About</h1>
        <p>A scrolling window manager: windows sit side by side on an endless strip.</p>
      </header>
      <div className="about-card">
        <StripMark />
        <div>
          <div className="about-name">Strider <span className="about-version">{boot.version}</span></div>
        </div>
      </div>
      <Section title="Status">
        <Row label="Version"><span className="mono">{boot.version}</span></Row>
        <Row label="Main display"><span className="mono">{report.monitor}</span></Row>
        <Row label="Windows in strips"><span className="mono">{report.windows}</span></Row>
        <Row label="Settings file" sub="Written by this window; you never need to edit it."><span className="mono small">{boot.settingsPath}</span></Row>
      </Section>
      <Section title="Automation" hint="Every hotkey action can be run from a script, a launcher or a link.">
        <Row label="Command line"><span className="mono small">strider-app.exe --cmd stack-right</span></Row>
        <Row label="Link"><span className="mono small">strider://stack-right</span></Row>
        <Row label="Action names" sub="As listed on the Hotkeys page, e.g. focus-left, width-up, bento, pop-out-all, next-display." />
      </Section>
      <Section title="Help">
        <Row label="Contact support" sub={<>Questions, licence help or a bug: <span className="mono small">strider.support@gmail.com</span></>}>
          <button className="btn" onClick={() => api.openSupport('feedback').catch((err) => setStatus(String(err)))}><Mail size={15} aria-hidden /> Email</button>
        </Row>
        <Row label="Report a bug" sub="Opens an email with Strider's version filled in.">
          <button className="btn" onClick={() => api.openSupport('bug').catch((err) => setStatus(String(err)))}>Report</button>
        </Row>
      </Section>
      <Section title="Safety">
        <Row label="Bring back off-screen windows" sub="If a window ever goes missing off the edge of the screen, this pulls it back.">
          <button className="btn" onClick={async () => {
            const n = await api.rescue()
            setStatus(n === 0 ? 'No windows were off-screen' : `Brought back ${n} window${n === 1 ? '' : 's'}`)
          }}>Bring back</button>
        </Row>
      </Section>
    </>
  )
}

function License({ license, setLicense, setStatus }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const s = license.status

  async function run(kind, fn) {
    setBusy(kind)
    setErr('')
    try {
      const next = await fn()
      setLicense(next)
      return next
    } catch (e) {
      setErr(String(e))
    } finally {
      setBusy('')
    }
  }

  const headline = {
    trial: `Free trial: ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left`,
    expired: 'Your free trial has ended',
    licensed: 'Licensed. Thank you!',
    checkOverdue: 'Your licence needs a check',
  }[s.state]
  const detail = {
    trial: `Every feature is unlocked for ${license.trialDays} days. After that, a one-time licence keeps Strider tiling.`,
    expired: 'Tiling is paused and your windows are back where they were. Buy a licence or enter your key to carry on.',
    licensed: `Key ${s.keyHint} is active on this PC.${s.offlineDaysLeft < 14 ? ` Works offline for ${s.offlineDaysLeft} more day${s.offlineDaysLeft === 1 ? '' : 's'}.` : ''}`,
    checkOverdue: `Key ${s.keyHint} hasn't been checked online for 14 days. Connect to the internet and press Check now.`,
  }[s.state]
  const used = s.state === 'trial' ? Math.min(1, Math.max(0, 1 - s.daysLeft / license.trialDays)) : 1

  return (
    <>
      <header className="page-head">
        <h1>Licence</h1>
        <p>Try everything free for {license.trialDays} days, then buy once. No subscription.</p>
      </header>

      <div className={`license-card ${s.state}`} data-testid="license-state" data-state={s.state}>
        <div className="license-headline">{headline}</div>
        <div className="license-detail">{detail}</div>
        {s.state === 'trial' && (
          <div className="trial-bar" aria-hidden><motion.div className="trial-fill" initial={{ width: 0 }} animate={{ width: `${used * 100}%` }} /></div>
        )}
        {s.state === 'checkOverdue' && (
          <button className="btn primary" disabled={busy !== ''} onClick={() => run('check', api.licenseRefresh).then((n) => n && setStatus(n.allowed ? 'Licence checked' : 'Still couldn\'t check'))}>
            {busy === 'check' ? 'Checking…' : 'Check now'}
          </button>
        )}
      </div>

      {s.state !== 'licensed' && (
        <Section title="Buy Strider" hint="One licence, yours to keep, with free updates for 2.x.">
          <Row label={<><span className="price-now">{license.launchPrice}</span> <span className="price-was">{license.price}</span></>} sub={license.launchNote}>
            <button className="btn primary" onClick={() => api.openCheckout().catch((e) => setErr(String(e)))}>Buy Strider</button>
          </Row>
        </Section>
      )}

      {s.state !== 'licensed' && (
        <Section title="Enter licence key" hint="Your key is in the receipt email from the checkout.">
          <form className="row key-form" onSubmit={(e) => {
            e.preventDefault()
            if (key.trim()) run('activate', () => api.licenseActivate(key.trim())).then((n) => n && (setKey(''), setStatus('Licence activated')))
          }}>
            <input className="key-input" value={key} onChange={(e) => setKey(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" aria-label="Licence key" spellCheck={false} autoComplete="off" />
            <button className="btn primary" type="submit" disabled={busy !== '' || !key.trim()}>{busy === 'activate' ? 'Activating…' : 'Activate'}</button>
          </form>
        </Section>
      )}

      {err && <p className="form-error" role="alert">{err}</p>}

      {(s.state === 'licensed' || s.state === 'checkOverdue') && (
        <Section title="This PC">
          <Row label="Move licence to another PC" sub="Frees this PC's activation. Strider goes back to the trial clock here.">
            <button className="btn" disabled={busy !== ''} onClick={() => run('deactivate', api.licenseDeactivate).then((n) => n && setStatus('Licence removed from this PC'))}>
              {busy === 'deactivate' ? 'Removing…' : 'Deactivate'}
            </button>
          </Row>
        </Section>
      )}

      <Section title="Help">
        <Row label="Licence trouble?" sub={<>Email <span className="mono small">{license.supportEmail}</span>, usually answered within a day.</>}>
          <button className="btn" onClick={() => api.openSupport('licence').catch((e) => setErr(String(e)))}><Mail size={15} aria-hidden /> Email</button>
        </Row>
      </Section>
      {license.provider === 'mock' && <p className="hint">Test build: the store isn't connected yet. Keys starting STRIDER-TEST-VALID activate.</p>}
    </>
  )
}