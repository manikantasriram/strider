import { CHECKOUT_URL, DOWNLOAD_URL, STORE_URL } from '../site';
import LaunchPrice from './LaunchPrice';

const StoreIcon = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M3 3h8.5v8.5H3zM12.5 3H21v8.5h-8.5zM3 12.5h8.5V21H3zM12.5 12.5H21V21h-8.5z" />
  </svg>
);
const DownIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" />
  </svg>
);

/** A link when the URL is set; otherwise a disabled look with "Coming soon", still focusable so screen readers hear it. */
function Maybe({ href, className, children, label }: { href: string; className: string; children: React.ReactNode; label: string }) {
  if (href)
    return (
      <a className={className} href={href} rel="noopener">
        {children}
      </a>
    );
  return (
    <span className={className} role="link" aria-disabled="true" tabIndex={0} aria-label={`${label}: coming soon`}>
      {children}
      <span className="soon">Coming soon</span>
    </span>
  );
}

export function DownloadButtons({ size = '' }: { size?: string }) {
  return (
    <>
      <Maybe href={STORE_URL} className={`btn btn-primary ${size}`} label="Get it from the Microsoft Store">
        {StoreIcon}
        <span>
          <span className="long">Get it from the </span>Microsoft Store
        </span>
      </Maybe>
      <Maybe href={DOWNLOAD_URL} className={`btn btn-quiet ${size}`} label="Direct download for Windows">
        {DownIcon}
        <span>
          Direct download<span className="long"> (.exe)</span>
        </span>
      </Maybe>
    </>
  );
}

export function BuyButton({ size = '', primary = false }: { size?: string; primary?: boolean }) {
  return (
    <Maybe href={CHECKOUT_URL} className={`btn ${primary ? 'btn-primary' : 'btn-quiet'} ${size}`} label="Buy a Strider licence">
      Buy a licence, <LaunchPrice short />
    </Maybe>
  );
}
