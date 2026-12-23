import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, AUTHOR_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'About',
  description: 'Meet the developer behind Strider, a local-first scrolling window manager for Windows 10 and 11.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  return (
    <LegalPage title="About Strider" intro="Strider grew out of a simple need. More open apps should still leave enough room to work in each one.">
      <h2>What Strider is</h2>
      <p>
        Strider puts every window on one horizontal strip, side by side, each at a width you can work in. Instead of shrinking your windows to fit
        the screen, the strip keeps going past the edge, and you glide along it with the keyboard, the mouse wheel or a click. When you need to see
        everything at once, one key fits every window on the screen in a grid, and one more puts them back.
      </p>

      <h2>Why it exists</h2>
      <p>
        Most tiling window managers give every window a slice of one screen, so each new app makes the others smaller. Scrolling window managers such
        as PaperWM and niri on Linux solved that by laying windows out on a strip that never runs out of room. Strider brings that idea to Windows with a visual settings panel and a keyboard-first workflow.
      </p>

      <h2>The principles it is built on</h2>
      <ul>
        <li>
          <strong>Recover your windows.</strong> Quit to restore positions or use the tray recovery command to bring off-screen windows back.
        </li>
        <li>
          <strong>Nothing hidden inside your apps.</strong> Strider is written in Rust and uses documented Windows APIs only. It injects nothing into
          other programs and never waits on a frozen app.
        </li>
        <li>
          <strong>Your data stays on your PC.</strong> Strider uses no desktop analytics. The upcoming free edition does not perform licence checks. See the{' '}
          <a href="/privacy/">privacy policy</a>.
        </li>
        <li>
          <strong>Useful on the first run.</strong> Install it and your windows line up. Every setting is a switch in a settings window, and every
          change applies at once.
        </li>
        <li>
          <strong>Fast and light.</strong> The settings window releases its web view when closed. Windows glide in time with your display.
        </li>
        <li>
          <strong>Tested on real windows.</strong> See the <a href="/engineering/">engineering notes</a> for test coverage and limitations.
        </li>
      </ul>

      <h2>Strider 1.0.0</h2>
      <p>Strider is transitioning to a free and open-source edition; the currently available installer is still the older trial build. <a href="/install/">Check release status, requirements and compatibility</a> before installing.</p>
      <h2>Who makes it</h2>
      <p>
        Strider is designed and built by <a href={AUTHOR_URL}>{AUTHOR}</a>, an independent developer. Send questions, bug reports and ideas directly to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
      <p>Strider is not affiliated with Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    </LegalPage>
  );
}
