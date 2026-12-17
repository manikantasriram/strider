import type { Metadata } from 'next';
import Image from 'next/image';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, AUTHOR_URL, SITE_URL } from '../site';

const title = 'Building a scrolling window manager for Windows';
const description = 'A Strider engineering case study by Manikanta Sriram. Explore Rust window layout, Win32 integration, React settings, update recovery and Windows testing.';
export const metadata: Metadata = {
  title, description, alternates: { canonical: '/engineering/' },
  openGraph: { title, description, url: '/engineering/', type: 'article', images: ['/media/home.webp'] },
};

export default function Engineering() {
  const article = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: title, description,
    author: { '@type': 'Person', name: AUTHOR, url: AUTHOR_URL },
    image: new URL('/media/home.webp', SITE_URL).href,
    mainEntityOfPage: new URL('/engineering/', SITE_URL).href,
  };
  return <LegalPage title={title} intro="Strider 1.0.0 · Engineering case study by Manikanta Sriram">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(article).replace(/</g, '\\u003c') }} />
    <p>A browser and an editor fit comfortably side by side. Open a terminal, a chat window and a document, and a fixed grid gives each app a narrow column. Strider keeps each window at a useful width and moves the visible part of the desktop.</p>
    <p><a href="/#demo">Try the interactive desktop</a> · <a href={AUTHOR_URL}>Developer portfolio</a> · <a href="/release-notes/">Release notes</a></p>
    <Image width={1440} height={900} src="/media/home.webp" alt="Strider Home with Quick Pair and saved window layouts" style={{ width:'100%', height:'auto', borderRadius:14 }} />
    <h2>Moving just far enough</h2>
    <p>Imagine a 1,440-pixel desktop with two 720-pixel windows. Add a third window 480 pixels wide and move focus to it. Ignoring gaps, the strip only has to move 480 pixels. The middle window stays fully visible, and part of the first stays in view as a landmark.</p>
    <p>The Rust layout engine calculates positions. The Win32 layer applies them to eligible windows. Separate logic handles minimum widths, focus, display changes and applications that cannot be resized. <a href="/#compare">Compare a strip with equal columns</a>.</p>
    <h2>Keeping the tray independent</h2>
    <p>React renders Settings through Tauri and WebView2. Closing Settings releases its web view while the Rust host keeps managing windows. That separation also explains a tricky uninstall bug. Windows could still have the executable open long after the settings window vanished.</p>
    <p>Setup now requests a clean shutdown and checks whether it can replace the installed file. A regression test closes the actual Settings window, confirms the tray is still running, then invokes the registered uninstaller.</p>
    <h2>Recovering a failed upgrade</h2>
    <p>The updater checks a signed release description and the installer’s SHA-256. Setup backs up the existing app and waits for a startup signal. In a hosted Windows test, a deliberately broken replacement failed that check. Setup restored the original executable byte for byte, and Settings opened again.</p>
    <h2>What the tests covered</h2>
    <ul>
      <li>Window resizing across seven desktop apps, including Chrome, Firefox and Visual Studio Code.</li>
      <li>Trial expiry, reinstallation, closing the tray during removal and recovery after an unsuccessful update.</li>
      <li>After 12 Settings cycles and five minutes idle, the host measured 7.38 MiB of private memory on one hosted Windows machine. This excludes open WebView2 processes and is a short test, not a hardware requirement.</li>
    </ul>
    <p>Physical display changes, scaling and app-specific windows still need device testing. <a href="/install/#compatibility">See known limitations</a>.</p>
    <h2>Building a demo that runs in the browser</h2>
    <p>The Next.js site uses a separate TypeScript layout model to let visitors rearrange simulated windows. Three.js renders the keyboard and layout previews. GSAP connects scrolling to the camera angle. Static previews and standard controls remain available when motion is reduced.</p>
    <p>Strider is proprietary software. This case study and the interactive demo are public. The Windows source repository is private.</p>
  </LegalPage>;
}
