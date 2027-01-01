'use client';

import Image from 'next/image';
import { Columns3, Grid2X2, PanelsTopLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Mode = 'strip' | 'pair' | 'bento';

const modes = [
  { id: 'strip', label: 'Scrolling strip', Icon: Columns3, note: 'Keep each window at its own width and move along the strip.' },
  { id: 'pair', label: 'Quick Pair', Icon: PanelsTopLeft, note: 'Fit two windows side by side with an adjustable split.' },
  { id: 'bento', label: 'Bento Grid', Icon: Grid2X2, note: 'Fit open windows together on one display.' },
] as const;

export default function LaunchStage() {
  const [mode, setMode] = useState<Mode>('strip');
  const [ready, setReady] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const stage = useRef<Awaited<ReturnType<typeof import('./launch-stage-renderer').createStage>> | null>(null);
  const currentMode = useRef<Mode>('strip');

  useEffect(() => {
    const node = view.current;
    if (!node) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let generation = 0;

    function applyPreference() {
      const request = ++generation;
      stage.current?.dispose();
      stage.current = null;
      setReady(false);
      if (preference.matches) return;

      void import('./launch-stage-renderer').then(async ({ createStage }) => {
        if (request !== generation || !node) return;
        const instance = await createStage(node, currentMode.current, () => {
          if (request === generation) setReady(false);
        });
        if (request !== generation) {
          instance?.dispose();
          return;
        }
        stage.current = instance;
        if (instance) {
          instance.show(currentMode.current, false);
          setReady(true);
        }
      }).catch(() => {
        if (request === generation) setReady(false);
      });
    }

    // The 3D layout preview sits below the demo. Defer its GPU context until it is near view.
    if (!('IntersectionObserver' in window) || (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData) return;
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      applyPreference();
      preference.addEventListener('change', applyPreference);
    }, { rootMargin: '360px' });
    near.observe(node);
    return () => {
      near.disconnect();
      generation++;
      preference.removeEventListener('change', applyPreference);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  const selected = modes.find(item => item.id === mode)!;
  return (
    <figure className="launch-stage" data-mode={mode} data-webgl={ready ? 'ready' : 'fallback'} aria-label="Preview Strider window arrangements">
      <div className="launch-stage-display">
        <div className="launch-stage-fallback" aria-hidden="true">
          <Image className="launch-stage-back" src="/media/displays.webp" alt="" width={1440} height={900} />
          <Image className="launch-stage-side" src="/media/workspaces.webp" alt="" width={960} height={720} />
          <Image className="launch-stage-main" src="/media/home.webp" alt="" width={1440} height={900} />
        </div>
        <div ref={view} className="launch-stage-canvas" aria-hidden="true" />
      </div>
      <figcaption className="launch-stage-bar">
        <div className="launch-stage-controls" role="group" aria-label="Workspace preview layout">
          {modes.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => {
              currentMode.current = id;
              setMode(id);
              stage.current?.show(id);
            }}>
              <Icon size={16} aria-hidden />{label}
            </button>
          ))}
        </div>
        <p aria-live="polite">{selected.note}</p>
      </figcaption>
    </figure>
  );
}
