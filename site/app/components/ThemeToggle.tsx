'use client';

/** The first theme is set before paint by the script in layout.tsx; this flips it. */
export default function ThemeToggle() {
  function flip() {
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { /* private window: lasts for this page */ }
  }
  return (
    <button type="button" className="theme" onClick={flip} aria-label="Switch between light and dark">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" /></svg>
    </button>
  );
}
