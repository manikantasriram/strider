'use client';

import { useEffect, useState } from 'react';
import { DOWNLOAD_URL, SUPPORT_EMAIL } from '../site';

type Result = { status: string; keys: string[] } | null;

/** Reads the checkout's reply from the address bar and shows the key(s). */
export function LicenceKey() {
  const [result, setResult] = useState<Result>(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const keys = (q.get('license_key') || '').split(',').map((k) => k.trim()).filter(Boolean);
    setResult({ status: q.get('status') || '', keys });
    // Take the key out of the address bar, history and anything that reads
    // the URL later; it stays only in this page's memory.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  if (!result) return null;

  if (result.status && result.status !== 'succeeded') {
    return (
      <>
        <h1>Check your order status</h1>
        <p>
          Check your Dodo Payments receipt before trying again. If you need help, email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> if it keeps failing.
        </p>
      </>
    );
  }

  const copy = async (k: string) => {
    try {
      await navigator.clipboard.writeText(k);
      setCopied(k);
    } catch {
      setCopied('');
    }
  };

  return (
    <>
      <h1>Thank you for buying Strider</h1>
      {result.keys.length > 0 ? (
        <>
          <p style={{ marginTop: 24 }}>Your licence key{result.keys.length > 1 ? 's' : ''}:</p>
          {result.keys.map((k) => (
            <p key={k} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <code style={{ fontSize: '1.15em', padding: '8px 12px', userSelect: 'all' }}>{k}</code>
              <button type="button" className="btn btn-quiet" onClick={() => copy(k)}>
                {copied === k ? 'Copied' : 'Copy'}
              </button>
            </p>
          ))}
          <p>It has also been emailed to you with your receipt.</p>
        </>
      ) : (
        <p style={{ marginTop: 24 }}>Look for your licence key in the Dodo Payments receipt. If the receipt has not arrived, check your order status.</p>
      )}

      <h2>Install and activate Strider</h2>
      <p><a className="btn btn-primary" href={DOWNLOAD_URL}>Download for Windows</a></p>
      <p>If Windows asks about the unsigned installer, check the file in the <a href="/guide/#install">installation guide</a>.</p>
      <ol>
        <li>Click the Strider icon in the tray (bottom-right of the taskbar) to open its settings.</li>
        <li>Open the <strong>Licence</strong> page.</li>
        <li>Paste the key and press <strong>Activate</strong>.</li>
      </ol>
      <p>
        The key works on one PC at a time. To move it to a new PC, press <strong>Deactivate</strong> on the old one first.
      </p>
      <p>
        For questions or refunds within 14 days, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </>
  );
}
