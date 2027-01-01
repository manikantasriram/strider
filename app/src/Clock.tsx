import { useEffect, useRef, useState } from 'react'
import { Square, Timer } from 'lucide-react'
import { clockText, readLocal, saveLocal } from './lib.ts'

const LONGEST = 25

/** A short countdown for one piece of work. Runs while this window is open. */
export default function Clock() {
  const [until, setUntil] = useState(() => {
    const at = Number(readLocal('timer'))
    return at > Date.now() && at <= Date.now() + LONGEST * 60_000 ? at : 0
  })
  const [now, setNow] = useState(Date.now)
  const [done, setDone] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!until) return
    const tick = () => {
      setNow(Date.now())
      if (Date.now() >= until) { setUntil(0); saveLocal('timer', '0'); setDone(true) }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [until])
  function set(minutes: number) {
    const at = minutes ? Date.now() + minutes * 60_000 : 0
    setDone(false)
    setNow(Date.now())
    setUntil(at)
    saveLocal('timer', String(at))
    requestAnimationFrame(() => button.current?.focus())
  }
  return <div className="session-clock">
    <span><Timer size={15} aria-hidden/><b>{until ? clockText((until - now) / 1000) : done ? 'Time’s up' : 'Timer'}</b></span>
    {until ? <button ref={button} className="quiet" aria-label="Stop timer" onClick={() => set(0)}><Square size={13} aria-hidden/></button>
      : [25, 5].map((n, i) => <button key={n} ref={i ? undefined : button} className="quiet" aria-label={`${n}m timer`} onClick={() => set(n)}>{n}m</button>)}
    <span className="sr-only" role="status">{done ? 'Timer finished' : ''}</span>
  </div>
}
