/** Draws "Ctrl+Alt+← / →" or "CapsLock+F1 to F9" as key caps. */
export default function Keys({ combo }: { combo: string }) {
  const parts = combo.split('+');
  return <span className="keys">{parts.map((part, i) => part.split(/ (\/|to) /).map((key, j) =>
    j % 2 ? <span key={i + '-' + j} className="or">{key === '/' ? 'or' : key}</span> : <kbd key={i + '-' + j}>{key}</kbd>))}</span>;
}
