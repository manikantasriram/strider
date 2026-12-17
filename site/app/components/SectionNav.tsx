'use client';

import { useEffect, useState } from 'react';
import ThemeToggle from './ThemeToggle';

const items = [
  ['demo', 'Demo'], ['compare', 'How it works'], ['keys', 'Shortcuts'],
  ['layouts', 'Layouts'], ['features', 'Features'], ['pricing', 'Pricing'], ['faq', 'FAQ'],
];

export default function SectionNav() {
  const [active, setActive] = useState('demo');
  useEffect(() => {
    const sections = items.map(([id]) => document.getElementById(id));
    let frame = 0;
    const measure = () => {
      frame = 0;
      let current = items[0][0];
      sections.forEach(section => {
        if (section && section.getBoundingClientRect().top <= 135) current = section.id;
      });
      setActive(current);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    const current = document.querySelector<HTMLElement>('.chapter-nav [aria-current]');
    const row = current?.parentElement;
    if (current && row && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2;
    }
  }, [active]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.product');
    if (!root || !('ResizeObserver' in window)) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let closed = false;
    let stop: (() => void) | undefined;
    function begin() {
      if (!root || motion.matches || stop) return;
      void import('./product-motion').then(({ animateProduct }) => {
        if (!closed && !motion.matches && !stop) stop = animateProduct(root);
      }).catch(() => { /* Content stays accessible without animation. */ });
    }
    begin();
    motion.addEventListener('change', begin);
    return () => {
      closed = true;
      stop?.();
      motion.removeEventListener('change', begin);
    };
  }, []);
  return <nav className="chapter-nav" aria-label="Explore Strider">
    <div>{items.map(([id, name]) => <a key={id} href={'#' + id}
      aria-current={active === id ? 'location' : undefined}>{name}</a>)}</div>
    <ThemeToggle />
    <span aria-hidden className="reading-progress" />
  </nav>;
}
