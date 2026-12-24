import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, AUTHOR_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'About Strider and its creator',
  description: 'Meet Manikanta Sriram, creator of Strider, the Windows scrolling window manager. Learn about the project, its design principles and open-source direction.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  return (
    <LegalPage title="About Strider" intro="Strider is a Windows window manager designed around scrolling layouts, predictable controls, and user-configurable workspaces.">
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

      <h2>Design principles</h2>
      <ul>
        <li>
          <strong>Recover your windows.</strong> Quit to restore positions or use the tray recovery command to bring off-screen windows back.
        </li>
        <li>
          <strong>Nothing hidden inside your apps.</strong> Strider is written in Rust and uses documented Windows APIs only. It injects nothing into
          other programs and never waits on a frozen app.
        </li>
        <li>
          <strong>Your data stays on your PC.</strong> Strider uses no desktop analytics. The free MIT-licensed RC1 does not require activation or payment. See the{' '}
          <a href="/privacy/">privacy policy</a>.
        </li>
        <li>
          <strong>Useful on the first run.</strong> Install it and your windows line up. Every setting is a switch in a settings window, and every
          change applies at once.
        </li>
        <li>
          <strong>Resource-conscious design.</strong> The settings window releases its web view when closed. Windows glide in time with your display.
        </li>
        <li>
          <strong>Tested on real windows.</strong> See the <a href="/engineering/">engineering notes</a> for test coverage and limitations.
        </li>
      </ul>

      <h2>Strider 1.0.0</h2>
      <p>Strider 1.0.0 Free Edition RC1 is publicly available under the MIT license. The unsigned installer is a pre-release; <a href="/install/">review requirements, SHA-256 verification and compatibility</a> before installing. Older releases remain legacy trial builds.</p>
      <section aria-labelledby="creator-title">
        <h2 id="creator-title">Meet the creator</h2>
        <p><strong>Manikanta Sriram</strong> — Creator and independent developer of Strider.</p>
        <p>
          I'm a frontend developer with over three years of experience building production web interfaces,
          including responsive experiences for hospitality technology. I work with React, TypeScript and
          modern web tooling, and I enjoy exploring the boundary between thoughtful interfaces and
          desktop engineering.
        </p>
        <p>
          I created Strider to make multitasking on Windows feel less cramped. The goal is straightforward:
          give each app the space it needs, make navigation fast, and keep window management understandable.
          Strider combines a Rust-based layout engine and Windows integration with a React-powered settings interface.
        </p>
        <p>
          Strider's source code is now publicly available under the MIT license, so developers can inspect the
          implementation, report issues and contribute improvements. Free Edition RC1 is available as a pre-release.
        </p>
        <p>
          <a href={AUTHOR_URL}>Explore my portfolio and other projects</a>
          {' · '}
          <a href="https://github.com/manikantasriram/strider">Strider source repository</a>
          {' · '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>Contact Strider support</a>
          {' · '}
          <a href="https://buymeacoffee.com/manikantasriram" target="_blank" rel="noopener noreferrer">Buy me a coffee (optional)</a>
        </p>
      </section>
      <p>Strider is not affiliated with Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    </LegalPage>
  );
}
