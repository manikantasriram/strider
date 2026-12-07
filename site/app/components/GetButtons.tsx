import { CHECKOUT_URL, DOWNLOAD_URL } from '../site';
import LaunchPrice from './LaunchPrice';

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
      <Maybe href={DOWNLOAD_URL} className={`btn btn-primary ${size}`} label="Download Strider for Windows">
        {DownIcon}
        <span>
          Download<span className="long"> for Windows</span>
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
