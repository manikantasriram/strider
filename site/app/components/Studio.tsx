'use client';

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, GalleryHorizontal, LayoutGrid, Mountain, NotebookPen, Code2, Pause, Play, RotateCcw } from 'lucide-react';

import './cinema.css';

const layouts = [
  { title: 'Scroll', icon: GalleryHorizontal, help: 'Move along the strip without squeezing the other windows.' },
  { title: 'Quick Pair', icon: Columns2, help: 'Give one app more space or split the screen down the middle.' },
  { title: 'Bento', icon: LayoutGrid, help: 'Bring all three windows into view in a single grid.' },
] as const;
const apps = ['Editor', 'Preview', 'Notes'] as const;
const icons = [Code2, Mountain, NotebookPen];

type CanvasRef = RefObject<HTMLCanvasElement | null>;

function Vista({ canvas }: { canvas: CanvasRef }) {
  return <div className="vista">
    <svg viewBox="0 0 640 380" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="dawn" x2="0" y2="1">
          <stop stopColor="#645bc3"/><stop offset=".35" stopColor="#f29999"/><stop offset=".65" stopColor="#ffcb89"/><stop offset="1" stopColor="#f88761"/>
        </linearGradient>
        <linearGradient id="rock" x2=".8" y2="1"><stop stopColor="#da6177"/><stop offset="1" stopColor="#43367b"/></linearGradient>
        <linearGradient id="lake" x2="0" y2="1"><stop stopColor="#ffc78b"/><stop offset="1" stopColor="#8056a1"/></linearGradient>
      </defs>
      <path fill="url(#dawn)" d="M0 0h640v380H0z"/>
      <circle cx="416" cy="161" r="61" fill="#fff1bf"/>
      <path fill="#ffe8d5" opacity=".42" d="m44 148 92-4 26-6 81 8ZM326 104l58-8 12 2 14-5 69 10ZM484 138l120-7 27 7Z"/>
      <path fill="#c67093" d="M0 194l97-40 49 17 72-44 28 18 22-6 72 65 26-20 22 12 86-55 34 19 30-21 102 53v110H0Z"/>
      <path fill="url(#rock)" d="M0 128l68 28 26-5 83 54 54-15 94 52 57-9 51-36 32 1 89-68 11 7 75-53v187H0Z"/>
      <path fill="#ffab89" opacity=".7" d="M388 232l45-35 32 1 89-68-28 44-40 24 5 8-25-3ZM70 158l24-7 83 54-33-8-14-19Z"/>
      <path fill="#513977" d="M0 165l80 45 38-3 71 36 110 22 129-20 117-45 95-7v126H0Z"/>
      <path fill="url(#lake)" d="M0 262h640v118H0z"/>
      <path fill="#ffdfa9" opacity=".7" d="M240 265h224l-68 3 81 4-116 4 55 2-141 4 60-6-43-2 49-8Z"/>
      <path fill="#302c5d" d="M0 188l140 70 107 17L0 291Zm640 31-146 32-69 21 215 8Z"/>
      <path fill="#161c39" d="M0 231l163 58 274 91H0Zm640 7-139 52-112 50-149 40h400Z"/>
      {Array.from({length:46},(_,i) => {
        const x = i < 23 ? i*10 : 640-(i-23)*10, y=247+Math.min(x,640-x)*.38;
        return <path key={i} d="M0 0l-6 19h3l-6 13h4l-6 15h22L5 32h4L3 19h3Z" fill="#161c39"
          transform={`translate(${x} ${y+9}) scale(${.4+(i*13%9)*.12}) translate(0 -45)`}/>;
      })}
    </svg>
    <canvas ref={canvas} aria-hidden/>
    <div><small>FIELD GUIDE &nbsp; / &nbsp; 01</small><strong>Alpine.</strong></div>
  </div>;
}

function Content({ id, canvas }: { id: number, canvas: CanvasRef }) {
  if (id === 1) return <Vista canvas={canvas} />;
  if (id === 2) return <div className="brief"><small>PROJECT NOTES</small><strong>Field guide</strong>
    <span>✓ &nbsp; Choose a trail</span><span>✓ &nbsp; Design the cover</span><span>○ &nbsp; Publish the story</span>
    <div><i/><i/><i/><i/></div></div>;
  return <div className="source"><small>◈ &nbsp; cover.css</small>
    <pre className="snippet"><b>.alpine</b>{' {\n  display: '}<em>grid</em>{';\n}'}</pre>
    <pre className="sheet"><b>.alpine</b>{' {\n  display: '}<em>grid</em>{';\n  color: '}<em>#ff986b</em>{';\n  gap: '}<em>24px</em>{';\n}\n\n'}<b>.cover</b>{' {\n  inset: '}<em>0</em>{';\n}'}</pre>
  </div>;
}

type View = { mode: number; focus: number; reverse: boolean; width: number };
const home: View = { mode: 0, focus: 1, reverse: false, width: 67 };
const tour = [
  { view: { ...home, focus: 0 }, caption: 'Start with your editor in focus.' },
  { view: home, caption: 'Slide over to check the preview.' },
  { view: { ...home, mode: 1 }, caption: 'Quick Pair puts both apps side by side.' },
  { view: { ...home, mode: 1, width: 33 }, caption: 'Give the editor more room.' },
  { view: { ...home, mode: 1, width: 33, reverse: true }, caption: 'Swap sides without dragging a window.' },
  { view: { ...home, mode: 2 }, caption: 'Bring everything into view with Bento.' },
];
const stepMs = 2000;

export default function Studio() {
  const [view, setView] = useState(home);
  const { mode, focus, reverse, width } = view;
  const [incoming, setIncoming] = useState<number>();
  const [cue, setCue] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const elapsed = useRef(0);
  const progress = useRef<HTMLSpanElement>(null);
  const start = useRef<{ x: number; app?: string } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const box = host.current, layer = canvas.current;
    if (!box || !layer || !('IntersectionObserver' in window) || !('ResizeObserver' in window)) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const network = (navigator as Navigator & { connection?: {saveData?: boolean} }).connection;
    if (network?.saveData) return;
    let stop: (() => void) | undefined, cancelled = false, loading = false;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || loading || stop || reduce.matches) return;
      loading = true;
      try {
        const { mountAlpine } = await import('./alpine');
        if (!cancelled && !reduce.matches) stop = mountAlpine(box, layer);
      } catch { /* The interactive desktop stays usable without WebGL. */ }
      finally { loading = false; }
    });
    function sync() {
      observer.disconnect();
      if (reduce.matches) { stop?.(); stop = undefined; }
      else observer.observe(box!);
    }
    sync();
    reduce.addEventListener('change', sync);
    return () => { cancelled = true; observer.disconnect(); reduce.removeEventListener('change', sync); stop?.(); };
  }, []);

  function apply(next: View) {
    setPlaying(false);
    setCue(null);
    setFinished(false);
    elapsed.current = 0;
    const slide = mode === 0 && next.mode === 0 && next.focus !== focus;
    setIncoming(slide ? 3 - focus - next.focus : undefined);
    setView(next);
  }
  function move(direction: number) {
    apply({ ...view, focus: (focus + direction + 3) % 3 });
  }
  function toggleTour() {
    if (playing) { setPlaying(false); return; }
    const demo = host.current?.parentElement;
    const bounds = demo?.getBoundingClientRect();
    if (demo && bounds && (bounds.bottom > innerHeight || bounds.top < 76)) {
      demo.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    if (cue === null) {
      setFinished(false);
      setIncoming(mode === 0 && focus !== 0 ? 3 - focus : undefined);
      setView(tour[0].view);
      setCue(0);
    }
    setPlaying(true);
  }

  useEffect(() => {
    if (!playing) return;
    let frame = 0, previous = 0, index = Math.floor(elapsed.current / stepMs);
    const tick = (now: number) => {
      if (previous) elapsed.current += now - previous;
      previous = now;
      const next = Math.floor(elapsed.current / stepMs);
      if (next >= tour.length) {
        elapsed.current = 0;
        setPlaying(false);
        setCue(null);
        setFinished(true);
        setIncoming(undefined);
        setView(home);
        return;
      }
      if (next !== index) {
        index = next;
        setCue(next);
        setIncoming(next === 1 ? 2 : undefined);
        setView(tour[next].view);
      }
      if (progress.current) progress.current.style.transform = 'scaleX(' + elapsed.current / (stepMs * tour.length) + ')';
      frame = requestAnimationFrame(tick);
    };
    const visibility = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', visibility);
    // A short viewport may show Play before the windows have scrolled
    // into view. Only a genuine exit should pause a running tour.
    let started = false;
    let arrival: number | undefined;
    function begin() {
      if (started) return;
      started = true;
      window.clearTimeout(arrival);
      frame = requestAnimationFrame(tick);
    }
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) begin();
        else if (started) setPlaying(false);
      }
    }) : null;
    if (observer && host.current) {
      // If the visitor interrupts the scroll, leave the tour ready to resume.
      arrival = window.setTimeout(() => setPlaying(false), 1800);
      observer.observe(host.current);
    } else begin();
    return () => {
      window.clearTimeout(arrival);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [playing]);

  const first = reverse ? 0 : 1, second = reverse ? 1 : 0;
  const message = mode === 0 ? apps[focus] + ' in focus' : mode === 1 ? apps[first] + ' ' + width + '%, ' + apps[second] + ' ' + (100-width) + '%' : 'All three windows visible';
  const shot = mode === 0 ? (focus - 1) * 1.33 : mode === 1 ? (reverse ? -1 : 1) * width / 49 : -.77;
  const TourIcon = playing ? Pause : finished ? RotateCcw : Play;
  const label = playing ? 'Pause' : cue !== null ? 'Resume' : finished ? 'Replay' : '12s tour';
  return <div className="studio" data-fit={mode!==0} data-layout={mode} id="play" aria-label="Interactive window layout preview" role="group"
    onKeyDown={e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape' && playing) setPlaying(false);
      if (mode !== 0 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      move(e.key === 'ArrowLeft' ? -1 : 1);
    }}>
    <div className="studio-actions" role="group" aria-label="Preview layout">
      {layouts.map(({title,icon: Icon},i) => <button key={title} type="button" aria-pressed={mode===i} onClick={()=>apply({ ...view, mode: i })}><Icon aria-hidden size={17}/>{title}</button>)}
      <button type="button" className="play-tour" onClick={toggleTour} aria-label={label === '12s tour' ? 'Play 12s tour' : label+' tour'}>
        <TourIcon size={15} aria-hidden/>{label}
        {cue !== null && <span ref={progress} aria-hidden/>}
      </button>
    </div>
    <div className="studio-stage" data-shot={shot} ref={host} onPointerDown={e => {
      if (mode === 0 && e.isPrimary && e.button === 0) {
        const app = (e.target as Element).closest<HTMLElement>('[data-app]')?.dataset.app;
        start.current = { x: e.clientX, app };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }} onPointerCancel={()=>{start.current=null;}} onPointerUp={e=>{
      if (!start.current || !e.isPrimary) return;
      const { x, app } = start.current;
      const dx = e.clientX - x;
      start.current = null;
      if (mode !== 0) return;
      if (Math.abs(dx) > 38) move(dx < 0 ? 1 : -1);
      else if (app !== undefined && Math.abs(dx) < 8) apply({ ...view, focus: Number(app) });
    }}>
      <div className="planes" aria-hidden>
        {apps.map((name, i) => {
          const diff = (i-focus+4)%3-1, Icon = icons[i];
          const [x,y,w,h,rot,z] = mode === 0
            ? [24 + diff*55.6, diff ? 5.5 : 1, 52, diff ? 89 : 98, -diff*15, diff ? -36 : 0]
            : mode === 1 ? (i === 2 ? [116,8,38,84,-12,-55] : [i===first ? 2 : 4.5+width*.935,3,i===first ? width*.935 : (100-width)*.935,94,0,0])
            : (i === 1 ? [2,3,55,94,0,0] : [59.5,i===0 ? 3 : 52,38.5,45,0,0]);
          return <div key={name} className={'plane plane-'+i} data-app={i} data-enter={incoming === i ? (diff > 0 ? 'right' : 'left') : undefined} data-current={mode===0 ? !diff : i===1} style={{left:x+'%',top:y+'%',width:w+'%',height:h+'%',transform:'translateZ('+z+'px) rotateY('+rot+'deg)', opacity: mode===1 && i===2 ? 0 : 1} as CSSProperties}>
            <div className="frame-bar"><Icon size={15}/>{name}<span>− &nbsp; □ &nbsp; ×</span></div>
            <Content id={i} canvas={canvas}/>
          </div>;
        })}
      </div>
    </div>
    <div className="studio-adjust">
      {mode===0 && <>
        <button type="button" aria-label="Previous window" onClick={()=>move(-1)}><ChevronLeft aria-hidden size={18}/></button>
        <span>{apps[focus]} · {focus+1}/3</span>
        <button type="button" aria-label="Next window" onClick={()=>move(1)}><ChevronRight aria-hidden size={18}/></button>
      </>}
      {mode===1 && <>
        {[67,50,33].map((n,i)=><button type="button" aria-pressed={width===n} onClick={()=>apply({ ...view, width: n })} key={n}>{['2 : 1','1 : 1','1 : 2'][i]}</button>)}
        <button type="button" onClick={()=>apply({ ...view, reverse: !reverse })}><ArrowLeftRight size={15} aria-hidden/> Swap</button>
      </>}
      {mode===2 && <button type="button" onClick={()=>apply(home)}><RotateCcw size={15} aria-hidden/> Back to strip</button>}
    </div>
    <span className="sr-only" role="status">{message}</span>
    <p className="studio-hint">{cue === null ? layouts[mode].help : tour[cue].caption}</p>
  </div>;
}
