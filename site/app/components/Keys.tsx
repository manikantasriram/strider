/**
 * Draws a shortcut such as "Ctrl+Alt+R / Shift+R" or "hold CapsLock" as key
 * caps. Plain words ("hold", "drag its edge", "(again)") stay as text.
 */
export default function Keys({ combo }: { combo: string }) {
  if (!combo) return <span className="keys" />;
  const alts = combo.split(' / ');
  return (
    <span className="keys">
      {alts.map((alt, ai) => (
        <span key={ai} className="keys">
          {ai > 0 && <span className="or">or</span>}
          {alt.split('+').map((part, pi) => {
            const words = part.trim().split(' ');
            // Lower-case first word: an instruction, not a key ("hold", "drag").
            if (/^[a-z]/.test(words[0]) && words[0] !== 'wheel' && words[0] !== 'arrows') {
              const keyAt = words.findIndex((w) => /^[A-Z]/.test(w));
              if (keyAt < 0) return <span key={pi}>{part}</span>;
              return (
                <span key={pi} className="keys">
                  <span>{words.slice(0, keyAt).join(' ')}</span>
                  <kbd>{words[keyAt]}</kbd>
                  {words.length > keyAt + 1 && <span>{words.slice(keyAt + 1).join(' ')}</span>}
                </span>
              );
            }
            return (
              <span key={pi} className="keys">
                <kbd>{words[0]}</kbd>
                {words.length > 1 && <span>{words.slice(1).join(' ')}</span>}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}
