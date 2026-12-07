import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Help with Strider: common fixes, licence help, bug reports and how to reach the developer.',
  alternates: { canonical: '/support/' },
};

const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

export default function Support() {
  return (
    <LegalPage
      title="Support"
      intro={
        <>
          Email {mail} and the developer will reply, usually within a day. Most questions are answered below or in the{' '}
          <Link href="/guide/">user guide</Link>.
        </>
      }
    >
      <h2>Quick fixes</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Problem</th>
            <th scope="col">What to do</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>A window disappeared</td>
            <td>Right-click the tray icon and choose Bring back off-screen windows. Quitting Strider also puts every window back.</td>
          </tr>
          <tr>
            <td>A shortcut does nothing</td>
            <td>Settings → Hotkeys shows any shortcut another app has taken. Pick another, or use the CapsLock version.</td>
          </tr>
          <tr>
            <td>I need Caps Lock as it was</td>
            <td>Use Shift+CapsLock, or turn the CapsLock shortcuts off in Settings → Hotkeys.</td>
          </tr>
          <tr>
            <td>An app won’t sit in the strip properly</td>
            <td>Settings → Rules: make it always float, or give it a fixed width.</td>
          </tr>
          <tr>
            <td>Strider stopped arranging windows</td>
            <td>Check the tray menu isn’t on Paused, and that Settings → Licence shows an active trial or licence.</td>
          </tr>
          <tr>
            <td>Strider closed by itself</td>
            <td>
              Start it again from the Start menu; your windows were put back first. Then email {mail} with the file{' '}
              <code>%APPDATA%\Strider\crash.log</code>, which says where it happened.
            </td>
          </tr>
        </tbody>
      </table>

      <h2>Licences</h2>
      <ul>
        <li>Your licence key is in the receipt email from the checkout. Paste it into Settings → Licence and press Activate.</li>
        <li>A licence is for one PC at a time. To move it, press Deactivate on the old PC first, or email us and we will free it.</li>
        <li>
          Refunds: email {mail} within 14 days of buying. See <Link href="/terms/">terms and refunds</Link>.
        </li>
      </ul>

      <h2>Reporting a bug</h2>
      <p>
        In Strider, open Settings → About and press Report. It opens an email with your Strider version filled in. Say what you did, what you
        expected and what happened instead. A screenshot helps.
      </p>
    </LegalPage>
  );
}
