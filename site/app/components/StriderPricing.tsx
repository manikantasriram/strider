import { ArrowUpRight, Check, Monitor } from 'lucide-react';
import { CHECKOUT_URL, PRICE, PURCHASE_URL } from '../site';

export function Compatibility() {
  return (
    <div className="compatibility-note" id="compatibility">
      <h2>App compatibility</h2>
      <p><strong>Photoshop, Premiere Pro and After Effects</strong> can resist tiling. If you rely on Strider to arrange those apps, wait for verified support.</p>
      <p>Strider skips full-screen windows, fixed-size panels, always-on-top windows such as browser picture-in-picture, and windows running as administrator such as an elevated Windows Terminal.</p>
    </div>
  );
}

export default function StriderPricing() {
  return (
    <div className="direct-offer">
      <div>
        <p className="direct-kicker"><Monitor size={16} aria-hidden /> Windows 10 &amp; 11 · x64</p>
        <h3>Strider 1.0.0</h3>
        <p className="direct-price"><strong>${PRICE}</strong><span>USD · one PC · pay once</span></p>
        <a className="btn btn-primary" href={PURCHASE_URL}>
          {CHECKOUT_URL ? 'Buy a licence' : 'Check availability'} <ArrowUpRight size={17} aria-hidden />
        </a>
        <p className="direct-purchase-note">{CHECKOUT_URL ? 'Dodo Payments emails your key. Activate it in Settings → Licence.' : 'Checkout is temporarily unavailable. You can still download the trial.'}</p>
      </div>
      <ul>
        {['Scrolling window strip and Bento Grid', 'Quick Pair, custom zones and keyboard shortcuts', 'Saved workspaces and display profiles', 'Custom presets and timed pauses', 'Automatic updates with startup recovery'].map(item => (
          <li key={item}><Check size={17} aria-hidden /> {item}</li>
        ))}
      </ul>
    </div>
  );
}
