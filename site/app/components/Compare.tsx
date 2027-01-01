'use client';

import { useState } from 'react';

const APPS = ['Editor', 'Browser', 'Terminal', 'Mail', 'Notes', 'Chat'];

export default function Compare() {
  const [n, setN] = useState(4);
  return (
    <div className="compare">
      {[false, true].map(strip => (
        <figure key={String(strip)}>
          <div className="mini" aria-hidden>
            <div style={{ transform: strip ? `translateX(-${(n - 2) * 50}%)` : undefined }}>
              {APPS.slice(0, n).map((name, i) => <span key={name} className={i === n - 1 ? 'on' : undefined} style={{ flexBasis: (strip ? 50 : 100 / n) + '%' }}><b>{name}</b></span>)}
            </div>
          </div>
          <figcaption><b>{strip ? 'Strider' : 'Ordinary tiling'}</b> gives each app {strip ? 'half the screen' : `${Math.round(100 / n)}% of it`}.</figcaption>
        </figure>
      ))}
      <div className="compare-controls">
        <button type="button" onClick={() => setN(n - 1)} disabled={n === 2}>Close one</button>
        <button type="button" onClick={() => setN(n + 1)} disabled={n === APPS.length}>Open another</button>
        <span role="status">{n} apps open</span>
      </div>
    </div>
  );
}
