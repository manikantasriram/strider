/** An app screenshot that follows the theme. The hidden one is never downloaded. */
export default function Shot({ name, alt }: { name: string; alt: string }) {
  return <>{(['light', 'dark'] as const).map(theme =>
    // eslint-disable-next-line @next/next/no-img-element
    <img key={theme} className={`shot only-${theme}`} src={`/media/${name}-${theme}.webp`} width={2240} height={1520} loading="lazy" decoding="async" alt={alt} />)}</>;
}
