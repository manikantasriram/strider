'use client';

import type { PointerEvent } from 'react';
import './hero-scene.css';

function tint(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse') return;
  const scene = event.currentTarget;
  const { left, top, width, height } = scene.getBoundingClientRect();
  scene.style.setProperty('--scene-pan', `${((event.clientX - left) / width - .5) * 10}deg`);
  scene.style.setProperty('--scene-tilt', `${((event.clientY - top) / height - .5) * -8}deg`);
}

function reset(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.removeProperty('--scene-pan');
  event.currentTarget.style.removeProperty('--scene-tilt');
}

function WindowBar({ title }: { title: string }) {
  return (
    <div className="scene-window-bar">
      <span className="scene-app-icon" />
      <span>{title}</span>
      <span className="scene-window-controls"><i /><i /><i /></span>
    </div>
  );
}

export default function HeroScene() {
  return (
    <div className="hero-scene" aria-hidden="true" onPointerMove={tint} onPointerLeave={reset}>
      <div className="scene-glow" />
      <div className="scene-floor" />
      <div className="scene-camera">
        <div className="scene-windows">
          <div className="scene-window scene-editor">
            <WindowBar title="Editor" />
            <div className="scene-editor-main">
              <div className="scene-editor-sidebar"><i /><i /><i /><i /></div>
              <div className="scene-code">
                <i /><i /><i /><i /><i /><i /><i /><i /><i />
              </div>
            </div>
          </div>
          <div className="scene-window scene-terminal">
            <WindowBar title="Terminal" />
            <div className="scene-terminal-lines"><b>›</b><i /><i /><i /></div>
          </div>
          <div className="scene-window scene-browser">
            <WindowBar title="Browser" />
            <div className="scene-browser-main">
              <div className="scene-address"><i /></div>
              <div className="scene-canvas">
                <div className="scene-chart"><i /><i /><i /><i /><i /><i /><i /></div>
                <div className="scene-canvas-notes"><i /><i /><i /></div>
              </div>
              <div className="scene-browser-cards"><i /><i /><i /></div>
            </div>
          </div>
          <div className="scene-dock"><i /><i /><i /><i /><i /></div>
        </div>
      </div>
    </div>
  );
}
