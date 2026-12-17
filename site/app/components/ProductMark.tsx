'use client';

import { useEffect, useRef } from 'react';

export default function ProductMark() {
  const node = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = node.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let x = 0, y = 0, vx = 0, vy = 0, aimX = 0, aimY = 0, last = 0, frame = 0;
    function draw(now: number) {
      const dt = Math.min((now - last) / 1000, .032);
      last = now;
      vx += (235 * (aimX - x) - 22 * vx) * dt;
      vy += (235 * (aimY - y) - 22 * vy) * dt;
      x += vx * dt;
      y += vy * dt;
      el.style.setProperty('--yaw', x + 'deg');
      el.style.setProperty('--pitch', y + 'deg');
      frame = Math.abs(x - aimX) + Math.abs(y - aimY) + Math.abs(vx) + Math.abs(vy) > .015 ? requestAnimationFrame(draw) : 0;
    }
    function aim(a: number, b: number) {
      aimX = a;
      aimY = b;
      if (!frame && !motion.matches) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }
    function move(e: PointerEvent) {
      if (motion.matches || e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      aim(((e.clientX - r.left) / r.width - .5) * 36, (.5 - (e.clientY - r.top) / r.height) * 36);
    }
    const reset = () => aim(0, 0);
    function preference() {
      cancelAnimationFrame(frame);
      frame = x = y = vx = vy = aimX = aimY = 0;
      el.style.removeProperty('--yaw');
      el.style.removeProperty('--pitch');
    }
    motion.addEventListener('change', preference);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', preference);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', reset);
    };
  }, []);
  return <a ref={node} className="mark-3d" href="/release-notes/" aria-label="What’s new in Strider 1.0.0">
    <span aria-hidden="true"><i/><i/><i/></span>
  </a>;
}
