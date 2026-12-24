import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';

const title = 'Strider 1.0.0 release notes';
const description = 'See what changed in Strider for Windows. Arrange windows on a scrolling desktop, save layouts and get verified updates.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/release-notes/' },
  openGraph: { title, description, type: 'article', url: '/release-notes/', images: ['/media/home.webp'] },
};

export default function ReleaseNotes() {
  return <LegalPage title="What’s new in Strider" intro="Windows 10 and 11 · x64">
    <h2 id="free-rc1">Free Edition RC1 · 24 December 2026</h2>
    <p>The MIT-licensed source and checksum-verified Strider 1.0.0 free RC1 installer are now publicly available. This is an unsigned pre-release. See <a href="/install/">installation and SHA-256 verification</a>. Older Build 1 and Build 2 downloads are legacy trial editions.</p>
    <h2 id="v1-0-0">Strider 1.0.0</h2>
    <p><time dateTime="2026-12-17">17 December 2026</time> · Dual displays and desktop controls</p>
    <ul>
      <li>Home now shows empty displays. Select a window and choose <a href="/guide/#two-displays">Next display</a> to move it to a second monitor without opening another app there first.</li>
      <li>Watch the Quick Pair preview resize as you adjust the split. Use the arrow keys to fine-tune the divider.</li>
      <li>See more of your window map in compact Settings. Updated tabs and controls follow Windows motion and contrast preferences.</li>
    </ul>
    <p><a href="/install/">Run Setup over your existing copy</a> in the same Windows account and folder. You can keep your saved layouts. That historical installer is a legacy trial edition; use the Free Edition RC1 download for the current release. Windows may warn about the unsigned installer.</p>
    <h2 id="release-history">Strider 1.0.0</h2>
    <p><time dateTime="2026-12-17">17 December 2026</time> · Initial release</p>
    <p>Keep your editor wide as you open more apps. Strider arranges windows on a strip that moves with your focus. Switch to a grid to see the whole desktop or put two apps side by side.</p>
    <p><a href="/install/">Download for Windows and verify the installer</a> · <a href="/#demo">Try the interactive demo</a></p>
    <h3>Arrange your desktop</h3>
    <ul>
      <li>Move along the strip with shortcuts, your mouse wheel or a supported precision touchpad.</li>
      <li>Drag the Quick Pair divider to give each app the space it needs. Press CapsLock + B to switch to Bento Grid.</li>
      <li>Save workspaces, pin a favourite and restore recent arrangements from Timeline. Use adaptive widths or set a rule for each app.</li>
      <li>Link a workspace to an app or a display arrangement. Display profiles are in beta.</li>
    </ul>
    <h3>Make it yours</h3>
    <ul>
      <li>Save up to 12 presets for spacing and appearance. Settings adapts from a compact window to full screen.</li>
      <li>Pause tiling for 15, 30 or 60 minutes. Start at sign-in is optional and off by default.</li>
    </ul>
    <h3>Installation and updates</h3>
    <p>The older Build 1 and Build 2 installers used a trial. The publicly available Free Edition RC1 does not require activation.</p>
    <p>Strider checks for updates at startup and every six hours. It verifies the release signature and installer checksum before installation. If the new app fails its startup check, Setup attempts to restore the previous executable.</p>
    <p>Closing Settings leaves the tray app running. Uninstalling from Installed apps or Control Panel asks it to quit automatically.</p>
    <h3>Known limitations</h3>
    <p>Build 1 has no Windows publisher certificate. Windows may show a warning. Some Adobe apps and elevated windows may stay outside the layout. <a href="/install/#compatibility">Check compatibility</a> before installing.</p>
    <p><a href="/guide/">User guide</a> · <a href="/install/#updates">Update settings</a> · <a href="/support/#uninstall">Removal help</a></p>
  </LegalPage>;
}
