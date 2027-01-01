import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import { REPO_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Fix a missing window, a shortcut that does nothing or an app that won’t move, uninstall Strider, or get in touch.',
  alternates: { canonical: '/support/' },
};

export default function Support() {
  return (
    <Doc title="Support">
      <h2 id="missing">A window has gone missing</h2>
      <p>Right-click Strider’s tray icon and choose Bring back off-screen windows. If it’s on another workspace, search for it with CapsLock+Space.</p>
      <h2 id="stuck">An app won’t move</h2>
      <p>Strider leaves alone programs running as administrator, full-screen apps and fixed-size dialogs. For anything else, add an “Always tile it” rule under Automation, Rules. Settings, Diagnostics lists every window and why it is or isn’t tiled. Some apps, <a href="/install/#compatibility">including a few from Adobe</a>, resist being resized.</p>
      <h2 id="shortcut">A shortcut does nothing</h2>
      <p>Another program may have taken it. The Shortcuts page marks those, and you can record a different one or add a second.</p>
      <h2 id="displays">The second display is empty</h2>
      <p>Press Windows+P and choose Extend. Then check that the display is switched on under Automation, Displays. Send a window there with CapsLock+M.</p>
      <h2 id="uninstall">Uninstall Strider</h2>
      <p>Open Windows Settings, Apps, Installed apps, find Strider and choose Uninstall. Strider puts your windows back and closes by itself. Your settings and layouts stay in case you come back. To remove those too, delete these folders afterward: <code>%APPDATA%\Strider</code>, <code>%LOCALAPPDATA%\Strider</code> and <code>%LOCALAPPDATA%\app.strider.wm</code>.</p>
      <p>If an old version says it can’t be removed while Strider is running, install the <a href="/install/">current version</a> over it and uninstall that.</p>
      <h2 id="contact">Ask a question</h2>
      <p>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> or <a href={`${REPO_URL}/issues`}>open an issue on GitHub</a>. Say which version of Windows and Strider you have and what you did just before. Cover private titles in screenshots.</p>
    </Doc>
  );
}
