import { ImageResponse } from 'next/og';

// The picture shown when a link is shared, drawn once at build time.
export const dynamic = 'force-static';
export const alt = 'Strider for Windows. Stop shrinking your windows.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const WINDOWS = [[-70, 250, '#0f766e'], [200, 440, '#2f6fe4'], [660, 320, '#c2410c'], [1000, 260, '#7e57c2']] as const;

export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#2463eb', color: '#fff', padding: '64px 72px', position: 'relative' }}>
      <div style={{ display: 'flex', fontSize: 34, fontWeight: 700 }}>Strider for Windows</div>
      <div style={{ display: 'flex', marginTop: 22, fontSize: 96, fontWeight: 800, lineHeight: 1, letterSpacing: -4, maxWidth: 900 }}>Stop shrinking your windows</div>
      {WINDOWS.map(([left, width, color], i) => (
        <div key={left} style={{ position: 'absolute', left, width, top: 380, height: 300, display: 'flex', borderRadius: 18, background: '#fff', border: i === 1 ? '7px solid #ffcf33' : '0', padding: 20 }}>
          <div style={{ width: 26, height: 26, borderRadius: 7, background: color }} />
          <div style={{ width: width / 3, height: 12, borderRadius: 6, marginLeft: 14, marginTop: 7, background: '#d5def0' }} />
        </div>
      ))}
    </div>,
    size,
  );
}
