import { useEffect, useMemo, useState } from 'react'
import { api, isTauri } from './api'

export default function Diagnostics() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('all')
  const [message, setMessage] = useState('')
  async function refresh() {
    setBusy(true); setError('')
    try { setData(await api.windowDiagnostics()) }
    catch (e) { setError(String(e)) }
    finally { setBusy(false) }
  }
  useEffect(() => { refresh() }, [])
  const windows = data?.windows ?? []
  const counts = useMemo(() => ({
    tile: windows.filter(w => w.verdict === 'tile').length,
    float: windows.filter(w => w.verdict === 'float').length,
    ignore: windows.filter(w => w.verdict === 'ignore').length,
  }), [windows])
  const visible = filter === 'all' ? windows : windows.filter(w => w.verdict === filter)
  async function copyReport() {
    if (!data) return
    // No titles, HWNDs, PIDs, executable paths or raw identifiers.
    const reasons = Object.entries(windows.reduce((acc, w) => {
      const key = `${w.verdict}: ${w.reason || 'eligible'}`
      acc[key] = (acc[key] ?? 0) + 1
      return acc
    }, {})).map(([reason, count]) => ({ reason, count }))
    const safe = {
      type: 'Strider Window Diagnostics',
      note: 'Classification is eligibility only; placement success is not measured.',
      counts, monitors: data.monitors.map(({ x, y, width, height, dpi, scalePercent, primary }) =>
        ({ x, y, width, height, dpi, scalePercent, primary })), reasons,
    }
    try { await navigator.clipboard.writeText(JSON.stringify(safe, null, 2)); setMessage('Sanitized report copied') }
    catch (e) { setMessage(`Copy failed: ${e}`) }
  }
  return <div style={{ display:'grid', gap:20 }}>
    <div><h1>Window Diagnostics</h1><p>Inspect window eligibility and display mapping. Read-only: no windows are moved.</p></div>
    <div style={{ display:'flex', flexWrap:'wrap', gap:10 }}>
      <button className="btn" onClick={refresh} disabled={busy}>{busy ? 'Scanning…' : 'Refresh scan'}</button>
      <button className="btn" onClick={copyReport} disabled={!data}>Copy sanitized report</button>
      {message && <span role="status">{message}</span>}
    </div>
    {!isTauri && <p>Browser preview: diagnostics require the Windows desktop application.</p>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      <section><h2>Window classification</h2>
        <p>{windows.length} scanned · {counts.tile} eligible · {counts.float} floating · {counts.ignore} ignored</p>
        <p>Eligible does not guarantee successful tiling. This scan does not capture SetWindowPos failures.</p>
      </section>
      <section><h2>Displays</h2>
        {data.monitors.map((m, i) => <p key={i}>{m.primary ? 'Primary · ' : ''}Display {i + 1}: {m.width} × {m.height} · origin ({m.x}, {m.y}) · {m.dpi} DPI ({m.scalePercent}%)</p>)}
      </section>
      <section><h2>Windows</h2>
        <label htmlFor="diag-filter">Show </label>
        <select id="diag-filter" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All</option><option value="tile">Eligible</option>
          <option value="float">Floating</option><option value="ignore">Ignored</option>
        </select>
        <div style={{ maxHeight:420, overflow:'auto', marginTop:12 }}>
          <table style={{ width:'100%', textAlign:'left' }}>
            <thead><tr><th>App</th><th>Verdict</th><th>Reason</th><th>Display</th><th>DPI</th></tr></thead>
            <tbody>{visible.map((w, i) => <tr key={i}>
              <td>{w.app}</td><td>{w.verdict}</td><td>{w.reason || 'Eligible'}</td>
              <td>{w.monitor}</td><td>{w.dpi}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
  </div>
}
