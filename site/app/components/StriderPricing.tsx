import { Check, ShoppingBag, PanelsTopLeft } from 'lucide-react';
import { PRICE, STORE_STATUS, STORE_URL } from '../site';

const benefits = [
  'Quick Pair, Bento Grid and a scrolling strip',
  'Layouts that switch when you open an app',
  'Adaptive widths and linked displays',
  'Full screen, window search and Quick restore',
  'Updates managed through Microsoft Store',
];

export function Compatibility() {
  return <aside className="compat-note" aria-labelledby="compatibility">
    <PanelsTopLeft size={22} aria-hidden/>
    <div><h3 id="compatibility">Check your apps before you buy</h3>
      <p><strong>Adobe Photoshop, Premiere Pro and After Effects</strong> have reported tiling issues. Windows or panels may stay in place. If you rely on Strider to arrange these apps, wait for verified support.</p>
      <p>Strider skips dialogs, fixed-size panels, always-on-top windows and apps running as administrator. For example, a browser’s picture-in-picture video or an elevated Windows Terminal window can stay outside the strip.</p>
      <p>On first launch, Firefox may stay full width. Finish setup and try the main window again. Windows in S mode may limit workspace startup.</p>
    </div>
  </aside>;
}

export default function StriderPricing() {
  return (
    <>
      <Compatibility />
      <article className="personal-offer" aria-labelledby="store-title">
        <div className="offer-summary">
          <h3 id="store-title">{STORE_STATUS}</h3>
          <p className="offer-seat">Windows 10 (2004+) and Windows 11 · x64</p>
          <p className="published-price">
            <strong>{STORE_URL ? 'Buy once' : '$' + PRICE}</strong>
            <span>{STORE_URL ? 'See your local price in the Store' : 'Planned USD price · one payment'}</span>
          </p>
          <div className="offer-actions">
            <a className="btn btn-primary" href={STORE_URL || '/install/'}>
              <ShoppingBag aria-hidden />{STORE_URL ? 'Get it from Microsoft Store' : 'View launch details'}
            </a>
          </div>
          <p className="offer-download-note">{STORE_URL ? 'Pay and install through Microsoft Store.' : 'Purchases and downloads open when the listing goes live.'}</p>
        </div>
        <div className="offer-benefits">
          <h4>What’s included</h4>
          <ul className="offer-features" role="list">
            {benefits.map(benefit => (
              <li key={benefit}><Check size={18} aria-hidden /> <span>{benefit}</span></li>
            ))}
          </ul>
        </div>
      </article>
      <div className="offer-checkout"><p>Already bought an earlier edition? <a href="/support/#previous">Contact support before repurchasing.</a></p>
        <a href="/terms/">Purchase terms</a>
      </div>
    </>
  );
}
