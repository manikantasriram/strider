'use client';

import { useEffect, useRef } from 'react';

export default function MobileNavigation({ links }: { links: readonly (readonly [string, string])[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const disclosure = menu.current;
      if (disclosure?.open && event.target instanceof Node && !disclosure.contains(event.target)) {
        disclosure.open = false;
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  return (
    <details ref={menu} className="mobile-menu" onKeyDown={event => {
      if (event.key === 'Escape' && menu.current?.open) {
        event.preventDefault();
        menu.current.open = false;
        trigger.current?.focus();
      }
    }}>
      <summary ref={trigger} className="menu-trigger" aria-label="Navigation menu">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </summary>
      <nav className="menu-links" aria-label="Mobile">
        {links.map(([label, href]) => (
          <a key={href} href={href} onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (menu.current) menu.current.open = false;
            const { pathname, hash } = event.currentTarget;
            if (pathname !== window.location.pathname || !hash) return;
            const section = document.getElementById(hash.slice(1));
            const heading = section?.querySelector<HTMLElement>('h2');
            if (heading) {
              heading.tabIndex = -1;
              requestAnimationFrame(() => heading.focus({ preventScroll: true }));
            }
          }}>{label}</a>
        ))}
      </nav>
    </details>
  );
}
