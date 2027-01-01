import { ImageResponse } from 'next/og';

// Social preview image, rendered once at build time (static export).
export const dynamic = 'force-static';
export const alt = 'Strider: One scrolling desktop. A scrolling window manager for Windows.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const cols: [number, number, boolean][] = [
  [-60, 220, false],
  [176, 300, false],
  [492, 420, true],
  [928, 260, false],
  [1204, 200, false],
];

export default function OG() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(160deg, #173c68, #111115 75%)',
          color: '#ffffff',
          padding: '64px 72px 0',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ width: 14, height: 38, borderRadius: 4, background: '#5d7396' }} />
            <div style={{ width: 26, height: 52, borderRadius: 5, background: '#5b9bff' }} />
            <div style={{ width: 14, height: 38, borderRadius: 4, background: '#5d7396' }} />
          </div>
          <div style={{ fontSize: 40, fontWeight: 800 }}>Strider</div>
          <div style={{ fontSize: 26, color: '#a6b3c8', marginLeft: 8 }}>for Windows 10 and 11</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40, fontSize: 62, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
          <span>One scrolling desktop.</span>
          <span>Keep every window in reach.</span>
        </div>
        <div style={{ display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 0, height: 210 }}>
          {cols.map(([x, w, focus], i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: x,
                top: 40,
                width: w,
                height: 200,
                borderRadius: 14,
                background: focus ? '#94cdff' : '#375785',
                opacity: focus ? 1 : 0.75,
                border: focus ? '4px solid #b4deff' : '0',
                display: 'flex',
              }}
            />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
