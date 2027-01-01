import type { Metadata } from 'next';
import { Doc, Download } from '../components/Chrome';
import { REPO_URL } from '../site';

export const metadata: Metadata = {
  title: 'What’s new',
  description: 'What changed in Strider 1.1.1 and 1.1.0: the original blue design, nine workspaces on every display, a scratchpad, backups and more.',
  alternates: { canonical: '/release-notes/' },
};

export default function ReleaseNotes() {
  return (
    <Doc title="What’s new" intro="Strider 1.1.1 brings back the original blue design and keeps everything that 1.1.0 added.">
      <div className="cta-row"><Download>Download 1.1.1</Download></div>
      <h2 id="v1-1-1">1.1.1</h2>
      <ul>
        <li>The original blue design is back, in Strider’s window and on this website.</li>
        <li>The border around the focused window starts out blue. A color you picked yourself stays.</li>
        <li>Saved layouts and templates are on the Workspaces page again, and Displays is under Automation.</li>
        <li>Changing one key of a shortcut can no longer take the keys of another command.</li>
        <li>When you reconnect a display, the windows that were on it go back to it.</li>
      </ul>
      <p>Checked with Narrator, Windows’ own screen reader, with two displays at different scaling, and through sleep and wake. Not checked yet: touchpad swipes. If something is wrong, <a href="/support/">tell me</a>.</p>
      <h2 id="v1-1-0">1.1.0</h2>
      <h3>New</h3>
      <ul>
        <li>Each display has nine numbered workspaces that you can name.</li>
        <li>A scratchpad keeps one window a key press away.</li>
        <li>One key fills the screen with exactly two, three, four or one windows.</li>
        <li>Save your settings, shortcuts, rules and layouts as one file, and open it on another PC.</li>
        <li>Share a single layout as a file, and arrange windows from one with a script.</li>
        <li>Focus can follow the mouse, and the mouse can follow focus.</li>
        <li>Any command can have a second shortcut.</li>
        <li>Keep space free at the edges of the screen for a bar or widget.</li>
        <li>Mark windows with a glow or a thin outline, as well as the border.</li>
      </ul>
      <h3>Better</h3>
      <ul>
        <li>The tour shows you the strip with your own windows.</li>
        <li>Every screen works with the keyboard and has labels for screen readers.</li>
        <li>If Strider stops responding, it restarts itself and brings your windows back.</li>
        <li>Everything to do with trials and activation is gone.</li>
      </ul>
      <h2 id="v1-0-0">1.0.0</h2>
      <p>The first release, in December 2026: the strip, pairs, grid, zones, saved layouts, rules, display profiles and signed updates.</p>
      <p>The <a href={`${REPO_URL}/blob/main/CHANGELOG.md`}>full changelog</a> is on GitHub.</p>
    </Doc>
  );
}
