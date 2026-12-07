import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, AUTHOR_URL, SUPPORT_EMAIL, TRIAL_DAYS } from '../site';

export const metadata: Metadata = {
  title: 'About',
  description: 'Who makes Strider, why it exists, and the principles it is built on.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  return (
    <LegalPage title="About Strider" intro="A scrolling window manager for Windows, made by one developer who wanted one and could not find it.">
      <h2>What Strider is</h2>
      <p>
        Strider puts every window on one horizontal strip, side by side, each at a width you can work in. Instead of shrinking your windows to fit
        the screen, the strip keeps going past the edge, and you glide along it with the keyboard, the mouse wheel or a click. When you need to see
        everything at once, one key fits every window on the screen in a grid, and one more puts them back.
      </p>

      <h2>Why it exists</h2>
      <p>
        Most tiling window managers give every window a slice of one screen, so each new app makes the others smaller. Scrolling window managers such
        as PaperWM and niri on Linux solved that by laying windows out on a strip that never runs out of room. Windows had nothing like it that
        behaved like a normal Windows app, with a settings window instead of a config file and nothing to set up before it is useful. Strider was
        built to be that app.
      </p>

      <h2>The principles it is built on</h2>
      <ul>
        <li>
          <strong>Your windows always come back.</strong> Quitting, a crash or a force-quit all put every window back where it was. A window manager
          should never leave you hunting for a window.
        </li>
        <li>
          <strong>Nothing hidden inside your apps.</strong> Strider is written in Rust and uses documented Windows APIs only. It injects nothing into
          other programs and never waits on a frozen app.
        </li>
        <li>
          <strong>Your data stays on your PC.</strong> No analytics, no telemetry, no account. The app only goes online to check a licence key. See the{' '}
          <Link href="/privacy/">privacy policy</Link>.
        </li>
        <li>
          <strong>Useful on the first run.</strong> Install it and your windows line up. Every setting is a switch in a settings window, and every
          change applies at once.
        </li>
        <li>
          <strong>Fast and light.</strong> About 19 MB of memory and no CPU at all when idle. Windows glide in time with your display.
        </li>
        <li>
          <strong>Tested on real windows.</strong> Every release goes through a full test round on real apps before it ships.
        </li>
      </ul>

      <h2>Fair pricing</h2>
      <p>
        Strider is free for {TRIAL_DAYS} days with every feature. After that, one payment buys a licence for one PC, with free updates for every
        version 2 release. There is no subscription, and if it is not for you, you get a full refund within 14 days. Details are on the{' '}
        <Link href="/terms/">terms and refunds</Link> page.
      </p>

      <h2>What is next</h2>
      <ul>
        <li>A short tour video of Strider on a real desktop.</li>
        <li>Testing on more multi-display setups, so display profiles can leave beta.</li>
        <li>Automatic updates from inside the app.</li>
      </ul>
      <p>
        Ideas are welcome: tell us what would make Strider better at {' '}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Every release is listed in the <Link href="/release-notes/">release notes</Link>.
      </p>

      <h2>Who makes it</h2>
      <p>
        Strider is designed and built by <a href={AUTHOR_URL}>{AUTHOR}</a>, an independent developer. There is no team of support agents: questions,
        bug reports and ideas go straight to the person who writes the code, at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
      <p>Strider is not affiliated with Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    </LegalPage>
  );
}
