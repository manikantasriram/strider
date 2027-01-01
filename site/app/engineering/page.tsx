import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import { JsonLd } from '../components/Schema';
import { AUTHOR, AUTHOR_URL, REPO_URL, SITE_URL } from '../site';

const title = 'How Strider is built';
const description = 'A scrolling window manager for Windows in Rust, Tauri and React: how windows move, what happens when something fails, and how it is tested.';
export const metadata: Metadata = { title, description, alternates: { canonical: '/engineering/' }, openGraph: { title, description, url: '/engineering/', type: 'article' } };

export default function Engineering() {
  return (
    <Doc title={title} intro="A Rust program moves the windows. A small web page, loaded only when you open it, is the part you see.">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'TechArticle', headline: title, description, author: { '@type': 'Person', name: AUTHOR, url: AUTHOR_URL }, mainEntityOfPage: `${SITE_URL}/engineering/` }} />
      <h2>Moving just far enough</h2>
      <p>Take a screen 1,440 pixels wide with two windows of 720. Open a third, 480 wide, and go to it. The strip slides 480 pixels: the second window stays whole, and part of the first stays in view so you know where you are.</p>
      <p>That arithmetic lives in its own Rust crate that knows nothing about Windows, so it can be tested with plain numbers. A second crate turns its answers into window moves, and a third holds every call into the Windows API. It is the only one allowed to use unsafe code.</p>
      <h2>Small while it waits</h2>
      <p>Strider spends nearly all its time in the tray. Its window is built with Tauri and React, and it’s thrown away when you close it, along with the browser processes behind it.</p>
      <h2>When something fails</h2>
      <ul>
        <li><strong>An app freezes.</strong> Strider asks Windows to move windows without waiting for an answer, so one stuck program doesn’t hold up the rest.</li>
        <li><strong>Strider crashes.</strong> It puts your windows back before it closes. If it was killed, the next start does it.</li>
        <li><strong>Strider stops responding.</strong> A watchdog starts it again and your layout is restored.</li>
        <li><strong>An update is bad.</strong> Updates need a valid signature and checksum. If the new version doesn’t start, the installer puts the old one back.</li>
      </ul>
      <h2>Tested on a desktop nobody sees</h2>
      <p>Windows lets a program create a second, invisible desktop. The tests open real windows there, start the real app, press its buttons and check where every window ends up, without disturbing whoever is using the PC. The layout crate has its own unit tests, and every screen is checked for accessibility in both themes.</p>
      <p><a href={REPO_URL}>Read the code</a>, or see <a href={AUTHOR_URL}>more of my work</a>.</p>
    </Doc>
  );
}
