import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../components/Chrome';
import Keys from '../components/Keys';
import { SHORTCUT_GROUPS } from '../shortcuts-data';

export const metadata: Metadata = {
  title: 'Keyboard shortcuts',
  description: 'Every Strider shortcut: hold CapsLock and press one key, or use the Ctrl+Alt version.',
  alternates: { canonical: '/shortcuts/' },
};

export default function Shortcuts() {
  return (
    <LegalPage
      title="Keyboard shortcuts"
      intro={
        <>
          Hold CapsLock and press one key, or use the Ctrl+Alt version. Every Ctrl+Alt shortcut can be changed in Settings → Hotkeys, where you can
          also switch to a Vim, niri or PaperWM layout in one click.
        </>
      }
    >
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
        <li>Shift+CapsLock still turns Caps Lock on and off. You can turn the CapsLock shortcuts off entirely in Settings → Hotkeys.</li>
        <li>If another app already uses a Ctrl+Alt combination, Strider tells you and keeps your previous choice.</li>
        <li>Hold CapsLock (or Ctrl+Alt) for a second to see every shortcut on screen.</li>
        <li>
          Every action can also be run from a script or a <code>strider://</code> link. See <Link href="/guide/#automation">automation</Link> in the
          guide.
        </li>
      </ul>
    </LegalPage>
  );
}
