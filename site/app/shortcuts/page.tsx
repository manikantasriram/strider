import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import Keys from '../components/Keys';
import { SHORTCUT_GROUPS } from '../shortcuts-data';

export const metadata: Metadata = {
  title: 'Keyboard shortcuts',
  description: 'Find Strider keyboard shortcuts for moving, resizing, searching, and arranging windows with CapsLock or Ctrl+Alt.',
  alternates: { canonical: '/shortcuts/' },
};

export default function Shortcuts() {
  return (
    <LegalPage
      title="Keyboard shortcuts"
      intro={
        <>
          Hold CapsLock and press one key, or use the Ctrl+Alt version. Every Ctrl+Alt shortcut can be changed in Shortcuts, where you can
          also switch to a Vim, niri or PaperWM layout in one click.
        </>
      }
    >
      <h2>Inside Strider</h2>
      <p>Press <code>F11</code> to toggle full screen or <code>Ctrl+K</code> to search. On Home, type in Open windows and press <code>Enter</code> to switch to the first match. <code>Esc</code> clears the filter before leaving full screen.</p>
      {SHORTCUT_GROUPS.map((g) => (
        <section key={g.title} style={{ padding: 0 }}>
          <h2>{g.title}</h2>
          <p>{g.about}</p>
          <table>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">CapsLock</th>
                <th scope="col">Ctrl+Alt</th>
              </tr>
            </thead>
            <tbody>
              {g.items.map((s) => (
                <tr key={s.what}>
                  <td>{s.what}</td>
                  <td>{s.caps ? <Keys combo={s.caps} /> : '—'}</td>
                  <td>
                    <Keys combo={s.ctrlAlt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      <h2>Good to know</h2>
      <ul>
        <li>Shift+CapsLock still turns Caps Lock on and off. You can turn the CapsLock shortcuts off entirely in Shortcuts.</li>
        <li>If another app already uses a Ctrl+Alt combination, Strider tells you and keeps your previous choice.</li>
        <li>Hold CapsLock (or Ctrl+Alt) for a second to see every shortcut on screen.</li>
        <li>
          Every action can also be run from a script or a <code>strider://</code> link. See <a href="/guide/#automation">automation</a> in the
          guide.
        </li>
      </ul>
    </LegalPage>
  );
}
