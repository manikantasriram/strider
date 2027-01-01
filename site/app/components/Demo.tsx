'use client';

import { useState } from 'react';

type Win = { name: string; color: string; width: number };
const APPS: Win[] = [
  { name: 'Mail', color: '#0f766e', width: 25 },
  { name: 'Editor', color: '#2f6fe4', width: 50 },
  { name: 'Terminal', color: '#3b4252', width: 33 },
  { name: 'Browser', color: '#c2410c', width: 50 },
  { name: 'Notes', color: '#a16207', width: 25 },
  { name: 'Chat', color: '#7e57c2', width: 33 },
  { name: 'Music', color: '#15803d', width: 25 },
  { name: 'Calendar', color: '#be185d', width: 50 },
];
const WIDTHS = [25, 33, 50, 66];
type Box = { x: number; y: number; w: number; h: number };

/** Move the view just far enough to show the chosen window, as the app does. */
function strip(wins: Win[], focus: number, from: number): { boxes: Box[]; view: number } {
  let x = 0;
  const boxes = wins.map(({ width }) => { const box = { x, y: 0, w: width, h: 100 }; x += width; return box; });
  const on = boxes[focus];
  const view = Math.max(0, Math.min(Math.max(from, on.x + on.w - 100), on.x, Math.max(0, x - 100)));
  return { boxes: boxes.map(b => ({ ...b, x: b.x - view })), view };
}
function grid(n: number): Box[] {
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols;
    return { x: (i % cols) * 100 / inRow, y: row * 100 / rows, w: 100 / inRow, h: 100 / rows };
  });
}

export default function Demo() {
  const [wins, setWins] = useState(APPS.slice(0, 4));
  const [focus, setFocus] = useState(1);
  const [view, setView] = useState(0);
  const [all, setAll] = useState(false);
  const [said, setSaid] = useState('');
  const at = strip(wins, focus, view);
  const boxes = all ? grid(wins.length) : at.boxes;

  function go(next: Win[], to: number, say: string) {
    setWins(next); setFocus(to); setView(strip(next, to, view).view); setSaid(say);
  }
  const step = (by: number) => { const to = Math.max(0, Math.min(wins.length - 1, focus + by)); go(wins, to, `${wins[to].name} is in focus`); };
  function another() {
    const next = [...wins]; next.splice(focus + 1, 0, APPS[wins.length]);
    setAll(false); go(next, focus + 1, `${APPS[wins.length].name} opened. Nothing else changed size.`);
  }
  function wider() {
    const width = WIDTHS[(WIDTHS.indexOf(wins[focus].width) + 1) % WIDTHS.length];
    go(wins.map((w, i) => i === focus ? { ...w, width } : w), focus, `${wins[focus].name} is now ${width}% wide`);
  }
  function toggle() { setAll(!all); setSaid(all ? 'Back on the strip' : 'Every window is on screen'); }

  return (
    <section className="demo" id="demo" aria-label="Try the strip" onKeyDown={e => {
      const act = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), b: toggle, r: wider }[e.key];
      if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); act();
    }}>
      <div className="screen">
        {wins.map((w, i) => (
          <div key={w.name} className="slot" style={{ left: boxes[i].x + '%', top: boxes[i].y + '%', width: boxes[i].w + '%', height: boxes[i].h + '%' }}>
            <div className={'win' + (i === focus ? ' on' : '')} onClick={() => go(wins, i, `${w.name} is in focus`)}>
              <div className="bar"><i style={{ background: w.color }} /><b>{w.name}</b>{!all && <span>{w.width}%</span>}</div>
              <div className="lines" aria-hidden><i /><i /><i /><i /><i /><i /></div>
            </div>
          </div>
        ))}
      </div>
      <div className="demo-keys wrap">
        <button type="button" onClick={() => step(-1)} disabled={focus === 0} aria-label="Previous window"><kbd>←</kbd></button>
        <button type="button" onClick={() => step(1)} disabled={focus === wins.length - 1} aria-label="Next window"><kbd>→</kbd></button>
        <button type="button" onClick={another} disabled={wins.length === APPS.length}>Open another app</button>
        <button type="button" onClick={wider}><kbd>R</kbd>Change width</button>
        <button type="button" onClick={toggle} aria-pressed={all}><kbd>B</kbd>Grid</button>
      </div>
      <p className="sr-only" role="status">{said}</p>
    </section>
  );
}
