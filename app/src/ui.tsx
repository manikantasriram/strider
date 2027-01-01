// The shared building blocks. Native elements wherever one exists, so
// keyboard and screen reader support comes with them.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { api } from './api.ts'
import { appName } from './lib.ts'

export function Mark() {
  return <svg className="mark" viewBox="0 0 32 32" aria-hidden>
    <rect x="1" y="7" width="7" height="18" rx="2" className="mark-dim"/>
    <rect x="10" y="4" width="12" height="24" rx="2.5" className="mark-on"/>
    <rect x="24" y="7" width="7" height="18" rx="2" className="mark-dim"/>
  </svg>
}

// ---- the highlight that slides to the chosen item -------------------------
const places = new Map<string, { box: DOMRect; at: number }>()

/** The highlight behind a chosen item. When another item takes over, it glides there. */
export function Slide({ id, className }: { id: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const box = el.getBoundingClientRect()
    const from = places.get(id)
    if (from && performance.now() - from.at < 100 && box.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const { x, y, width, height } = from.box
      el.animate([
        { transformOrigin: '0 0', transform: `translate(${x - box.x}px, ${y - box.y}px) scale(${width / box.width}, ${height / box.height})` },
        { transformOrigin: '0 0', transform: 'none' },
      ], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' })
    }
    return () => { places.set(id, { box: el.getBoundingClientRect(), at: performance.now() }) }
  }, [id])
  return <span ref={ref} className={className} aria-hidden/>
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="page-head"><h1 tabIndex={-1}>{title}</h1>{children && <p>{children}</p>}</header>
}

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  const id = useId()
  return <section className="section" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    {hint && <p className="hint">{hint}</p>}
    <div className="card">{children}</div>
  </section>
}

export function Row({ label, sub, children }: { label: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return <div className="row">
    <div className="row-text"><div className="row-label">{label}</div>{sub && <div className="row-sub">{sub}</div>}</div>
    {children && <div className="row-control">{children}</div>}
  </div>
}

/** A labelled on/off row: the whole text is the switch's name. */
export function Switch({ label, sub, checked, onChange, disabled }: {
  label: ReactNode; sub?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean
}) {
  const id = useId()
  return <label className="row">
    <span className="row-text"><span className="row-label" id={id}>{label}</span>
      {sub && <span className="row-sub" id={id + 's'}>{sub}</span>}</span>
    <span className="row-control"><span className="toggle">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled}
        aria-labelledby={id} aria-describedby={sub ? id + 's' : undefined} onChange={e => onChange(e.target.checked)}/>
      <span className="track"><span className="thumb"/></span>
    </span></span>
  </label>
}

export function Slider({ label, sub, value, min, max, step = 1, unit = ' px', zero, onChange }: {
  label: string; sub?: string; value: number; min: number; max: number; step?: number; unit?: string; zero?: string
  onChange: (value: number) => void
}) {
  const text = value === 0 && zero ? zero : value + unit
  const id = useId()
  return <div className="row">
    <label className="row-text" htmlFor={id}><span className="row-label">{label}</span>{sub && <span className="row-sub">{sub}</span>}</label>
    <div className="row-control"><div className="slider">
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={e => onChange(Number(e.target.value))}/>
      <output className="slider-value" htmlFor={id}>{text}</output>
    </div></div>
  </div>
}

/** A segmented control made of radio buttons. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T | null; options: readonly (readonly [T, string])[]; onChange: (value: T) => void
}) {
  const name = useId()
  return <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map(([v, text]) => <label key={v} className={value === v ? 'on' : undefined}>
      <input type="radio" name={name} className="sr-only" checked={value === v} onChange={() => onChange(v)}/>
      {value === v && <Slide id={name} className="seg-thumb"/>}{text}
    </label>)}
  </div>
}

export function Color({ label, sub, value, onChange }: { label: string; sub?: string; value: string; onChange: (value: string) => void }) {
  return <label className="row">
    <span className="row-text"><span className="row-label">{label}</span>{sub && <span className="row-sub">{sub}</span>}</span>
    <span className="row-control"><input type="color" className="color" value={value} onChange={e => onChange(e.target.value)}/></span>
  </label>
}

/** A shortcut, one key cap per part. */
export function Keys({ combo }: { combo: string }) {
  // "+" itself is never a key name here, so splitting is safe.
  return <span className="keys"><span className="sr-only">{combo}</span>{combo.split('+').map((k, i) => <kbd key={i} aria-hidden>{k}</kbd>)}</span>
}

/** Modal on the top layer: focus stays inside and Escape closes it. */
export function Dialog({ title, onClose, children, busy, className = 'confirm-layout' }: {
  title: string; onClose: () => void; children: ReactNode; busy?: boolean; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={className} aria-labelledby={id} onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <h2 id={id}>{title}</h2>
    {children}
  </dialog>
}

// ---- app icons ------------------------------------------------------------
// Asked for once per app; `null` means the app has none.
const icons = new Map<string, string | null>()
const waiting = new Set<() => void>()

export function useIcons(windows: { id: string; exe: string }[]) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const f = () => redraw(n => n + 1)
    waiting.add(f)
    return () => { waiting.delete(f) }
  }, [])
  const missing = windows.filter(w => w.id && w.exe && !icons.has(w.exe.toLowerCase()))
  const key = [...new Set(missing.map(w => w.exe.toLowerCase()))].sort().join('|')
  useEffect(() => {
    if (!key) return
    for (const exe of key.split('|')) icons.set(exe, null)
    api.getIcons(missing.map(w => w.id))
      .then(list => { for (const i of list) icons.set(i.exe.toLowerCase(), i.data) })
      .catch(() => {})
      .finally(() => waiting.forEach(f => f()))
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
}

// A steady colour per app, for its little tile.
const TINTS = ['#0a6fd6', '#d12b55', '#1f7f97', '#0f8a6c', '#22863a', '#5e5ce6', '#9a3fd0', '#cf3a30', '#2c7cb0', '#7b6650']
export function appTint(exe: string) {
  let hash = 0
  for (const c of exe || '?') hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[hash % TINTS.length]!
}

/** The app's own icon, or a coloured letter tile. */
export function AppIcon({ exe, className = 'tile-app' }: { exe: string; className?: string }) {
  const src = icons.get(exe.toLowerCase())
  return src ? <img className={className + ' app-img'} src={src} alt="" draggable={false}/>
    : <span className={className} aria-hidden style={{ background: appTint(exe) }}>{appName(exe)[0]?.toUpperCase()}</span>
}
