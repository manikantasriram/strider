'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import HeroScene from './HeroScene';

const views = [
  { id: 'editor', name: 'Editor', description: 'Keep your editor wide while the rest of your work sits beside it.' },
  { id: 'browser', name: 'Browser', description: 'Slide to a reference window without rearranging your workspace.' },
  { id: 'terminal', name: 'Terminal', description: 'Scroll straight to your terminal, then slide back to what you were writing.' },
] as const;

export default function WorkspaceReel() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const current = views[index];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index === views.length - 1) setPlaying(false);
      else setIndex(index + 1);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [index, playing]);

  useEffect(() => {
    const element = root.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setPlaying(false);
    });
    observer.observe(element);
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
    };
  }, []);

  function choose(next: number) {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(next, views.length - 1)));
  }

  function swipe(event: PointerEvent<HTMLDivElement>) {
    const from = start.current;
    start.current = null;
    if (!from || event.pointerType === 'mouse') return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy)) choose(index + (dx < 0 ? 1 : -1));
  }

  return (
    <div ref={root} className="workspace-reel" role="group" aria-label="Scrolling workspace preview">
      <div
        className="reel-viewport"
        onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={swipe}
        onPointerCancel={() => { start.current = null; }}
      >
        <HeroScene view={current.id} />
      </div>
      <div className="reel-console">
        <div className="reel-controls">
          <button
            type="button"
            className="reel-play"
            onClick={() => {
              if (playing) setPlaying(false);
              else {
                if (index === views.length - 1) setIndex(0);
                setPlaying(true);
              }
            }}
          >
            {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
            {playing ? 'Pause' : 'Play preview'}
          </button>
          <div className="reel-frames" role="group" aria-label="Window in focus">
            {views.map((item, i) => (
              <button key={item.id} type="button" aria-pressed={index === i} onClick={() => choose(i)}>{item.name}</button>
            ))}
          </div>
        </div>
        <p aria-live={playing ? 'off' : 'polite'}>{current.description}</p>
      </div>
    </div>
  );
}
