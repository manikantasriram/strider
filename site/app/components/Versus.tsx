'use client';

import { useState } from 'react';
import { Code2, Globe, Mail, MessageCircle, Notebook, Terminal } from 'lucide-react';

const apps = [['Editor', Code2], ['Browser', Globe], ['Terminal', Terminal], ['Mail', Mail], ['Notes', Notebook], ['Chat', MessageCircle]] as const;

export default function Versus() {
  const [n, setCount] = useState(3);
  return <>
    <div className="versus">
      {[false, true].map(strip => (
        <div className="card" key={String(strip)}>
          <h3><b>{strip ? 'Strider' : 'Equal columns'}</b>
            {strip ? 'Scroll to the new app. Each stays half a screen wide.' : 'Split the same screen between every open app.'}
          </h3>
          <div className="vs-screen" aria-hidden>
            <div className="vs-row" style={{ transform: strip ? 'translateX(-' + (n-2)*50 + '%)' : undefined }}>
              {apps.slice(0,n).map(([name,Icon],i) => (
                <div key={name} className={'vs-win' + (i===n-1 ? ' on' : '')} style={{width: (strip ? 50 : 100/n) + '%'}}>
                  <div><span><Icon size={15} />{name}</span><i/><i/><i/><i/></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
    <div className="vs-foot">
      <p aria-live="polite"><b>{n} apps open.</b> Each gets {Math.round(100/n)}% of the width in equal columns and 50% on this strip.</p>
      <div className="cta-row">
        <button type="button" className="btn btn-small" onClick={() => setCount(v => Math.max(2,v-1))} disabled={n === 2}>Close one</button>
        <button type="button" className="btn btn-small btn-primary" onClick={() => setCount(v => Math.min(apps.length,v+1))} disabled={n === apps.length}>Open another</button>
      </div>
    </div>
  </>;
}
