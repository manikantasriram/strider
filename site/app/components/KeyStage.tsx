'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, PanelsTopLeft } from 'lucide-react';
import type { createStage } from './key-stage';
import './key-stage.css';

const names = ['Editor', 'Preview', 'Notes'];
const initial = { focus: 1, grid: false, key: -1 };
type Stage = NonNullable<ReturnType<typeof createStage>>;

function select(current: typeof initial, key: number) {
  if (key > 3) return { focus: key - 4, grid: false, key: 0 };
  if (key === 3) return { ...current, grid: !current.grid, key };
  return { focus: (current.focus + (key === 1 ? 2 : 1)) % 3, grid: false, key };
}

export default function KeyStage() {
  const [view, set] = useState(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | undefined>(undefined);
  const current = useRef(initial);
  function change(id: number) {
    const v = select(current.current, id);
    current.current = v;
    stage.current?.set(v.focus, v.grid, v.key);
    set(v);
  }
  useEffect(() => {
    const el = canvas.current;
    if (!el || !('ResizeObserver' in window) || !('IntersectionObserver' in window)) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let alive = true,
      generation = 0;
    async function start() {
      const ticket = ++generation;
      stage.current?.stop();
      stage.current = undefined;
      if (media.matches || connection?.saveData) return;
      try {
        const { createStage } = await import('./key-stage');
        await document.fonts.ready;
        if (!alive || ticket !== generation) return;
        stage.current = createStage(el!, change);
        const v = current.current;
        stage.current?.set(v.focus, v.grid, -1);
      } catch {
        /* The static keyboard links to the fully interactive preview. */
      }
    }
    let requested = false;
    const activate = () => { if (requested) void start(); };
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      requested = true;
      near.disconnect();
      activate();
    }, { rootMargin: '450px' });
    near.observe(el);
    media.addEventListener('change', activate);
    return () => {
      alive = false;
      near.disconnect();
      media.removeEventListener('change', activate);
      stage.current?.stop();
      stage.current = undefined;
    };
  }, []);
  return (
    <div
      className="key-stage"
      role="group"
      aria-label="Interactive shortcut preview"
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const id =
          e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? 2 : e.key.toLowerCase() === 'b' ? 3 : -1;
        if (id !== -1) {
          e.preventDefault();
          change(id);
        }
      }}
    >
      <div className="key-model">
        <canvas aria-hidden ref={canvas} />
        <a className="key-poster" href="#demo" aria-label="Try the window layout preview">
          <img alt="" width="1200" height="1000" src="/media/shortcut.webp" loading="lazy" />
        </a>
      </div>
      <div className="key-controls">
        <button type="button" aria-label="Previous app" title="Previous app" onClick={() => change(1)}>
          <ArrowLeft size={18} />
        </button>
        <span role="status" aria-live="polite">
          {view.grid ? 'Bento grid' : names[view.focus]}
        </span>
        <button type="button" aria-label="Next app" title="Next app" onClick={() => change(2)}>
          <ArrowRight size={18} />
        </button>
        <button type="button" aria-pressed={view.grid} title="Toggle Bento grid" onClick={() => change(3)}>
          {view.grid ? <PanelsTopLeft size={16} /> : <LayoutGrid size={16} />} {view.grid ? 'Strip' : 'Bento'}
        </button>
      </div>
      <p className="key-tip">Tap the 3D arrows to switch apps. Press B to toggle the grid.</p>
      <a href="#demo" className="key-fallback">
        Try the live demo ↑
      </a>
    </div>
  );
}
