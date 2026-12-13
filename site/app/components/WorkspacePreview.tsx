'use client';

import { useRef, useState } from 'react';
import { motion, useReducedMotion, useSpring } from 'motion/react';
import { Workflow, MonitorCog, Columns2, Expand, Layers, Monitor, PanelLeft, RotateCcw, ScanSearch, Search, SlidersHorizontal, X } from 'lucide-react';

const shots = [
  {
    icon: Monitor,
    name: 'Full screen',
    path: '/media/home.webp',
    width: 1440, height: 900,
    alt: 'Wide Home view with Quick Pair on the left and Quick restore above six open windows on the right.',
    copy: 'Press F11 to see your whole setup. Pair two apps, switch windows and restore layouts side by side. Press Escape to return.',
  },
  {
    icon: Workflow,
    name: 'Automation',
    path: '/media/automation.webp',
    width: 1440, height: 900,
    alt: 'Visual Studio Code linked to the Coding workspace and an adaptive width rule for Chrome.',
    copy: 'Link an app to a saved workspace. When its first window joins the strip, Strider rearranges your open windows. Use adaptive width to give an app more room on smaller screens.',
  },
  {
    icon: MonitorCog,
    name: 'Displays',
    path: '/media/displays.webp',
    width: 1440, height: 900,
    alt: 'Displays shows a saved link between the current monitor setup and the Coding workspace.',
    copy: 'Save a layout for your desk, then link it to your monitor setup. Reconnect your displays to restore open windows. Multi-monitor profiles are in beta.',
  },
  {
    icon: PanelLeft,
    name: 'Compact',
    path: '/media/compact.webp',
    width: 640, height: 820,
    alt: 'A narrow Strider window with an icon sidebar and window tiles that wrap onto a second row.',
    copy: 'Keep Strider beside your work. As the window gets narrower, the sidebar folds away and your tiles wrap. Expand the sidebar to see labels and timers.',
  },
  {
    icon: ScanSearch,
    name: 'Find windows',
    path: '/media/finder.webp',
    width: 1440, height: 900,
    alt: 'Typing code in Open windows narrows the list to a single Visual Studio Code window.',
    copy: 'Lost your editor on another display? Search by app, title or display in Open windows. Press Enter to switch to the first match, or select a result to edit it.',
  },
  {
    icon: RotateCcw,
    name: 'Quick restore',
    path: '/media/restore.webp',
    width: 896, height: 474,
    alt: 'The pinned Coding workspace appears first, beside the window list. A message confirms six windows were arranged.',
    copy: 'Done with a call? Click Apply on Home to put open apps back in place. Your pinned layout comes first. Use Start in Workspaces to open missing apps.',
  },
  {
    icon: Layers,
    name: 'Workspaces',
    path: '/media/workspaces.webp',
    width: 960, height: 720,
    alt: 'The Workspaces screen with a saved coding layout and six adjustable templates.',
    copy: 'Choose a template for coding, editing or study. Adjust the split, save your setup and pin it to CapsLock+L.',
  },
  {
    icon: Columns2,
    name: 'Quick Pair',
    path: '/strider-settings-preview.webp',
    width: 960, height: 720,
    alt: 'Quick Pair in Strider showing a 67% editor and 33% terminal split.',
    copy: 'Choose two open windows and drag the divider. Give either app up to 75% of your screen, swap sides or undo in one step.',
  },
  {
    icon: Search,
    name: 'Ctrl+K',
    path: '/media/search.webp',
    width: 960, height: 720,
    alt: 'A search for code finds both a saved Coding layout and an open editor.',
    copy: 'Press Ctrl+K inside Settings, or CapsLock+K anywhere while tiling. Find a window, apply a saved layout or run a command.',
  },
  {
    icon: SlidersHorizontal,
    name: 'Presets',
    path: '/media/presets.webp',
    width: 960, height: 720,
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
  const { width, height } = shot;
  return (
    <div className="wrap feature-duo workspace-preview">
      <div>
        <span className="eyebrow">Inside Strider</span>
        <h2 id="features-title">One desk, any window size.</h2>
        <div role="group" aria-label="Explore Strider settings" className="workspace-options">
          {shots.map(({ name, icon: Icon }, i) => (
            <button type="button" key={name} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <Icon size={16} aria-hidden />
              {name}
            </button>
          ))}
        </div>
        <p aria-live="polite">{shot.copy}</p>
        <a href="/guide/#settings">Read the desktop guide →</a>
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
          style={{ width: Math.min(100, 75 * width / height) + '%', aspectRatio: width / height, ...(reduced ? {} : { rotateY: x, rotateX: y }) }}
          aria-label={'Enlarge ' + shot.name + ' preview'}
          onClick={() => dialog.current?.showModal()}
        >
          <motion.img
            key={shot.path}
            width={width}
            height={height}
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
        style={{ width: `min(94vw, ${width}px, calc((96dvh - 56px) * ${width / height}))` }}
        aria-label={shot.name + ' in Strider'}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <button type="button" aria-label="Close preview" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden />
        </button>
        <img width={width} height={height} src={shot.path} alt={shot.alt} loading="lazy" />
      </dialog>
    </div>
  );
}
