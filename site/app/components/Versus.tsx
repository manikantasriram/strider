'use client';

import { useState } from 'react';

const NAMES = ['Editor', 'Browser', 'Terminal', 'Mail', 'Notes', 'Chat'];
const MAX = NAMES.length;
const SHARE = ['', 'the whole', 'half', 'a third', 'a quarter', 'a fifth', 'a sixth'];

/**
 * Grid tiling next to the strip, as windows open: the grid slices the screen
 * thinner each time, the strip just gets longer and every window keeps half
 * the screen.
 */
export default function Versus() {
  const [n, setN] = useState(3);
  const grid = 100 / n;
  // On the strip each window is half the screen; it scrolls so the newest is in view.
  const shift = Math.max(0, n - 2) * 50;

  return (
    <>
      <div className="versus">
        <div className="card">
          <h3>
            <b>Grid tiling</b>
            Each new window cuts the screen into thinner slices.
          </h3>
          <div className="vs-screen" aria-hidden>
            <div className="vs-row">
              {NAMES.slice(0, n).map((name, i) => (
                <div key={name} className={`vs-win${i === n - 1 ? ' on' : ''}`} style={{ width: `calc(${grid}% - 8px)` }}>
                  <i />
                  <s />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <h3>
            <b>Strider</b>
            The strip gets longer. No window gets smaller.
          </h3>
          <div className="vs-screen" aria-hidden>
            <div className="vs-row" style={{ transform: `translateX(-${shift}%)` }}>
              {NAMES.slice(0, n).map((name, i) => (
                <div key={name} className={`vs-win${i === n - 1 ? ' on' : ''}`} style={{ width: 'calc(50% - 4px)' }}>
                  <i />
                  <s />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="vs-foot">
        <p aria-live="polite">
          <b>
            {n} window{n === 1 ? '' : 's'} open.
          </b>{' '}
          {n === 1
            ? 'Both give it the whole screen.'
            : `The grid gives each one ${SHARE[n]} of the screen. On the strip, every window still gets half.`}
        </p>
        <div className="cta-row" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-small" onClick={() => setN((v) => Math.max(1, v - 1))} disabled={n === 1}>
            Close one
          </button>
          <button type="button" className="btn btn-small" onClick={() => setN((v) => Math.min(MAX, v + 1))} disabled={n === MAX}>
            Open another
          </button>
        </div>
      </div>
    </>
  );
}
