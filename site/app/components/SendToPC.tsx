'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { SITE_URL } from '../site';

export default function SendToPC() {
  const [state, setState] = useState<'ready'|'copied'|'manual'>('ready');
  const address = new URL('/', SITE_URL).href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setState('copied');
    } catch { setState('manual'); }
  }
  return (
    <div className="take-link">
      <button type="button" onClick={copy}>
        {state==='copied' ? <Check size={16} aria-hidden/> : <Copy size={16} aria-hidden/>}
        <span aria-live="polite">{state==='copied' ? 'Link copied. Open it on your PC.' : 'On your phone? Copy the link for your PC'}</span>
      </button>
      {state==='manual' && <input readOnly aria-label="Strider website link" value={address} onFocus={e=>e.target.select()} />}
    </div>
  );
}
