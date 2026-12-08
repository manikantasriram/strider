'use client';

import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { AppWindow, Braces, PanelsTopLeft, Settings2, Wifi } from 'lucide-react';
import './hero-scene.css';

function tint(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse') return;
  const scene = event.currentTarget;
  const { left, top, width, height } = scene.getBoundingClientRect();
  scene.style.setProperty('--scene-pan', `${((event.clientX - left) / width - .5) * 5}deg`);
  scene.style.setProperty('--scene-tilt', `${((event.clientY - top) / height - .5) * -4}deg`);
}

function reset(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.removeProperty('--scene-pan');
  event.currentTarget.style.removeProperty('--scene-tilt');
}

function WindowBar({ title, variant }: { title: string; variant: 'editor' | 'browser' }) {
  return (
    <div className="desktop-window-bar">
      {variant === 'editor' ? <Braces size={15} /> : <PanelsTopLeft size={15} />}
      <span>{title}</span>
      <span className="desktop-window-controls">– &nbsp; □ &nbsp; ×</span>
    </div>
  );
}

function EditorWindow() {
  return (
    <div className="desktop-window desktop-editor">
      <WindowBar title="Design system" variant="editor" />
      <div className="desktop-editor-content">
        <div className="desktop-editor-files">
          <span>WORKSPACE</span>
          <small>⌄ &nbsp; src</small>
          <small className="desktop-file-active">◈ &nbsp; theme.ts</small>
          <small>◈ &nbsp; layout.ts</small>
          <small>◈ &nbsp; index.ts</small>
        </div>
        <div className="desktop-editor-source">
          <div className="desktop-editor-tab">◈ &nbsp; theme.ts</div>
          <pre><code><span className="source-comment">// Design tokens</span>{'\n'}
            <em>export const</em>{' theme = {\n'}
            {'  color: {\n'}
            {'    ink: '}<strong>'#101827'</strong>{',\n'}
            {'    paper: '}<strong>'#F6F4ED'</strong>{',\n'}
            {'    accent: '}<strong>'#A9EFDC'</strong>{',\n'}
            {'  },\n'}
            {'  radius: '}<strong>16</strong>{',\n'}
            {'} '}
            <em>as const</em>{';'}
          </code></pre>
        </div>
      </div>
      <div className="desktop-editor-status">◉ &nbsp; main <span>TypeScript</span></div>
    </div>
  );
}

function BrowserWindow() {
  return (
    <div className="desktop-window desktop-browser">
      <WindowBar title="Design notes" variant="browser" />
      <div className="desktop-doc">
        <span className="desktop-doc-note">DESIGN SYSTEM</span>
        <strong>Colour in context.</strong>
        <div className="desktop-doc-samples"><i /><i /><i /></div>
        <div className="desktop-doc-caption"><span>Ink</span><span>Paper</span><span>Accent</span></div>
        <p>Use the accent to guide attention to the next action.</p>
      </div>
    </div>
  );
}

export default function HeroScene({ view, children }: { view: string; children?: ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || !('IntersectionObserver' in window) || !('ResizeObserver' in window)) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;

    let cleanup: (() => void) | undefined;
    let disposed = false;
    let loading = false;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || disposed || loading || cleanup || motion.matches) return;
      loading = true;
      try {
        const { mountHeroRenderer } = await import('./hero-renderer');
        if (!disposed && !motion.matches) cleanup = mountHeroRenderer(host, canvas);
      } catch {
        // The desktop preview remains visible when WebGL is unavailable.
      } finally {
        loading = false;
      }
    });
    function updateMotion() {
      if (motion.matches) {
        cleanup?.();
        cleanup = undefined;
        observer.unobserve(host!);
      } else {
        observer.observe(host!);
      }
    }
    updateMotion();
    motion.addEventListener('change', updateMotion);
    return () => {
      disposed = true;
      observer.disconnect();
      motion.removeEventListener('change', updateMotion);
      cleanup?.();
    };
  }, []);
  return (
    <div ref={hostRef} className="hero-scene" data-view={view} aria-hidden={children ? undefined : true} onPointerMove={tint} onPointerLeave={reset}>
      <div className="desktop-wallpaper" />
      <canvas className="hero-webgl" ref={canvasRef} />
      {children ?? <div className="desktop-frame">
        <div className="desktop-rail">
          <EditorWindow />
          <BrowserWindow />
          <div className="desktop-window desktop-settings">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/strider-settings-preview.webp" width={780} height={700} alt="" decoding="async" />
          </div>
        </div>
        <div className="desktop-taskbar">
          <div className="desktop-taskbar-apps">
            <AppWindow size={16} />
            <Braces size={16} className={view === 'editor' ? 'desktop-app-active' : ''} />
            <PanelsTopLeft size={16} className={view === 'browser' ? 'desktop-app-active' : ''} />
            <Settings2 size={16} className={view === 'settings' ? 'desktop-app-active' : ''} />
          </div>
          <span className="desktop-status"><Wifi size={13} /> <span>10:42</span></span>
        </div>
      </div>}
    </div>
  );
}
