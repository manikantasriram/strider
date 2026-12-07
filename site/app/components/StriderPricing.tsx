import { CHECKOUT_URL, LAUNCH_ENDS } from '../site';
import RegionalPricing from './RegionalPricing';

const tiers = [
  { name: 'Personal', seats: 1, launch: 12, regular: 19, href: CHECKOUT_URL },
  { name: 'Pro Duo', seats: 2, launch: 19, regular: 29, href: process.env.NEXT_PUBLIC_DODO_DUO_CHECKOUT_URL },
  { name: 'Team', seats: 5, launch: 69, regular: 99, href: process.env.NEXT_PUBLIC_DODO_TEAM_CHECKOUT_URL },
];

export default function StriderPricing() {
  const launchActive = Date.now() <= Date.parse(`${LAUNCH_ENDS}T23:59:59Z`);
  return (
    <>
      <div className="tier-grid pricing-options">
        {tiers.map(({ name, seats, launch, regular, href }) => (
          <article className="card tier" key={name}>
            <h3>{name}</h3>
            <p>{seats === 1 ? '1 PC' : `${seats} PCs`} · one-time licence · 2.x updates</p>
            {href ? (
              <>
                <p className="published-price">
                  <strong>${launchActive ? launch : regular}</strong> <span>USD</span>
                </p>
                <p>{launchActive ? `Launch price · $${regular} regular` : 'One-time payment'}</p>
                <a className="btn btn-primary" href={href}>Buy {name} licence</a>
              </>
            ) : (
              <>
                <p className="tier-price">Planned pricing · ${launch} launch / ${regular} regular</p>
                <p className="tier-unavailable">Checkout coming soon</p>
              </>
            )}
          </article>
        ))}
      </div>
      <RegionalPricing />
    </>
  );
}
