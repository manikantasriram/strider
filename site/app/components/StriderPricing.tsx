import { ArrowDownToLine, Check, KeyRound } from 'lucide-react';
import { CHECKOUT_URL, DOWNLOAD_URL, PRICE, PROVIDER, TRIAL_DAYS } from '../site';
import RegionalPricing from './RegionalPricing';

const benefits = [
  'Quick Pair, scrolling strip, Bento Grid and custom zones',
  'Saved layouts, shortcuts and window search',
  'All updates throughout version 2.x',
];

export default function StriderPricing() {
  return (
    <>
      <article className="personal-offer" aria-labelledby="personal-licence-title">
        <div className="offer-summary">
          <h3 id="personal-licence-title">Personal licence</h3>
          <p className="offer-seat">For one Windows PC</p>
          <p className="published-price">
            <strong>${PRICE}</strong>
            <span>USD · one-time payment</span>
          </p>
          <div className="offer-actions">
            {CHECKOUT_URL && (
              <a className="btn btn-primary" href={CHECKOUT_URL}>
                <KeyRound aria-hidden /> Buy licence for ${PRICE}
              </a>
            )}
            <a className={`btn ${CHECKOUT_URL ? '' : 'btn-primary'}`} href={DOWNLOAD_URL}>
              <ArrowDownToLine aria-hidden /> Download · {TRIAL_DAYS} days free
            </a>
          </div>
          <p className="offer-download-note">Windows 10/11 x64 · No card needed for the trial</p>
          <RegionalPricing />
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
      <div className="offer-checkout">
        <p>{PROVIDER} handles checkout and emails your licence key.</p>
        <a href="/terms/">14-day refund policy</a>
      </div>
    </>
  );
}
