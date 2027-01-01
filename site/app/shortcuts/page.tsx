import { Fragment } from 'react';
import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import Keys from '../components/Keys';
import { SHORTCUTS } from '../shortcuts-data';

export const metadata: Metadata = {
  title: 'Keyboard shortcuts',
  description: 'Every Strider shortcut for moving, resizing, finding and arranging windows, with CapsLock or Ctrl+Alt.',
  alternates: { canonical: '/shortcuts/' },
};

export default function Shortcuts() {
  return (
    <Doc title="Keyboard shortcuts" intro="Hold CapsLock and press a key, or use the Ctrl+Alt version. Hold CapsLock for a second to see the keys on screen.">
      <p>In Strider’s Shortcuts page you can change any Ctrl+Alt shortcut, give a command a second one, or switch to a Vim, niri or PaperWM set. Shift+CapsLock turns capitals on and off.</p>
      {SHORTCUTS.map(([title, items]) => (
        <Fragment key={title}>
          <h2>{title}</h2>
          <div className="scroll"><table>
            <thead><tr><th scope="col">What it does</th><th scope="col">With CapsLock</th><th scope="col">With Ctrl+Alt</th></tr></thead>
            <tbody>{items.map(([what, caps, full]) => <tr key={what}><td>{what}</td><td>{caps ? <Keys combo={caps} /> : 'None'}</td><td><Keys combo={full} /></td></tr>)}</tbody>
          </table></div>
        </Fragment>
      ))}
      <h2>In Strider’s own window</h2>
      <p><kbd>F11</kbd> switches full screen and <span className="keys"><kbd>Ctrl</kbd><kbd>K</kbd></span> finds a command, window, setting or layout.</p>
      <h2>From scripts and links</h2>
      <p>Every command also has a name you can run, such as <code>strider-app --cmd bento</code>. <a href="/guide/#scripts">See the guide</a>.</p>
    </Doc>
  );
}
