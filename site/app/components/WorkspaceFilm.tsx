'use client';

import { useEffect, useRef } from 'react';
import HeroScene from './HeroScene';

export default function WorkspaceFilm({ src, poster }: { src: string; poster?: string }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const pauseWhenHidden = () => { if (document.hidden) player.pause(); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) player.pause();
    });
    observer.observe(player);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
    };
  }, []);

  return (
    <figure className="workspace-reel workspace-film">
      <HeroScene view="editor">
        <video ref={video} poster={poster} controls playsInline preload="none" aria-label="Strider arranging windows on a Windows desktop">
          <source src={src} type="video/mp4" />
          <track src="/media/strider-workspace.vtt" kind="captions" srcLang="en" label="English" />
        </video>
      </HeroScene>
      <figcaption>See Strider open a new window, scroll across, and switch to Bento Grid.</figcaption>
    </figure>
  );
}
