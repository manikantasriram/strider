import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Strider support and uninstall help',
  description: 'Fix common tiling and shortcut issues, uninstall Strider or get help with an earlier purchase.',
  alternates: { canonical: '/support/' },
};
export default function Support() {
  return <LegalPage title="Strider support" intro="Start with the symptom you see.">
    <h2>One app won’t move</h2>
    <p>Check that tiling is active and the display is enabled in Automation. Try another resizable window. Photoshop, Premiere Pro and After Effects have reported tiling problems. <a href="/install/#compatibility">Review known limitations</a>.</p>
    <h2>A shortcut doesn’t work</h2>
    <p>Open Shortcuts, search for the action and check for a conflict. Select a different combination if Windows or another app has reserved it. Shift+CapsLock still toggles capitalization.</p>
    <h2>Recover a missing window</h2>
    <p>Choose Bring back off-screen windows from the tray menu. Choose Pause tiling to restore the original positions. Save any open work before removing the app.</p>
    <h2 id="uninstall">Uninstall Strider</h2>
    <p>From the tray menu, choose Quit Strider. For the Store edition, open Windows Settings → Apps → Installed apps (Apps &amp; features on Windows 10), select Strider and choose Uninstall.</p>
    <h3>Older installer says “Insufficient permissions to close Strider”</h3>
    <p>The older installer uses Windows Restart Manager. If the error persists after quitting, check Task Manager → Details for strider-app.exe under your Windows account. Closing the Settings window leaves the tray app running.</p>
    <p>If the app is already closed and removal still fails, contact support with the version and a screenshot of Show details. Avoid deleting your settings or ending unrelated Windows processes. The Store edition uses Windows package removal instead of the older uninstaller.</p>
    <h2 id="previous">Earlier purchases</h2>
    <p>Keep your receipt. A purchase made before the Store edition does not automatically transfer to your Microsoft account. Contact support before buying again. Include the order reference only. Never send a full key, password or card details.</p>
    <h2>Talk to the developer</h2>
    <p>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your Windows and Strider versions, display scaling and steps to reproduce. Blur window titles, account details and private files in screenshots.</p>
  </LegalPage>;
}
