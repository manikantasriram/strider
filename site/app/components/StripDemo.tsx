'use client';

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Code2, Globe, Terminal, Mail, CalendarDays, Music2, MessageCircle, Notebook, Folder, Image as Photo } from 'lucide-react';
import './strip-demo.css';

/*
 * A small, faithful model of Strider's strip, running in the browser.
 * Columns sit side by side on a horizontal strip; a column holds one window or a stack (optionally tabbed).
 * Bento arranges every window in one screen-filling grid; Zones snaps windows into fixed areas.
 * Motion is CSS: every window animates its own rect with a spring curve, so a retarget mid-flight just carries on.
 */

type AppKind = 'editor' | 'browser' | 'terminal' | 'notes' | 'mail' | 'calendar' | 'music' | 'chat' | 'files' | 'photos';
type Win = { id: number; app: AppKind };
type Col = { id: number; wins: number[]; active: number; width: number; full: boolean; tabbed: boolean };
type Mode = 'strip' | 'bento' | 'zones';

type State = {
  wins: Record<number, Win>;
  cols: Col[];
  focus: number;
  mode: Mode;
  bento: number; // 0 grid, 1 focus, 2 columns
  zoneLayout: number;
  zones: number[][]; // window ids per zone, top of zone first
  zoneFocus: number;
  cam: number;
  W: number;
  H: number;
  measured: boolean;
  nextId: number;
  say: string;
};

const APPS: { kind: AppKind; name: string }[] = [
  { kind: 'editor', name: 'Editor' },
  { kind: 'browser', name: 'Browser' },
  { kind: 'terminal', name: 'Terminal' },
  { kind: 'mail', name: 'Mail' },
  { kind: 'calendar', name: 'Calendar' },
  { kind: 'music', name: 'Music' },
  { kind: 'chat', name: 'Chat' },
  { kind: 'notes', name: 'Notes' },
  { kind: 'files', name: 'Files' },
  { kind: 'photos', name: 'Photos' },
];
const glyphs = {
  editor: [Code2, '#176ddd'], browser: [Globe, '#008575'], terminal: [Terminal, '#283449'],
  mail: [Mail, '#026ab6'], calendar: [CalendarDays, '#c94445'], music: [Music2, '#bc336d'],
  chat: [MessageCircle, '#6854c9'], notes: [Notebook, '#af5d09'], files: [Folder, '#ad6903'], photos: [Photo, '#087f98'],
} as const;
function AppIcon({ kind }: { kind: AppKind }) {
  const [Icon, color] = glyphs[kind];
  return <span className="appicon" style={{ backgroundColor: color }}><Icon size={16} aria-hidden /></span>;
}
const appName = (k: AppKind) => APPS.find((a) => a.kind === k)!.name;

type ZoneRect = { x: number; y: number; w: number; h: number };
const ZONE_LAYOUTS: { name: string; zones: ZoneRect[] }[] = [
  { name: 'Priority', zones: [{ x: 0, y: 0, w: 0.25, h: 1 }, { x: 0.25, y: 0, w: 0.5, h: 1 }, { x: 0.75, y: 0, w: 0.25, h: 1 }] },
  { name: 'Main and side', zones: [{ x: 0, y: 0, w: 0.66, h: 1 }, { x: 0.66, y: 0, w: 0.34, h: 1 }] },
  { name: 'Three columns', zones: [0, 1, 2].map((i) => ({ x: i / 3, y: 0, w: 1 / 3, h: 1 })) },
  { name: 'Grid', zones: [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }] },
];
const BENTO_NAMES = ['Grid', 'Focus', 'Columns'];

const presetsFor = (W: number) => (W < 640 ? [0.5, 0.66, 0.85] : [0.25, 0.33, 0.5, 0.66, 0.75]);
const gapFor = (W: number) => Math.round(Math.min(12, Math.max(6, W * 0.01)));
const ISLAND = 30; // space kept for the dot island at the bottom of the desktop

function initial(W = 1200, H = 600, measured = false): State {
  const narrow = W < 640;
  const wins: Record<number, Win> = {};
  const kinds: AppKind[] = ['editor', 'browser', 'terminal', 'mail', 'calendar', 'music', 'chat'];
  kinds.forEach((k, i) => (wins[i + 1] = { id: i + 1, app: k }));
  const w = (d: number, n: number) => (narrow ? n : d);
  const cols: Col[] = [
    { id: 1, wins: [1], active: 0, width: w(0.33, 0.66), full: false, tabbed: false },
    { id: 2, wins: [2], active: 0, width: w(0.5, 0.85), full: false, tabbed: false },
    { id: 3, wins: [3], active: 0, width: w(0.33, 0.66), full: false, tabbed: false },
    { id: 4, wins: [4, 5], active: 0, width: w(0.33, 0.66), full: false, tabbed: false },
    { id: 5, wins: [6], active: 0, width: w(0.25, 0.5), full: false, tabbed: false },
    { id: 6, wins: [7], active: 0, width: w(0.5, 0.85), full: false, tabbed: false },
  ];
  const s: State = { wins, cols, focus: 1, mode: 'strip', bento: 0, zoneLayout: 0, zones: [], zoneFocus: 0, cam: 0, W, H, measured, nextId: 100, say: '' };
  return { ...s, cam: visibleCam(s, 0) };
}

/* ---------- geometry ---------- */

function colWidths(s: State) {
  const g = gapFor(s.W);
  return s.cols.map((c) => (c.full ? s.W - 2 * g : Math.max(64, Math.round(c.width * (s.W - g) - g))));
}
function colXs(s: State) {
  const g = gapFor(s.W);
  const ws = colWidths(s);
  const xs: number[] = [];
  let x = g;
  for (const w of ws) {
    xs.push(x);
    x += w + g;
  }
  return { xs, ws, total: x };
}
/** Nearest-edge alignment: move the camera only as far as needed to show the focused column. */
function visibleCam(s: State, cam: number) {
  if (!s.cols.length) return 0;
  const g = gapFor(s.W);
  const { xs, ws } = colXs(s);
  const l = xs[s.focus] - g;
  const r = xs[s.focus] + ws[s.focus] + g;
  if (r - l >= s.W) return l;
  if (l < cam) return l;
  if (r > cam + s.W) return r - s.W;
  return cam;
}
function clampCam(s: State, cam: number) {
  const { total } = colXs(s);
  return Math.max(-s.W * 0.35, Math.min(cam, Math.max(0, total - s.W) + s.W * 0.35));
}

type Rect = { x: number; y: number; w: number; h: number; z: number; shown: boolean; tabbar?: boolean };

function layoutRects(s: State): Record<number, Rect> {
  const g = gapFor(s.W);
  const top = g;
  const availH = s.H - top - ISLAND;
  const out: Record<number, Rect> = {};
  const order = s.cols.flatMap((c) => c.wins);

  if (s.mode === 'strip') {
    const { xs, ws } = colXs(s);
    s.cols.forEach((c, ci) => {
      const x = xs[ci] - s.cam;
      if (c.tabbed && c.wins.length > 1) {
        c.wins.forEach((id, ti) => {
          out[id] = { x, y: top, w: ws[ci], h: availH, z: ti === c.active ? 2 : 1, shown: ti === c.active, tabbar: true };
        });
      } else {
        const n = c.wins.length;
        const h = (availH - (n - 1) * g) / n;
        c.wins.forEach((id, ti) => (out[id] = { x, y: top + ti * (h + g), w: ws[ci], h, z: 1, shown: true }));
      }
    });
    return out;
  }

  const W = s.W - 2 * g;
  const H = availH;
  const place = (id: number, fx: number, fy: number, fw: number, fh: number, shown = true, z = 1) => {
    out[id] = { x: g + fx * W + g / 2, y: top + fy * H + g / 2, w: fw * W - g, h: fh * H - g, z, shown };
  };

  if (s.mode === 'bento') {
    const n = order.length;
    const focusedId = currentWin(s);
    if (s.bento === 2 || n <= 2) {
      order.forEach((id, i) => place(id, i / n, 0, 1 / n, 1));
    } else if (s.bento === 1) {
      const rest = order.filter((id) => id !== focusedId);
      place(focusedId!, 0, 0, 0.6, 1);
      const cols = rest.length > 3 ? 2 : 1;
      const rows = Math.ceil(rest.length / cols);
      rest.forEach((id, i) => {
        const r = Math.floor(i / cols);
        const inRow = r === rows - 1 ? rest.length - r * cols : cols;
        const c = i - r * cols;
        place(id, 0.6 + (c * 0.4) / inRow, r / rows, 0.4 / inRow, 1 / rows);
      });
    } else {
      const cols = Math.max(1, Math.round(Math.sqrt(n * (s.W / Math.max(1, H)) * 0.6)));
      const rows = Math.ceil(n / cols);
      order.forEach((id, i) => {
        const r = Math.floor(i / cols);
        const inRow = r === rows - 1 ? n - r * cols : cols;
        const c = i - r * cols;
        place(id, c / inRow, r / rows, 1 / inRow, 1 / rows);
      });
    }
    return out;
  }

  // zones
  const layout = ZONE_LAYOUTS[s.zoneLayout].zones;
  s.zones.forEach((ids, zi) => {
    const z = layout[zi];
    ids.forEach((id, k) => place(id, z.x, z.y, z.w, z.h, k === 0, k === 0 ? 2 : 1));
  });
  return out;
}

function currentWin(s: State): number | undefined {
  if (s.mode === 'zones') return s.zones[s.zoneFocus]?.[0];
  const c = s.cols[s.focus];
  return c?.wins[c.active];
}

function assignZones(s: State, layoutIdx: number): number[][] {
  const layout = ZONE_LAYOUTS[layoutIdx].zones;
  const n = layout.length;
  const zones: number[][] = Array.from({ length: n }, () => []);
  const order = s.cols.flatMap((c) => c.wins);
  const focused = currentWin(s);
  // The focused window takes the biggest zone; the rest join the emptiest zone, in strip order.
  const big = layout.reduce((b, z, i, a) => (z.w * z.h > a[b].w * a[b].h ? i : b), 0);
  if (focused) zones[big].push(focused);
  for (const id of order) {
    if (id === focused) continue;
    let best = 0;
    for (let i = 1; i < n; i++) if (zones[i].length < zones[best].length) best = i;
    zones[best].push(id);
  }
  return zones;
}

/* ---------- actions ---------- */

export type Cmd =
  | 'focusLeft' | 'focusRight' | 'focusUp' | 'focusDown' | 'first' | 'last'
  | 'moveLeft' | 'moveRight' | 'moveUp' | 'moveDown'
  | 'widthNext' | 'widthPrev' | 'full' | 'centre'
  | 'stackLeft' | 'stackRight' | 'popRight' | 'tabs'
  | 'bento' | 'popAll' | 'zones' | 'nextZones' | 'escape'
  | 'open' | 'close';

type Action =
  | { t: 'size'; W: number; H: number }
  | { t: 'cmd'; c: Cmd }
  | { t: 'focusCol'; i: number }
  | { t: 'focusWin'; id: number }
  | { t: 'pan'; cam: number }
  | { t: 'snap'; cam: number }
  | { t: 'reset' };

const pct = (c: Col) => (c.full ? '100%' : `${Math.round(c.width * 100)}%`);

function describe(s: State): string {
  const id = currentWin(s);
  if (!id) return 'The strip is empty. Open a window to start again.';
  const name = appName(s.wins[id].app);
  if (s.mode === 'bento') return `Bento ${BENTO_NAMES[s.bento].toLowerCase()}: ${name} focused.`;
  if (s.mode === 'zones') {
    const z = s.zones[s.zoneFocus];
    return `${ZONE_LAYOUTS[s.zoneLayout].name} zones: ${name} focused${z.length > 1 ? `, 1 of ${z.length} in this zone` : ''}.`;
  }
  const c = s.cols[s.focus];
  const stack = c.wins.length > 1 ? (c.tabbed ? `, tab ${c.active + 1} of ${c.wins.length}` : `, ${c.active + 1} of ${c.wins.length} in a stack`) : '';
  return `${name} focused, ${pct(c)} wide${stack}.`;
}

const withCam = (s: State): State => ({ ...s, cam: visibleCam(s, s.cam) });

function enterZones(s: State, layout: number): State {
  const z = assignZones(s, layout);
  const cur = currentWin(s);
  return { ...s, mode: 'zones', zoneLayout: layout, zones: z, zoneFocus: Math.max(0, z.findIndex((x) => x[0] === cur)) };
}

function run(s: State, c: Cmd): State {
  const cols = s.cols.map((x) => ({ ...x, wins: [...x.wins] }));
  const f = s.focus;
  const col = cols[f];
  const presets = presetsFor(s.W);

  if (s.mode === 'zones') {
    const zones = s.zones.map((z) => [...z]);
    const zf = s.zoneFocus;
    const n = zones.length;
    switch (c) {
      case 'focusLeft':
        return { ...s, zoneFocus: Math.max(0, zf - 1) };
      case 'focusRight':
        return { ...s, zoneFocus: Math.min(n - 1, zf + 1) };
      case 'focusUp':
      case 'focusDown': {
        const z = zones[zf];
        if (z.length > 1) {
          if (c === 'focusDown') z.push(z.shift()!);
          else z.unshift(z.pop()!);
        }
        return { ...s, zones };
      }
      case 'moveLeft':
      case 'moveRight': {
        const to = c === 'moveLeft' ? zf - 1 : zf + 1;
        if (to < 0 || to >= n || !zones[zf].length) return s;
        zones[to].unshift(zones[zf].shift()!);
        return { ...s, zones, zoneFocus: to };
      }
      case 'nextZones':
        return enterZones(s, (s.zoneLayout + 1) % ZONE_LAYOUTS.length);
      case 'zones':
      case 'escape':
      case 'popAll': {
        const id = currentWin(s);
        const fi = s.cols.findIndex((x) => x.wins.includes(id!));
        if (fi >= 0) cols[fi].active = cols[fi].wins.indexOf(id!);
        return withCam({ ...s, cols, mode: 'strip', focus: Math.max(0, fi) });
      }
      case 'bento': {
        const id = currentWin(s);
        const fi = s.cols.findIndex((x) => x.wins.includes(id!));
        if (fi >= 0) cols[fi].active = cols[fi].wins.indexOf(id!);
        return { ...s, cols, mode: 'bento', bento: 0, focus: Math.max(0, fi) };
      }
      default:
        return s; // the remaining commands only apply to the strip
    }
  }

  if (s.mode === 'bento') {
    const order = cols.flatMap((x) => x.wins);
    const idx = order.indexOf(currentWin(s)!);
    const focusId = (id: number): State => {
      const ci = cols.findIndex((x) => x.wins.includes(id));
      cols[ci].active = cols[ci].wins.indexOf(id);
      return { ...s, cols, focus: ci };
    };
    switch (c) {
      case 'bento':
        return { ...s, bento: (s.bento + 1) % 3 };
      case 'focusLeft':
      case 'focusUp':
        return idx > 0 ? focusId(order[idx - 1]) : s;
      case 'focusRight':
      case 'focusDown':
        return idx < order.length - 1 ? focusId(order[idx + 1]) : s;
      case 'escape':
        return withCam({ ...s, mode: 'strip' });
      case 'zones':
      case 'nextZones':
        return enterZones(s, s.zoneLayout);
      case 'popAll':
        break; // handled by the strip version below
      default:
        return s;
    }
  }

  switch (c) {
    case 'focusLeft':
      return withCam({ ...s, focus: Math.max(0, f - 1) });
    case 'focusRight':
      return withCam({ ...s, focus: Math.min(cols.length - 1, f + 1) });
    case 'first':
      return withCam({ ...s, focus: 0 });
    case 'last':
      return withCam({ ...s, focus: Math.max(0, cols.length - 1) });
    case 'focusUp':
    case 'focusDown': {
      if (!col || col.wins.length < 2) return s;
      col.active = Math.max(0, Math.min(col.wins.length - 1, col.active + (c === 'focusUp' ? -1 : 1)));
      return { ...s, cols };
    }
    case 'moveLeft':
    case 'moveRight': {
      const to = c === 'moveLeft' ? f - 1 : f + 1;
      if (to < 0 || to >= cols.length) return s;
      [cols[f], cols[to]] = [cols[to], cols[f]];
      return withCam({ ...s, cols, focus: to });
    }
    case 'moveUp':
    case 'moveDown': {
      if (!col || col.wins.length < 2) return s;
      const to = col.active + (c === 'moveUp' ? -1 : 1);
      if (to < 0 || to >= col.wins.length) return s;
      [col.wins[col.active], col.wins[to]] = [col.wins[to], col.wins[col.active]];
      col.active = to;
      return { ...s, cols };
    }
    case 'widthNext':
    case 'widthPrev': {
      if (!col) return s;
      const fwd = c === 'widthNext';
      let i = presets.findIndex((p) => Math.abs(p - col.width) < 0.01);
      if (i < 0) {
        const above = presets.findIndex((p) => p > col.width);
        i = above < 0 ? presets.length : above;
        i = fwd ? i - 1 : i;
      }
      i = fwd ? (i + 1) % presets.length : (i - 1 + presets.length) % presets.length;
      col.width = presets[i];
      col.full = false;
      return withCam({ ...s, cols });
    }
    case 'full': {
      if (!col) return s;
      col.full = !col.full;
      return withCam({ ...s, cols });
    }
    case 'centre': {
      if (!col) return s;
      const { xs, ws } = colXs(s);
      return { ...s, cam: xs[f] + ws[f] / 2 - s.W / 2 };
    }
    case 'stackLeft':
    case 'stackRight': {
      const to = c === 'stackLeft' ? f - 1 : f + 1;
      if (!col || to < 0 || to >= cols.length) return s;
      const id = col.wins.splice(col.active, 1)[0];
      col.active = Math.max(0, Math.min(col.active, col.wins.length - 1));
      if (col.wins.length < 2) col.tabbed = false;
      cols[to].wins.push(id);
      cols[to].active = cols[to].wins.length - 1;
      let focus = to;
      if (!col.wins.length) {
        cols.splice(f, 1);
        if (to > f) focus = to - 1;
      }
      return withCam({ ...s, cols, focus });
    }
    case 'popRight': {
      if (!col || col.wins.length < 2) return s;
      const id = col.wins.splice(col.active, 1)[0];
      col.active = Math.min(col.active, col.wins.length - 1);
      if (col.wins.length < 2) col.tabbed = false;
      cols.splice(f + 1, 0, { id: s.nextId, wins: [id], active: 0, width: col.width, full: false, tabbed: false });
      return withCam({ ...s, cols, focus: f + 1, nextId: s.nextId + 1 });
    }
    case 'tabs': {
      if (!col || col.wins.length < 2) return s;
      col.tabbed = !col.tabbed;
      return { ...s, cols };
    }
    case 'bento':
      return cols.length ? { ...s, mode: 'bento', bento: 0 } : s;
    case 'zones':
    case 'nextZones':
      return cols.length ? enterZones(s, s.zoneLayout) : s;
    case 'popAll': {
      const cur = currentWin(s);
      const flat: Col[] = [];
      let nextId = s.nextId;
      for (const x of cols) for (const id of x.wins) flat.push({ id: nextId++, wins: [id], active: 0, width: x.width, full: false, tabbed: false });
      const focus = Math.max(0, flat.findIndex((x) => x.wins[0] === cur));
      return withCam({ ...s, mode: 'strip', cols: flat, focus, nextId });
    }
    case 'escape':
      return s;
    case 'open': {
      const used = new Set(Object.values(s.wins).map((w) => w.app));
      const kind = (APPS.find((a) => !used.has(a.kind)) ?? APPS[s.nextId % APPS.length]).kind;
      const id = s.nextId;
      const wins = { ...s.wins, [id]: { id, app: kind } };
      const at = cols.length ? f + 1 : 0;
      cols.splice(at, 0, { id: id + 1, wins: [id], active: 0, width: presets[Math.min(2, presets.length - 1)], full: false, tabbed: false });
      return withCam({ ...s, wins, cols, focus: at, nextId: id + 2 });
    }
    case 'close': {
      if (!col) return s;
      const id = col.wins.splice(col.active, 1)[0];
      const wins = { ...s.wins };
      delete wins[id];
      col.active = Math.max(0, Math.min(col.active, col.wins.length - 1));
      if (col.wins.length < 2) col.tabbed = false;
      let focus = f;
      if (!col.wins.length) {
        cols.splice(f, 1);
        focus = Math.max(0, Math.min(f, cols.length - 1));
      }
      return withCam({ ...s, wins, cols, focus });
    }
  }
  return s;
}

function reducer(s: State, a: Action): State {
  let n: State;
  switch (a.t) {
    case 'size': {
      if (a.W === s.W && a.H === s.H && s.measured) return s;
      // First real measurement: lay the strip out again for this screen size.
      return s.measured ? withCam({ ...s, W: a.W, H: a.H }) : initial(a.W, a.H, true);
    }
    case 'reset':
      n = initial(s.W, s.H, true);
      return { ...n, say: 'Demo reset. ' + describe(n) };
    case 'cmd':
      n = run(s, a.c);
      break;
    case 'focusCol':
      if (a.i < 0 || a.i >= s.cols.length) return s;
      n = withCam({ ...s, focus: a.i });
      break;
    case 'focusWin': {
      if (s.mode === 'zones') {
        const zi = s.zones.findIndex((z) => z.includes(a.id));
        if (zi < 0) return s;
        const zones = s.zones.map((z, i) => (i === zi ? [a.id, ...z.filter((x) => x !== a.id)] : z));
        n = { ...s, zones, zoneFocus: zi };
        break;
      }
      const ci = s.cols.findIndex((c) => c.wins.includes(a.id));
      if (ci < 0) return s;
      const cols = s.cols.map((c, i) => (i === ci ? { ...c, active: c.wins.indexOf(a.id) } : c));
      n = s.mode === 'strip' ? withCam({ ...s, cols, focus: ci }) : { ...s, cols, focus: ci };
      break;
    }
    case 'pan':
      return { ...s, cam: clampCam(s, a.cam) };
    case 'snap': {
      const cam = clampCam(s, a.cam);
      const { xs, ws } = colXs(s);
      const mid = cam + s.W / 2;
      let best = 0;
      xs.forEach((x, i) => {
        if (Math.abs(x + ws[i] / 2 - mid) < Math.abs(xs[best] + ws[best] / 2 - mid)) best = i;
      });
      n = { ...s, focus: best, cam };
      n = { ...n, cam: visibleCam(n, cam) };
      break;
    }
  }
  return { ...n, say: describe(n) };
}

/* ---------- springs ---------- */

// A slightly under-damped spring sampled into a CSS linear() easing: about 2% overshoot, settled by the end.
function springEasing(points = 48, zeta = 0.78, settle = 6.2) {
  const wn = settle / zeta;
  const wd = wn * Math.sqrt(1 - zeta * zeta);
  const out: string[] = [];
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    const v = i === points ? 1 : 1 - Math.exp(-zeta * wn * t) * (Math.cos(wd * t) + ((zeta * wn) / wd) * Math.sin(wd * t));
    out.push(v.toFixed(4));
  }
  return `linear(${out.join(', ')})`;
}
const SPRING = springEasing();

/* ---------- keyboard ---------- */

function keyToCmd(e: React.KeyboardEvent): Cmd | number | null {
  const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
  const chord = e.ctrlKey && e.altKey && !e.metaKey;
  if (!plain && !chord) return null;
  const sh = e.shiftKey;
  switch (e.code) {
    case 'ArrowLeft': return sh ? 'moveLeft' : 'focusLeft';
    case 'ArrowRight': return sh ? 'moveRight' : 'focusRight';
    case 'ArrowUp': return sh ? 'moveUp' : 'focusUp';
    case 'ArrowDown': return sh ? 'moveDown' : 'focusDown';
    case 'Home': return 'first';
    case 'End': return 'last';
    case 'KeyR': return sh ? 'widthPrev' : 'widthNext';
    case 'KeyF': return sh ? null : 'full';
    case 'KeyC': return sh ? null : 'centre';
    case 'BracketLeft': return sh ? null : 'stackLeft';
    case 'BracketRight': return sh ? 'popRight' : 'stackRight';
    case 'KeyT': return sh ? 'tabs' : null;
    case 'KeyB': return sh ? 'popAll' : 'bento';
    case 'KeyZ': return sh ? 'nextZones' : 'zones';
    case 'Escape': return plain ? 'escape' : null;
  }
  if (/^Digit[1-9]$/.test(e.code) && !sh) return Number(e.code.slice(5)) - 1;
  return null;
}

/* ---------- component ---------- */

const TOOLS: { group: string; items: { c: Cmd; label: string; keys: string }[] }[] = [
  {
    group: 'Move around',
    items: [
      { c: 'focusLeft', label: 'Focus left', keys: '←' },
      { c: 'focusRight', label: 'Focus right', keys: '→' },
      { c: 'moveLeft', label: 'Move left', keys: 'Shift ←' },
      { c: 'moveRight', label: 'Move right', keys: 'Shift →' },
    ],
  },
  {
    group: 'Widths',
    items: [
      { c: 'widthNext', label: 'Cycle width', keys: 'R' },
      { c: 'full', label: 'Full width', keys: 'F' },
      { c: 'centre', label: 'Centre', keys: 'C' },
    ],
  },
  {
    group: 'Stacks',
    items: [
      { c: 'stackLeft', label: 'Stack left', keys: '[' },
      { c: 'stackRight', label: 'Stack right', keys: ']' },
      { c: 'popRight', label: 'Pop out', keys: 'Shift ]' },
      { c: 'tabs', label: 'Tabs', keys: 'Shift T' },
    ],
  },
  {
    group: 'Layouts',
    items: [
      { c: 'bento', label: 'Bento', keys: 'B' },
      { c: 'zones', label: 'Zones', keys: 'Z' },
      { c: 'nextZones', label: 'Next zones', keys: 'Shift Z' },
      { c: 'popAll', label: 'Pop out all', keys: 'Shift B' },
    ],
  },
  {
    group: 'Windows',
    items: [
      { c: 'open', label: 'Open a window', keys: '' },
      { c: 'close', label: 'Close window', keys: '' },
    ],
  },
];

const KEY_NAMES: Record<string, string> = { '←': 'ArrowLeft', '→': 'ArrowRight', '[': 'BracketLeft', ']': 'BracketRight' };
const ariaKeys = (keys: string) =>
  'Control+Alt+' + keys.split(' ').map((k) => KEY_NAMES[k] ?? k).join('+');

type Ptr = { kind: 'pan' | 'reorder' | 'maybe'; x: number; startCam: number; id?: number; moved: boolean; hist: { x: number; t: number }[] };

export default function StripDemo() {
  const [s, dispatch] = useReducer(reducer, undefined, () => initial());
  const stageRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false); // while panning or dragging, windows follow the pointer without easing
  const camRef = useRef(s.cam);
  const [drag, setDrag] = useState<{ id: number; dx: number } | null>(null);
  const [hasFocus, setHasFocus] = useState(false);
  const ptr = useRef<Ptr | null>(null);
  const [settled, setSettled] = useState(false); // false until the first measured layout has painted, so windows don't fly in from server positions

  useEffect(() => {
    if (!s.measured || settled) return;
    const id = window.setTimeout(() => setSettled(true), 60);
    return () => window.clearTimeout(id);
  }, [s.measured, settled]);

  useEffect(() => {
    camRef.current = s.cam;
  }, [s.cam]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => dispatch({ t: 'size', W: el.clientWidth, H: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wheel and touchpad: a sideways swipe always pans; a vertical wheel pans with Shift or Ctrl+Alt held.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || s.mode !== 'strip') return;
    let timer: number | undefined;
    const onWheel = (e: WheelEvent) => {
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const chord = e.shiftKey || (e.ctrlKey && e.altKey);
      if (!horizontal && !chord) return;
      e.preventDefault();
      const d = horizontal ? e.deltaX : e.deltaY || e.deltaX;
      const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1;
      setLive(true);
      camRef.current += d * scale;
      dispatch({ t: 'pan', cam: camRef.current });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setLive(false);
        dispatch({ t: 'snap', cam: camRef.current });
      }, 140);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(timer);
    };
  }, [s.mode]);

  // Pointer: drag a title bar with the mouse to reorder; drag with touch or pen, or drag the empty desktop, to pan.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    const bar = target.closest<HTMLElement>('[data-titlebar]');
    const winEl = target.closest<HTMLElement>('[data-win]');
    if (target.closest('.dot')) return;
    if (e.pointerType === 'mouse' && bar && s.mode === 'strip') {
      ptr.current = { kind: 'reorder', x: e.clientX, startCam: s.cam, id: Number(bar.dataset.titlebar), moved: false, hist: [] };
    } else if (e.pointerType !== 'mouse' || !winEl) {
      ptr.current = { kind: 'maybe', x: e.clientX, startCam: s.cam, moved: false, hist: [{ x: e.clientX, t: e.timeStamp }] };
    }
    // Pointer capture starts only once the pointer really moves, so a plain tap still clicks the window under it.
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = ptr.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    if (!p.moved && Math.abs(dx) < 6) return;
    if (!p.moved) {
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* the pointer already ended; the drag simply finishes without capture */
      }
    }
    p.moved = true;
    if (p.kind === 'reorder') {
      setLive(true);
      const ci = s.cols.findIndex((c) => c.wins.includes(p.id!));
      const ws = colWidths(s);
      const g = gapFor(s.W);
      if (dx > 0 && ci < s.cols.length - 1 && dx > (ws[ci + 1] + g) / 2) {
        dispatch({ t: 'focusWin', id: p.id! });
        dispatch({ t: 'cmd', c: 'moveRight' });
        p.x += ws[ci + 1] + g;
      } else if (dx < 0 && ci > 0 && -dx > (ws[ci - 1] + g) / 2) {
        dispatch({ t: 'focusWin', id: p.id! });
        dispatch({ t: 'cmd', c: 'moveLeft' });
        p.x -= ws[ci - 1] + g;
      }
      setDrag({ id: p.id!, dx: e.clientX - p.x });
      return;
    }
    if (s.mode !== 'strip') return;
    p.kind = 'pan';
    setLive(true);
    p.hist.push({ x: e.clientX, t: e.timeStamp });
    if (p.hist.length > 6) p.hist.shift();
    dispatch({ t: 'pan', cam: p.startCam - (e.clientX - p.x) });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = ptr.current;
    ptr.current = null;
    if (!p) return;
    if (p.kind === 'reorder') {
      setDrag(null);
      setLive(false);
      if (p.moved) dispatch({ t: 'focusWin', id: p.id! });
      return;
    }
    if (p.kind === 'pan' && p.moved) {
      setLive(false);
      const a = p.hist[0];
      const b = p.hist[p.hist.length - 1];
      const v = a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; // px per ms
      dispatch({ t: 'snap', cam: p.startCam - (e.clientX - p.x) - v * 220 });
    }
  };

  const cmd = useCallback((c: Cmd) => dispatch({ t: 'cmd', c }), []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = keyToCmd(e);
    if (k === null) return;
    e.preventDefault();
    if (typeof k === 'number') {
      if (s.mode === 'strip') dispatch({ t: 'focusCol', i: k });
    } else cmd(k);
  };

  const rects = layoutRects(s);
  const cur = currentWin(s);
  const order = Object.keys(s.wins).map(Number);
  const { xs, ws } = colXs(s);
  const g = gapFor(s.W);
  const zoneH = s.H - g - ISLAND;

  return (
    <div className="demo" style={{ ['--spring' as string]: SPRING }}>
      <div className="demo-start">
        <strong><i aria-hidden/>Live demo</strong>
        <div>
          <button type="button" onClick={() => cmd('focusLeft')} aria-label="Previous window">←</button>
          <button type="button" onClick={() => cmd('focusRight')} aria-label="Next window">→</button>
          <button type="button" onClick={() => cmd('open')} aria-label="Open another window">+ Window</button>
          <button type="button" onClick={() => cmd(s.mode === 'bento' ? 'escape' : 'bento')} aria-pressed={s.mode === 'bento'}>{s.mode === 'bento' ? 'Strip' : 'Grid'}</button>
        </div>
      </div>
      <div
        ref={stageRef}
        className={`stage${s.measured ? ' ready' : ''}${live || !settled ? ' live' : ''}`}
        tabIndex={0}
        role="application"
        aria-roledescription="interactive demo"
        aria-label="Strider demo desktop"
        aria-describedby="demo-help demo-status"
        onKeyDown={onKeyDown}
        onFocus={() => setHasFocus(true)}
        onBlur={() => setHasFocus(false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {s.mode === 'zones' &&
          ZONE_LAYOUTS[s.zoneLayout].zones.map((z, i) => (
            <div
              key={`${s.zoneLayout}-${i}`}
              className="zone"
              aria-hidden
              style={{ left: g + z.x * (s.W - 2 * g), top: g + z.y * zoneH, width: z.w * (s.W - 2 * g), height: z.h * zoneH }}
            />
          ))}

        {order.map((id) => {
          const r = rects[id];
          if (!r) return null;
          const w = s.wins[id];
          const focused = id === cur;
          const dragging = drag?.id === id;
          const col = s.cols.find((c) => c.wins.includes(id));
          const tabs = r.tabbar && col ? col.wins : null;
          return (
            <div
              key={id}
              data-win={id}
              className={`win app-${w.app}${focused ? ' focused' : ''}${r.shown ? '' : ' behind'}${dragging ? ' dragging' : ''}`}
              style={{
                transform: `translate3d(${Math.round(r.x + (dragging ? drag!.dx : 0))}px, ${Math.round(r.y)}px, 0)`,
                width: Math.round(r.w),
                height: Math.round(r.h),
                zIndex: dragging ? 9 : focused ? 5 + r.z : r.z,
              }}
              onClick={() => dispatch({ t: 'focusWin', id })}
              aria-hidden
            >
              {tabs ? (
                <div className="tabbar">
                  {tabs.map((t, ti) => (
                    <span key={t} className={ti === col!.active ? 'on' : ''}>
                      {appName(s.wins[t].app)}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="titlebar" data-titlebar={id}>
                <AppIcon kind={w.app} />
                <span className="title">{appName(w.app)}</span>
                <span className="caps">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <AppBody kind={w.app} />
            </div>
          );
        })}

        {!s.cols.length && <p className="empty">Every window is closed. Choose “Open a window” to start a new strip.</p>}

        <div className="island" aria-hidden>
          {s.mode === 'strip' &&
            s.cols.map((c, i) => {
              const visible = xs[i] + ws[i] > s.cam + g && xs[i] < s.cam + s.W - g;
              return (
                <span
                  key={c.id}
                  className={`dot${i === s.focus ? ' on' : ''}${visible ? '' : ' off'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({ t: 'focusCol', i });
                  }}
                />
              );
            })}
          {s.mode !== 'strip' && <span className="mode">{s.mode === 'bento' ? `Bento: ${BENTO_NAMES[s.bento]}` : `Zones: ${ZONE_LAYOUTS[s.zoneLayout].name}`}</span>}
        </div>

        <span className={`hint${hasFocus ? ' gone' : ''}`} aria-hidden>
          Click here, then try the arrow keys
        </span>
      </div>

      <div className="demo-switcher" role="group" aria-label="Switch demo window">
        {s.cols.flatMap(col => col.wins).map(id => {
          const app = s.wins[id].app;
          return <button type="button" key={id} aria-label={'Show ' + appName(app)} title={appName(app)}
            aria-pressed={cur === id} onClick={() => dispatch({ t: 'focusWin', id })}>
            <AppIcon kind={app} />
          </button>;
        })}
      </div>

      <p id="demo-help" className="sr-only">
        Use the left and right arrow keys to move between windows, Shift with an arrow to move a window, R to cycle its width, F for full width,
        C to centre it, the square brackets to stack, B for bento and Z for zones. Ctrl+Alt with the same keys works too, just like in Strider.
      </p>
      <p id="demo-status" className="status" aria-live="polite">
        {s.say || 'Pick an app above, drag a title bar to reorder, or swipe across the desktop.'}
      </p>

      <details className="more-tools">
      <summary>More controls and shortcuts</summary>
      <div className="tools" role="group" aria-label="Demo controls">
        {TOOLS.map((grp) => (
          <div className="tgroup" key={grp.group} role="group" aria-label={grp.group}>
            <span className="tlabel">{grp.group}</span>
            <div className="tbtns">
              {grp.items.map((it) => (
                <button key={it.c} type="button" onClick={() => cmd(it.c)} aria-keyshortcuts={it.keys ? ariaKeys(it.keys) : undefined}>
                  {it.label}
                  {it.keys && <kbd>{it.keys}</kbd>}
                </button>
              ))}
              {grp.group === 'Windows' && (
                <button type="button" onClick={() => dispatch({ t: 'reset' })}>
                  Reset demo
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      </details>
    </div>
  );
}

function AppBody({ kind }: { kind: AppKind }) {
  switch (kind) {
    case 'editor':
      return (
        <div className="body editor">
          <pre className="demo-source"><b>main.rs</b>{'\n\n'}<i>use</i> strider::Workspace;{'\n\n'}<i>fn</i> main() {'{\n'}    <i>let</i> desk = Workspace::new();{'\n\n'}    desk.open(<em>"Editor"</em>);{'\n'}    desk.open(<em>"Browser"</em>);{'\n'}    desk.open(<em>"Terminal"</em>);{'\n\n'}    desk.focus(<em>"Browser"</em>);{'\n}'}</pre>
        </div>
      );
    case 'browser':
      return (
        <div className="body browser">
          <div className="demo-address">localhost:3000</div>
          <div className="demo-landscape">
            <svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <defs>
                <linearGradient id="skyline" x2="0%" y2="100%"><stop stopColor="#75bcf5"/><stop offset=".59" stopColor="#fbdabb"/><stop offset="1" stopColor="#ff9371"/></linearGradient>
                <linearGradient id="ridge" x2="0%" y2="100%"><stop stopColor="#366c92"/><stop offset="1" stopColor="#102942"/></linearGradient>
              </defs>
              <path fill="url(#skyline)" d="M0 0h640v400H0z"/>
              <circle fill="#fff6dc" cx="433" cy="174" r="59"/>
              <path fill="#a4a4b9" d="M0 144l72 34 52-26 122 64 46-27 46 14 33-13 96 37 78-50 95-49v272H0z"/>
              <path fill="#648caa" d="M0 193l41-19 143 87 38-15 65 18 49-22 64 19 87-47 33 12 120-77v251H0z"/>
              <path fill="url(#ridge)" d="M0 183l69 26 34 28 65 17 72 37 46 6 62 22 83-41 118-30 91-57v209H0z"/>
              <path fill="#12364e" d="M0 235q92 13 202 83l116 36 178-39 144-61v146H0z"/>
              <path fill="#0a2236" d="M0 275l279 99 361-73v99H0z"/>
            </svg>
            <span>Field notes</span>
          </div>
        </div>
      );
    case 'terminal':
      return (
        <div className="body terminal">
          {['cargo build --release', 'Compiling strider v1.0.0', 'Finished release', 'npm run dev', 'Ready on port 3000', '▍'].map((t, i) => (
            <span key={i} className={i % 3 === 0 ? 'cmd' : ''}>
              {i % 3 === 0 ? '> ' : ''}
              {t}
            </span>
          ))}
        </div>
      );
    case 'mail':
      return (
        <div className="body list">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="row">
              <span className="avatar" />
              <span className="txt">
                <span style={{ width: `${50 + ((i * 17) % 40)}%` }} />
                <span style={{ width: `${70 + ((i * 11) % 25)}%` }} />
              </span>
            </div>
          ))}
        </div>
      );
    case 'calendar':
      return (
        <div className="body calendar">
          {Array.from({ length: 28 }, (_, i) => (
            <span key={i} className={i === 9 ? 'today' : [3, 12, 17, 24].includes(i) ? 'busy' : ''} />
          ))}
        </div>
      );
    case 'music':
      return (
        <div className="body music">
          <div className="cover" />
          <div className="bar">
            <span />
          </div>
        </div>
      );
    case 'chat':
      return (
        <div className="body chat">
          <span className="in" style={{ width: '55%' }} />
          <span className="out" style={{ width: '42%' }} />
          <span className="in" style={{ width: '68%' }} />
          <span className="out" style={{ width: '35%' }} />
          <span className="in" style={{ width: '48%' }} />
        </div>
      );
    case 'photos':
      return (
        <div className="body photos">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      );
    default:
      return (
        <div className="body lines">
          {[70, 85, 60, 78, 50, 66].map((w, i) => (
            <span key={i} style={{ width: `${w}%` }} />
          ))}
        </div>
      );
  }
}
