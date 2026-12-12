'use client';

import { useEffect } from 'react';

/**
 * Opening a page at a section (/#pricing from the footer of another page)
 * should land on that section. The site uses smooth scrolling, and browsers
 * animate that first jump too; in a background tab or on a slow load the
 * animation can be dropped and the page stays at the top. This jumps there
 * directly once the page has rendered.
 */
export default function HashScroll() {
  useEffect(() => {
    let id: string;
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
    if (!id) return;
    const go = () => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    go();
    // Once more after fonts and the demo have settled, in case the layout moved.
    const t = window.setTimeout(go, 350);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}
