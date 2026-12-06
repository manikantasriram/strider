/* Small layout diagrams, drawn from rectangle lists so they mirror Strider's real layouts. */

type R = [number, number, number, number, ('f' | 'n' | 'g' | 'z')?];

const FILL: Record<string, string> = { f: '#5b9bff', n: '#5d7396', g: 'none', z: 'rgba(91,155,255,0.10)' };

function Boxes({ rects, w = 320, h = 160, screen, label }: { rects: R[]; w?: number; h?: number; screen?: [number, number, number, number]; label: string }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {rects.map(([x, y, rw, rh, k = 'n'], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={rw}
          height={rh}
          rx={5}
          fill={FILL[k]}
          stroke={k === 'f' ? '#f59e0b' : k === 'g' || k === 'z' ? 'rgba(200,215,240,0.55)' : 'none'}
          strokeWidth={k === 'f' ? 2 : 1.2}
          strokeDasharray={k === 'g' || k === 'z' ? '4 4' : undefined}
          opacity={k === 'n' ? 0.9 : 1}
        />
      ))}
      {screen && <rect x={screen[0]} y={screen[1]} width={screen[2]} height={screen[3]} rx={8} fill="none" stroke="#e6ecf6" strokeWidth={1.5} />}
    </svg>
  );
}

export function StripArt() {
  return (
    <Boxes
      label="Windows on a horizontal strip that runs past both edges of the screen"
      screen={[46, 14, 228, 132]}
      rects={[
        [-40, 22, 70, 116],
        [36, 22, 92, 116],
        [134, 22, 128, 116, 'f'],
        [268, 22, 60, 116],
      ]}
    />
  );
}

export function WidthsArt() {
  return (
    <Boxes
      label="One window with the width presets it cycles through"
      screen={[14, 14, 292, 132]}
      rects={[
        [22, 22, 70, 116],
        [98, 22, 96, 116, 'g'],
        [98, 22, 142, 116, 'g'],
        [98, 22, 188, 116, 'g'],
        [98, 22, 142, 116, 'f'],
      ]}
    />
  );
}

export function StacksArt() {
  return (
    <svg viewBox="0 0 320 160" role="img" aria-label="A column with two stacked windows next to a column of tabbed windows">
      <rect x="14" y="14" width="292" height="132" rx="8" fill="none" stroke="#e6ecf6" strokeWidth="1.5" />
      <rect x="22" y="22" width="88" height="116" rx="5" fill="#5d7396" opacity="0.9" />
      <rect x="116" y="22" width="88" height="54" rx="5" fill="#5b9bff" stroke="#f59e0b" strokeWidth="2" />
      <rect x="116" y="84" width="88" height="54" rx="5" fill="#5d7396" opacity="0.9" />
      <rect x="210" y="34" width="88" height="104" rx="5" fill="#5d7396" opacity="0.9" />
      <rect x="210" y="22" width="30" height="10" rx="3" fill="#e6ecf6" />
      <rect x="243" y="22" width="26" height="10" rx="3" fill="#5d7396" />
      <rect x="272" y="22" width="26" height="10" rx="3" fill="#5d7396" />
    </svg>
  );
}

export function BentoArt() {
  return (
    <Boxes
      label="Every window in one grid that exactly fills the screen"
      screen={[14, 14, 292, 132]}
      rects={[
        [22, 22, 92, 56],
        [120, 22, 92, 56, 'f'],
        [218, 22, 80, 56],
        [22, 84, 136, 54],
        [164, 84, 134, 54],
      ]}
    />
  );
}

export function ZonesArt() {
  return (
    <Boxes
      label="A screen split into a wide centre zone with two side zones"
      screen={[14, 14, 292, 132]}
      rects={[
        [22, 22, 66, 116, 'z'],
        [94, 22, 132, 116, 'z'],
        [232, 22, 66, 116, 'z'],
        [26, 26, 58, 108],
        [98, 26, 124, 108, 'f'],
        [236, 26, 58, 108],
      ]}
    />
  );
}

/* ---------- small icons for the compact feature list ---------- */

function Icon({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <svg viewBox="0 0 56 40" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <rect x="0.5" y="0.5" width="55" height="39" rx="7" fill="#1d2b44" />
      {children}
    </svg>
  );
}
const B = '#5b9bff';
const S = '#5d7396';
const L = '#e6ecf6';

export const icons = {
  island: (
    <Icon>
      <rect x="12" y="25" width="32" height="8" rx="4" fill="#2a2a2e" />
      <circle cx="18" cy="29" r="1.8" fill="#8b8b92" />
      <rect x="22" y="27.2" width="9" height="3.6" rx="1.8" fill={L} />
      <circle cx="35" cy="29" r="1.8" fill="#8b8b92" />
      <circle cx="40" cy="29" r="1.8" fill="#8b8b92" opacity=".5" />
      <rect x="10" y="7" width="36" height="14" rx="3" fill={S} />
    </Icon>
  ),
  overview: (
    <Icon>
      {[6, 15, 24, 35, 44].map((x, i) => (
        <rect key={x} x={x} y="13" width={i === 2 ? 10 : 7} height="14" rx="2" fill={i === 2 ? B : S} />
      ))}
    </Icon>
  ),
  search: (
    <Icon>
      <rect x="9" y="9" width="38" height="9" rx="4.5" fill={L} />
      <circle cx="15" cy="13.5" r="2.4" fill="none" stroke="#1d2b44" strokeWidth="1.3" />
      <rect x="9" y="22" width="38" height="5" rx="2" fill={B} />
      <rect x="9" y="29" width="30" height="4" rx="2" fill={S} />
    </Icon>
  ),
  keys: (
    <Icon>
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={8 + i * 10.5} y="12" width="8" height="7" rx="1.5" fill={i === 1 ? B : S} />
      ))}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={13 + i * 10.5} y="22" width="8" height="7" rx="1.5" fill={S} />
      ))}
    </Icon>
  ),
  gestures: (
    <Icon>
      <path d="M12 20h32m0 0-5-5m5 5-5 5" stroke={L} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="12" r="2.4" fill={B} />
      <circle cx="25" cy="10" r="2.4" fill={B} />
      <circle cx="32" cy="12" r="2.4" fill={B} />
    </Icon>
  ),
  attention: (
    <Icon>
      <rect x="10" y="8" width="30" height="24" rx="3" fill={S} />
      <circle cx="42" cy="9" r="4.5" fill="#f59e0b" />
    </Icon>
  ),
  layouts: (
    <Icon>
      <rect x="8" y="8" width="14" height="24" rx="2" fill={S} />
      <rect x="24" y="8" width="14" height="11" rx="2" fill={B} />
      <rect x="24" y="21" width="14" height="11" rx="2" fill={S} />
      <path d="M42 8h7v22l-3.5-3-3.5 3z" fill="#f59e0b" />
    </Icon>
  ),
  rules: (
    <Icon>
      <rect x="8" y="8" width="26" height="24" rx="3" fill={S} />
      <circle cx="41" cy="22" r="7" fill="none" stroke={L} strokeWidth="2" strokeDasharray="3 2.2" />
      <circle cx="41" cy="22" r="2.5" fill={L} />
    </Icon>
  ),
  restore: (
    <Icon>
      <path d="M38 14a11 11 0 1 0 2 8" stroke={L} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M40 8v7h-7" stroke={L} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="22" y="15" width="10" height="11" rx="2" fill={B} />
    </Icon>
  ),
  displays: (
    <Icon>
      <rect x="6" y="9" width="21" height="15" rx="2" fill={S} />
      <rect x="30" y="9" width="21" height="15" rx="2" fill={B} />
      <rect x="13" y="27" width="7" height="2" rx="1" fill={L} />
      <rect x="37" y="27" width="7" height="2" rx="1" fill={L} />
    </Icon>
  ),
  pin: (
    <Icon>
      <rect x="6" y="8" width="10" height="24" rx="2" fill={B} />
      <rect x="19" y="8" width="16" height="24" rx="2" fill={S} opacity=".8" />
      <rect x="38" y="8" width="12" height="24" rx="2" fill={S} opacity=".5" />
    </Icon>
  ),
  focus: (
    <Icon>
      <rect x="6" y="9" width="12" height="22" rx="2" fill={S} opacity=".45" />
      <rect x="21" y="9" width="16" height="22" rx="2" fill={B} stroke="#f59e0b" strokeWidth="1.6" />
      <rect x="40" y="9" width="10" height="22" rx="2" fill={S} opacity=".45" />
    </Icon>
  ),
  floating: (
    <Icon>
      <rect x="6" y="9" width="44" height="22" rx="2" fill={S} opacity=".6" />
      <rect x="18" y="13" width="20" height="14" rx="2" fill={B} />
    </Icon>
  ),
};
