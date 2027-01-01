// The shared building blocks. Native elements wherever one exists, so
// keyboard and screen reader support comes with them.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { api } from './api.ts'
import { appName } from './lib.ts'

export function Mark() {
  return <svg className="mark" viewBox="0 0 32 32" aria-hidden>
    <rect x="1" y="8" width="7" height="16" rx="2" className="mark-side"/>
    <rect x="10" y="4" width="12" height="24" rx="2.5" className="mark-main"/>
    <rect x="24" y="8" width="7" height="16" rx="2" className="mark-side"/>
  </svg>
}

export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <header className="page-head">
    <div><h1 tabIndex={-1}>{title}</h1>{children && <p>{children}</p>}</div>
    {actions && <div className="buttons">{actions}</div>}
  </header>
}

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  const id = useId()
  return <section className="section" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    {hint && <p className="hint">{hint}</p>}
    <div className="rows">{children}</div>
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
  label: string; sub?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean
}) {
  const id = useId()
  return <label className="row switch-row">
    <span className="row-text"><span className="row-label" id={id}>{label}</span>
      {sub && <span className="row-sub" id={id + 's'}>{sub}</span>}</span>
    <input type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled}
      aria-labelledby={id} aria-describedby={sub ? id + 's' : undefined} onChange={e => onChange(e.target.checked)}/>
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
    <div className="row-control slider">
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` }} onChange={e => onChange(Number(e.target.value))}/>
      <output htmlFor={id}>{text}</output>
    </div>
  </div>
}

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T | null; options: readonly (readonly [T, string])[]; onChange: (value: T) => void
}) {
  const name = useId()
  return <div className="choice" role="radiogroup" aria-label={label}>
    {options.map(([v, text]) => <label key={v}>
      <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)}/><span>{text}</span>
    </label>)}
  </div>
}

export function Color({ label, sub, value, onChange }: { label: string; sub?: string; value: string; onChange: (value: string) => void }) {
  return <label className="row">
    <span className="row-text"><span className="row-label">{label}</span>{sub && <span className="row-sub">{sub}</span>}</span>
    <input type="color" value={value} onChange={e => onChange(e.target.value)}/>
  </label>
}

/** A shortcut, one key cap per part. */
export function Keys({ combo }: { combo: string }) {
  // "+" itself is never a key name here, so splitting is safe.
  return <span className="keys"><span className="sr-only">{combo}</span>{combo.split('+').map((k, i) => <kbd key={i} aria-hidden>{k}</kbd>)}</span>
}

/** Modal on the top layer: focus stays inside and Escape closes it. */
export function Dialog({ title, onClose, children, busy, className = '' }: {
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

const TINTS = ['#2f6fe4', '#c2410c', '#0f766e', '#7a55c7', '#a16207', '#be185d', '#15803d', '#475569']

/** The app's own icon, or its first letter. */
export function AppIcon({ exe }: { exe: string }) {
  const src = icons.get(exe.toLowerCase())
  if (src) return <img className="app-icon" src={src} alt="" draggable={false}/>
  let hash = 0
  for (const c of exe) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return <span className="app-icon letter" aria-hidden style={{ background: TINTS[hash % TINTS.length] }}>{appName(exe)[0]?.toUpperCase()}</span>
}
