import { useEffect, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { comboFrom, matches, MODS } from './lib.ts'
import { useStore } from './store.tsx'
import type { Hotkey } from './types.ts'
import { Dialog, Keys, PageHead, Section, Switch } from './ui.tsx'

const VIM = {
  'focus-left': 'Ctrl+Alt+H', 'focus-down': 'Ctrl+Alt+J', 'focus-up': 'Ctrl+Alt+K', 'focus-right': 'Ctrl+Alt+L',
  'move-left': 'Ctrl+Alt+Shift+H', 'move-down': 'Ctrl+Alt+Shift+J', 'move-up': 'Ctrl+Alt+Shift+K', 'move-right': 'Ctrl+Alt+Shift+L',
  // K and S move out of the way of the keys above.
  'command-bar': 'Ctrl+Alt+Shift+Space', 'jump-search': 'Ctrl+Alt+/',
}
const PRESETS: { name: string; detail: string; keys: Record<string, string> | null }[] = [
  { name: 'Strider', detail: 'Arrow keys to move around', keys: null },
  { name: 'Vim', detail: 'H J K L to focus, Shift to move', keys: VIM },
  { name: 'niri', detail: 'Vim keys, with [ and ] to stack', keys: { ...VIM, 'stack-left': 'Ctrl+Alt+[', 'stack-right': 'Ctrl+Alt+]', 'width-up': 'Ctrl+Alt+R', 'toggle-full': 'Ctrl+Alt+F' } },
  { name: 'PaperWM', detail: 'Comma and period to focus', keys: { 'focus-left': 'Ctrl+Alt+,', 'focus-right': 'Ctrl+Alt+.', 'move-left': 'Ctrl+Alt+Shift+,', 'move-right': 'Ctrl+Alt+Shift+.', 'width-up': 'Ctrl+Alt+R', center: 'Ctrl+Alt+C' } },
]

/** Nine alike rows read better as one. */
const SERIES: [first: string, rest: RegExp, label: string][] = [
  ['jump-1', /^jump-[2-9]$/, 'jump to window 1 to 9'],
  ['workspace-1', /^workspace-[2-9]$/, 'show workspace 1 to 9'],
  ['send-to-workspace-1', /^send-to-workspace-[2-9]$/, 'send window to workspace 1 to 9'],
]
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default function Shortcuts() {
  const { report, settings, update, boot } = useStore()
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<{ hotkey: Hotkey; second: boolean } | null>(null)
  const second = new Map(report.extraHotkeys.map(h => [h.action, h]))
  const labels = new Map(report.hotkeys.map(h => [h.label, h.action]))
  const shown = report.hotkeys.filter(h => matches([h.label, h.action, h.combo, h.requested, second.get(h.action)?.combo].join(' '), filter))
  const problems = [...report.hotkeys, ...report.extraHotkeys].filter(h => !h.ok).length
  const caps = boot.capsKeys.flatMap(([key, what]) => {
    const action = labels.get(what) ?? ''
    if (SERIES.some(([, rest]) => rest.test(action))) return []
    return [[key + (SERIES.some(([first]) => first === action) ? ` to ${key.replace('1', '9')}` : ''), SERIES.find(([first]) => first === action)?.[2] ?? what] as const]
  })

  function remove(action: string) {
    const next = { ...settings.extraHotkeys }
    delete next[action]
    update({ extraHotkeys: next }, true)
  }

  return <>
    <PageHead title="Shortcuts">Every command works from any app. Click a shortcut to change it.</PageHead>
    <label className="filter big"><Search size={18} aria-hidden/>
      <input type="search" aria-label="Filter shortcuts" placeholder="Find a command or a key" value={filter} onChange={e => setFilter(e.target.value)}/></label>

    {!filter && <>
      <Section title="CapsLock" hint="Hold CapsLock and press a key. Shift+CapsLock still turns capitals on and off.">
        <Switch label="Use CapsLock as the Strider key" checked={settings.capsLayer} onChange={capsLayer => update({ capsLayer }, true)}/>
        {settings.capsLayer && <ul className="caps-list">{caps.map(([key, what]) => <li key={what}><Keys combo={key}/><span>{sentence(what)}</span></li>)}</ul>}
      </Section>
      <section className="section" aria-labelledby="presets-title">
        <h2 id="presets-title">Key sets</h2><p className="hint">Replaces the shortcuts below. Your CapsLock keys stay the same.</p>
        <div className="cards">{PRESETS.map(p => <button key={p.name} className="card" onClick={() => update({ hotkeys: p.keys ? { ...boot.defaults, ...p.keys } : {} }, true)}>
          <b>{p.name}</b><small>{p.detail}</small></button>)}</div>
      </section>
    </>}

    <section className="section" aria-labelledby="all-title">
      <div className="section-head"><h2 id="all-title">All shortcuts</h2>
        <button className="quiet" onClick={() => update({ hotkeys: {}, extraHotkeys: {} }, true)}>Reset all</button></div>
      {problems > 0 && !filter && <p className="hint">{problems} {problems === 1 ? 'shortcut is' : 'shortcuts are'} used by Windows or another app. Strider shows what it uses instead.</p>}
      <div className="rows">
        {!shown.length && <p className="empty-line" role="status">No shortcut matches.</p>}
        {shown.map(h => {
          const extra = second.get(h.action)
          return <div className="row" key={h.action} data-action={h.action}>
            <div className="row-text"><div className="row-label">{sentence(h.label)}</div>
              {(h.note || !h.ok) && <div className={'row-sub' + (h.ok ? '' : ' bad-text')}>{h.requested}: {h.note ?? 'taken by Windows or another app'}</div>}
              {extra && !extra.ok && <div className="row-sub bad-text">{extra.requested}: {extra.note ?? 'taken by Windows or another app'}</div>}</div>
            <div className="row-control">
              <button className="key-button" aria-label={`${sentence(h.label)}: ${h.combo || 'no shortcut'}. Change`} onClick={() => setEditing({ hotkey: h, second: false })}>{h.combo ? <Keys combo={h.combo}/> : 'Set'}</button>
              {extra ? <><button className="key-button" aria-label={`Second shortcut: ${extra.combo || extra.requested}. Change`} onClick={() => setEditing({ hotkey: extra, second: true })}><Keys combo={extra.combo || extra.requested}/></button>
                <button className="quiet" aria-label={`Remove the second shortcut for ${h.label}`} onClick={() => remove(h.action)}>Remove</button></>
                : <button className="icon-button" aria-label={`Add a second shortcut for ${h.label}`} title="Add a second shortcut" onClick={() => setEditing({ hotkey: { ...h, requested: '' }, second: true })}><Plus size={16} aria-hidden/></button>}
            </div>
          </div>
        })}
      </div>
    </section>
    {editing && <Recorder {...editing} onClose={() => setEditing(null)}/>}
  </>
}

/** Press the keys, or pick them: shortcuts Strider already owns never reach this window. */
function Recorder({ hotkey, second, onClose }: { hotkey: Hotkey; second: boolean; onClose: () => void }) {
  const { boot, settings, update, report } = useStore()
  const parts = hotkey.requested.split('+')
  const [mods, setMods] = useState(() => new Set(parts.slice(0, -1)))
  const [key, setKey] = useState(parts.at(-1) ?? '')
  const combo = [...MODS.filter(m => mods.has(m)), key].join('+')
  const usable = Boolean(key) && ['Ctrl', 'Win', 'Alt'].some(m => mods.has(m))
  const clash = [...report.hotkeys, ...report.extraHotkeys].find(h => h.combo === combo && !(h.action === hotkey.action && h.requested === hotkey.requested))

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const made = comboFrom(e, boot.keys)
      if (!made) return
      e.preventDefault()
      const p = made.split('+')
      setMods(new Set(p.slice(0, -1)))
      setKey(p.at(-1)!)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [boot.keys])

  return <Dialog title={sentence(hotkey.label)} onClose={onClose}>
    <p>Press the new {second ? 'second ' : ''}shortcut, or choose its keys.</p>
    <div className="recorder">
      {MODS.map(m => <label key={m}><input type="checkbox" checked={mods.has(m)} onChange={() => {
        const next = new Set(mods)
        if (!next.delete(m)) next.add(m)
        setMods(next)
      }}/><span>{m}</span></label>)}
      <select aria-label="Key" value={key} onChange={e => setKey(e.target.value)}>
        <option value="" disabled>Key</option>
        {boot.keys.map(k => <option key={k}>{k}</option>)}</select>
    </div>
    <p role="status" className={clash ? 'bad-text' : undefined}>{clash ? `${combo} already does this: ${clash.label}.` : usable ? combo : 'Include Ctrl, Win or Alt.'}</p>
    <div className="buttons end">
      {!second && settings.hotkeys[hotkey.action] && <button className="quiet" onClick={() => {
        const next = { ...settings.hotkeys }
        delete next[hotkey.action]
        update({ hotkeys: next }, true)
        onClose()
      }}>Use the default</button>}
      <button onClick={onClose}>Cancel</button>
      <button className="primary" disabled={!usable || Boolean(clash)} onClick={() => {
        update(second ? { extraHotkeys: { ...settings.extraHotkeys, [hotkey.action]: combo } } : { hotkeys: { ...settings.hotkeys, [hotkey.action]: combo } }, true)
        onClose()
      }}>Save shortcut</button>
    </div>
  </Dialog>
}
