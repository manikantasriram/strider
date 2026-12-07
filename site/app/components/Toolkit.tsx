import { Columns3, Grid2X2, Keyboard } from 'lucide-react';

const features = [
  { icon: Columns3, name: 'Scrolling strip', description: 'Keep your editor wide and your reference apps one shortcut away, even as you open more windows.' },
  { icon: Grid2X2, name: 'Bento Grid and zones', description: 'See everything at once in Bento Grid, or give each app a fixed place with custom snapping zones.' },
  { icon: Keyboard, name: 'Keyboard-first control', description: 'Hold CapsLock and use a second key to focus, move or find a window. Set your own shortcuts in Settings.' },
];

export default function Toolkit() {
  return (
    <section className="band" aria-labelledby="toolkit-title">
      <div className="wrap">
        <div className="section-head">
          <h2 id="toolkit-title">Three ways to arrange your workspace</h2>
          <p className="lede">Switch layouts as your work changes. Strider runs locally on Windows.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
          {features.map(({ icon: Icon, name, description }) => (
            <article key={name} className="card toolkit-card grid content-start gap-3 p-5 lg:p-7">
              <Icon size={27} strokeWidth={1.7} aria-hidden="true" />
              <h3 className="text-xl">{name}</h3>
              <p className="text-[var(--sub)]">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
