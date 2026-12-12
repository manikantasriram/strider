'use client';

import { useRef, useState } from 'react';
import { motion, useReducedMotion, useSpring } from 'motion/react';
import { Columns2, Expand, Layers, Search, SlidersHorizontal, X } from 'lucide-react';

const shots = [
  {
    icon: Layers,
    name: 'Workspaces',
    path: '/media/workspaces.webp',
    alt: 'The Workspaces screen with a saved coding layout and six adjustable templates.',
    copy: 'Choose a template for coding, editing or study. Adjust the split, save your setup and pin it to CapsLock+L.',
  },
  {
    icon: Columns2,
    name: 'Quick Pair',
    path: '/strider-settings-preview.webp',
    alt: 'Quick Pair in Strider showing a 67% editor and 33% terminal split.',
    copy: 'Choose two open windows and drag the divider. Give either app up to 75% of your screen, swap sides or undo in one step.',
  },
  {
    icon: Search,
    name: 'Ctrl+K',
    path: '/media/search.webp',
    alt: 'A search for code finds both a saved Coding layout and an open editor.',
    copy: 'Press Ctrl+K inside Settings, or CapsLock+K anywhere while tiling. Find a window, apply a saved layout or run a command.',
  },
  {
    icon: SlidersHorizontal,
    name: 'Presets',
    path: '/media/presets.webp',
    alt: 'The General page showing Compact, Deep work and Present, with Deep work selected.',
    copy: 'Pick Compact for more space, Deep work to dim distractions or Present for a cleaner screen share. Restore your previous look in one click.',
  },
];

export default function WorkspacePreview() {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const x = useSpring(0, { stiffness: 160, damping: 24 });
  const y = useSpring(0, { stiffness: 160, damping: 24 });
  const shot = shots[index];
  return (
    <div className="wrap feature-duo workspace-preview">
      <div>
        <span className="eyebrow">Inside Strider</span>
        <h2 id="features-title">Set up once. Pick up tomorrow.</h2>
        <div role="group" aria-label="Explore Strider settings" className="workspace-options">
          {shots.map(({ name, icon: Icon }, i) => (
            <button type="button" key={name} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <Icon size={16} aria-hidden />
              {name}
            </button>
          ))}
        </div>
        <p aria-live="polite">{shot.copy}</p>
        <a href="/guide/#settings">Explore all settings →</a>
      </div>
      <div
        className="workspace-frame"
        onPointerMove={(e) => {
          if (reduced || e.pointerType !== 'mouse') return;
          const b = e.currentTarget.getBoundingClientRect();
          x.set(((e.clientX - b.left) / b.width - 0.5) * 12);
          y.set((0.5 - (e.clientY - b.top) / b.height) * 10);
        }}
        onPointerLeave={() => {
          x.set(0);
          y.set(0);
        }}
      >
        <motion.button
          type="button"
          className="open-shot"
          aria-label={'Enlarge ' + shot.name + ' preview'}
          onClick={() => dialog.current?.showModal()}
          style={reduced ? {} : { rotateY: x, rotateX: y }}
        >
          <motion.img
            key={shot.path}
            width={920}
            height={700}
            src={shot.path}
            alt={shot.alt}
            decoding="async"
            loading="lazy"
            initial={false}
            animate={reduced ? {} : { rotateY: [-6, 0], scale: [0.975, 1] }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
          <span>
            <Expand size={17} aria-hidden />
          </span>
        </motion.button>
      </div>
      <dialog
        ref={dialog}
        className="preview-dialog"
        aria-label={shot.name + ' in Strider'}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <button type="button" aria-label="Close preview" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden />
        </button>
        <img width={920} height={700} src={shot.path} alt={shot.alt} loading="lazy" />
      </dialog>
    </div>
  );
}
