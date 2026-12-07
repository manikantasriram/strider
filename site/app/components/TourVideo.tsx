'use client';

import { useState } from 'react';
import { VIDEO_POSTER, VIDEO_SRC } from '../site';

/** The product tour in a small floating player, bottom right. Shown only once a video is set in site.ts. */
export default function TourVideo() {
  const [open, setOpen] = useState(true);
  if (!VIDEO_SRC || !open) return null;
  return (
    <aside className="pip" aria-label="Strider tour video">
      <video src={VIDEO_SRC} poster={VIDEO_POSTER || undefined} autoPlay muted loop playsInline controls preload="metadata" />
      <div className="pip-bar">
        <span>Strider in 30 seconds</span>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close the tour video">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </aside>
  );
}
