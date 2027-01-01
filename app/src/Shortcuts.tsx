import { useEffect, useState } from 'react'
import { Keyboard, Plus, Search } from 'lucide-react'
import { comboFrom, matches, MODS } from './lib.ts'
import { useStore } from './store.tsx'
import type { Hotkey, Report } from './types.ts'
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
  const { report, settings, update, boot, say } = useStore()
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
    <PageHead title="Shortcuts">Find a command or change a key combination.</PageHead>
    <label className="filter-layouts command-filter"><Search size={15} aria-hidden/>
      <input type="search" aria-label="Filter shortcuts" placeholder="Find a command or key…" value={filter} onChange={e => setFilter(e.target.value)}/></label>

    {!filter && <>
      <Section title="CapsLock shortcuts" hint="Hold CapsLock to see this list. Shift+CapsLock still toggles capitals.">
        <Switch label="Use CapsLock as the Strider key" sub="Off: CapsLock works as it always did, and only the shortcuts below work." checked={settings.capsLayer} onChange={capsLayer => update({ capsLayer }, true)}/>
        {settings.capsLayer && <ul className="caps-grid">{caps.map(([key, what]) => <li key={what} className="caps-item">
          <span className="caps-combo"><kbd>CapsLock</kbd><kbd>{key}</kbd></span><span className="caps-what" title={what}>{what}</span></li>)}</ul>}
      </Section>
      <Section title="Presets" hint="Choose a familiar set of keyboard bindings. Your CapsLock keys stay the same.">
        <div className="preset-grid">{PRESETS.map(p => <button key={p.name} className="preset-card" onClick={() => update({ hotkeys: p.keys ? { ...boot.defaults, ...p.keys } : {} }, true)}>
          <span className="preset-name">{p.name}</span><span className="preset-sub">{p.detail}</span></button>)}</div>
      </Section>
    </>}

    <section className="section" aria-labelledby="all-title">
      <h2 id="all-title">Keyboard shortcuts</h2>
      {problems > 0 && !filter && <p className="hint">{problems} {problems === 1 ? 'shortcut is' : 'shortcuts are'} used by Windows or another app. Strider shows what it uses instead.</p>}
      <div className="card">
        {!shown.length && <div role="status" className="row empty">No matching shortcuts.</div>}
        {shown.map(h => {
          const extra = second.get(h.action)
          const name = sentence(h.label)
          const value = new Set(h.requested.split('+').slice(0, -1))
          const key = h.requested.split('+').at(-1) ?? ''
          const set = (mods: Set<string>, k: string) => {
            const combo = [...MODS.filter(m => mods.has(m)), k].join('+')
            const clash = clashWith(report, combo, h)
            if (clash) say(`${combo} already does this: ${clash.label}. To change several keys at once, press the keyboard button.`, true)
            else update({ hotkeys: { ...settings.hotkeys, [h.action]: combo } }, true)
          }
          return <div className="row hk" key={h.action} data-action={h.action}>
            <div className="row-text"><div className="row-label">{name}</div><Badge h={h}/>
              {extra && <div className="second-key"><span>or</span><Keys combo={extra.combo || extra.requested}/>
                <button className="quiet" aria-label={`Change the second shortcut for ${h.label}`} onClick={() => setEditing({ hotkey: extra, second: true })}>Change</button>
                <button className="quiet" aria-label={`Remove the second shortcut for ${h.label}`} onClick={() => remove(h.action)}>Remove</button>
                {!extra.ok && <span className="badge bad">{extra.note ?? 'Taken by Windows or another app'}</span>}</div>}</div>
            <div className="row-control hk-edit" role="group" aria-label={`Shortcut for ${h.label}`}>
              {MODS.map(m => <button key={m} className={'chip' + (value.has(m) ? ' on' : '')} aria-pressed={value.has(m)} onClick={() => {
                const mods = new Set(value)
                if (!mods.delete(m)) mods.add(m)
                if (['Ctrl', 'Win', 'Alt'].some(x => mods.has(x))) set(mods, key)
                else say('Shortcuts need Ctrl, Win or Alt.', true)
              }}>{m}</button>)}
              <span className="plus">+</span>
              <select value={key} aria-label={`Key for ${h.label}`} onChange={e => set(value, e.target.value)}>
                {!boot.keys.includes(key) && <option value={key}>{key || 'Key'}</option>}
                {boot.keys.map(k => <option key={k}>{k}</option>)}</select>
              <button className="btn icon" aria-label={`Record a shortcut for ${h.label}`} title="Press the keys instead" onClick={() => setEditing({ hotkey: h, second: false })}><Keyboard aria-hidden/></button>
              {!extra && <button className="btn icon" aria-label={`Add a second shortcut for ${h.label}`} title="Add a second shortcut" onClick={() => setEditing({ hotkey: { ...h, requested: '' }, second: true })}><Plus aria-hidden/></button>}
            </div>
          </div>
        })}
      </div>
      <div className="actions"><button className="btn" onClick={() => update({ hotkeys: {}, extraHotkeys: {} }, true)}>Reset to defaults</button></div>
    </section>
    {editing && <Recorder {...editing} onClose={() => setEditing(null)}/>}
  </>
}

/** What already uses this combo, apart from the shortcut being edited. */
function clashWith(report: Report, combo: string, edited: Hotkey) {
  return [...report.hotkeys, ...report.extraHotkeys].find(h => h.combo === combo && !(h.action === edited.action && h.requested === edited.requested))
}

function Badge({ h }: { h: Hotkey }) {
  if (!h.ok) return <div className="badge bad">{h.note ? sentence(h.note) : 'Taken by Windows or another app'}</div>
  return <div className={'badge ' + (h.note ? 'warn' : 'good')}>Active{h.note && ` · ${h.note}`}</div>
}

/** Press the keys, or pick them: shortcuts Strider already owns never reach this window. */
function Recorder({ hotkey, second, onClose }: { hotkey: Hotkey; second: boolean; onClose: () => void }) {
  const { boot, settings, update, report } = useStore()
  const parts = hotkey.requested.split('+')
  const [mods, setMods] = useState(() => new Set(parts.slice(0, -1)))
  const [key, setKey] = useState(parts.at(-1) ?? '')
  const combo = [...MODS.filter(m => mods.has(m)), key].join('+')
  const usable = Boolean(key) && ['Ctrl', 'Win', 'Alt'].some(m => mods.has(m))
  const clash = clashWith(report, combo, hotkey)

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
      {MODS.map(m => <label key={m} className={'chip' + (mods.has(m) ? ' on' : '')}><input type="checkbox" className="sr-only" checked={mods.has(m)} onChange={() => {
        const next = new Set(mods)
        if (!next.delete(m)) next.add(m)
        setMods(next)
      }}/>{m}</label>)}
      <select aria-label="Key" value={key} onChange={e => setKey(e.target.value)}>
        <option value="" disabled>Key</option>
        {boot.keys.map(k => <option key={k}>{k}</option>)}</select>
    </div>
    <p role="status" className={clash ? 'bad-text' : undefined}>{clash ? `${combo} already does this: ${clash.label}.` : usable ? combo : 'Include Ctrl, Win or Alt.'}</p>
    <div className="btn-row">
      {!second && settings.hotkeys[hotkey.action] && <button className="quiet" onClick={() => {
        const next = { ...settings.hotkeys }
        delete next[hotkey.action]
        update({ hotkeys: next }, true)
        onClose()
      }}>Use the default</button>}
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn primary" disabled={!usable || Boolean(clash)} onClick={() => {
        update(second ? { extraHotkeys: { ...settings.extraHotkeys, [hotkey.action]: combo } } : { hotkeys: { ...settings.hotkeys, [hotkey.action]: combo } }, true)
        onClose()
      }}>Save shortcut</button>
    </div>
  </Dialog>
}
