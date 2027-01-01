import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function animateProduct(root: HTMLElement) {
  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const scrub = (trigger: Element) => ({
      trigger, start: 'top 96%', end: 'top 64%', scrub: .32, invalidateOnRefresh: true,
    });
    root.querySelectorAll('.launch-tile, .direct-offer, .versus .card, .key-model, .topics').forEach(el => {
      gsap.from(el, { y: 26, opacity: .65, ease: 'power2.out', scrollTrigger: scrub(el) });
    });
    const grid = root.querySelector('.launch-grid-visual');
    if (grid) gsap.from(grid.children, {
      y: 34, rotationX: -38, transformPerspective: 540, stagger: .08,
      ease: 'power2.out', scrollTrigger: scrub(grid),
    });
    const keys = root.querySelector('.look-samples');
    if (keys) gsap.from(keys.children, {
      scaleY: .25, stagger: { from: 'center', each: .08 }, ease: 'power2.out', scrollTrigger: scrub(keys),
    });
    // Leave the gesture-controlled transform on the icon face alone.
    const mark = root.querySelector('.mark-3d');
    if (mark) {
      const timeline = gsap.timeline({ scrollTrigger: {
        trigger: root, start: 'top top', end: () => innerWidth > 960 ? 'bottom bottom' : '+=480',
        scrub: .5, invalidateOnRefresh: true,
      }});
      timeline.to(mark, { rotation: -7, scale: .92, ease: 'sine.inOut' })
        .to(mark, { rotation: 6, scale: 1, ease: 'sine.inOut' })
        .to(mark, { rotation: 0, scale: .96, ease: 'sine.inOut' });
      gsap.to(mark.querySelectorAll('i'), {
        '--travel': 1, ease: 'sine.inOut', yoyo: true, repeat: 3,
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: .32 },
      });
    }
    const progress = root.querySelector('.reading-progress');
    if (progress) gsap.to(progress, {
      scaleX: 1, ease: 'none', scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: true },
    });
    const resize = new ResizeObserver(() => ScrollTrigger.refresh());
    resize.observe(root);
    return () => resize.disconnect();
  });
  return () => media.revert();
}
