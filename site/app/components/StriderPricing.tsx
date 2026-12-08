import { CHECKOUT_URL, PRICE } from '../site';
import RegionalPricing from './RegionalPricing';

export default function StriderPricing() {
  return (
    <article className="card tier personal-offer">
      <div>
        <h3>Personal</h3>
        <p>One licence for one PC</p>
        <ul>
          <li>Scrolling strip, Bento Grid and snapping zones</li>
          <li>Saved layouts, shortcuts and window search</li>
          <li>Updates throughout version 2.x</li>
        </ul>
      </div>
      <div className="offer-action">
        <p className="published-price"><strong>${PRICE}</strong> <span>USD</span></p>
        <p>One-time payment</p>
        {CHECKOUT_URL && <a className="btn btn-primary" href={CHECKOUT_URL}>Buy Personal licence</a>}
        <RegionalPricing />
      </div>
    </article>
  );
}
