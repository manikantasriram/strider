import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Strider support and uninstall help',
  description: 'Fix common tiling and shortcut issues, uninstall Strider or get help with an earlier purchase.',
  alternates: { canonical: '/support/' },
};
export default function Support() {
  return <LegalPage title="Strider support" intro="Troubleshooting, recovery, and assistance for Strider on Windows.">
    <h2>One app won’t move</h2>
    <p>Check that tiling is active and the display is enabled in Automation. Try another resizable window. Photoshop, Premiere Pro and After Effects have reported tiling problems. <a href="/install/#compatibility">Review known limitations</a>.</p>
    <h2>A shortcut doesn’t work</h2>
    <p>Open Shortcuts, search for the action and check for a conflict. Select a different combination if Windows or another app has reserved it. Shift+CapsLock still toggles capitalization.</p>
    <h2 id="displays">The second screen is empty</h2>
    <p>Press <strong>Win+P</strong> and choose <strong>Extend</strong>. Open Automation → Displays and check that both screens are enabled. In Home, select a tiled window and choose <strong>Next display</strong>. If the empty screen is missing, check Settings → About for Build 2 or <a href="/install/">update Strider</a>.</p>
    <h2>Recover a missing window</h2>
    <p>Choose Bring back off-screen windows from the tray menu. Choose Pause tiling to restore the original positions. Save any open work before removing the app.</p>
    <h2 id="uninstall">Uninstall Strider</h2>
    <p>Open Windows Settings → Apps → Installed apps (Apps &amp; features on Windows 10), select Strider and choose <strong>Uninstall</strong>. You can also use Control Panel → Programs and Features. The uninstaller asks the tray app to close automatically. Removal keeps your settings. Legacy activation data is no longer needed by the upcoming free edition.</p>
    <h3>“Quit Strider from the system tray” after you already quit?</h3>
    <p>For an earlier direct installation, close the uninstall dialog, then <a href="/install/">run the current installer</a> using the same Windows account and installation folder. This replaces the previous uninstaller. Retry removal from Installed apps. Back up your layouts first. If the file remains locked, restart Windows and retry before opening Strider.</p>
    <p>If Windows still reports a permissions error, send support the version shown under Installed apps and a screenshot of the error. Hide private details first.</p>
    <h2 id="previous">Earlier purchases</h2>
    <p>Keep your receipt. If your receipt links to an older build, ask support for help getting the current installer. The free edition will not require a purchase once published. Include the order reference only. Never send a full key, password or card details.</p>
    <h2>Contact support</h2>
    <p>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your Windows and Strider versions, display scaling and steps to reproduce. Blur window titles, account details and private files in screenshots.</p>
  </LegalPage>;
}
