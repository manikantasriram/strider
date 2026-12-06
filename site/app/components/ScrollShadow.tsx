'use client';
import { useEffect } from 'react';

/** Adds a hairline under the sticky header once the page has scrolled. Renders nothing. */
export default function ScrollShadow() {
  useEffect(() => {
    const el = document.getElementById('top');
    if (!el) return;
    const on = () => el.classList.toggle('scrolled', window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return null;
}
