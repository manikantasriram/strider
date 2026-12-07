import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, AUTHOR_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'About',
  description: 'Who makes Strider and why.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  return (
    <LegalPage title="About Strider" intro="A scrolling window manager for Windows, made by one developer who wanted one.">
      <h2>Why it exists</h2>
      <p>
        Tiling window managers give every window a slice of one screen, so each new app makes the others smaller. Scrolling window managers such as
        PaperWM and niri on Linux solved that by putting windows side by side on a strip that keeps going. Windows had nothing like it that felt like
        a normal app, so Strider was built to be one: a settings window instead of a config file, a tray icon, and nothing to set up before it is
        useful.
      </p>

      <h2>How it is built</h2>
      <ul>
        <li>Written in Rust, using documented Windows APIs only. Nothing is injected into other apps.</li>
        <li>Your windows always come back: quitting, a crash or a force-quit all put windows back where they were.</li>
        <li>No analytics, telemetry or tracking. The app only goes online to check a licence key.</li>
        <li>Every release is tested on real windows before it ships.</li>
      </ul>

      <h2>Who makes it</h2>
      <p>
        Strider is made by <a href={AUTHOR_URL}>{AUTHOR}</a>, an independent developer. Questions, ideas and bug reports go straight to the developer
        at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
      <p>Strider is not affiliated with Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    </LegalPage>
  );
}
