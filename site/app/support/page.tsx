import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';
import WindowsSettings from './WindowsSettings';
import './support.css';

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
    <p>For the Store edition, open Start, right-click <strong>Strider</strong> and choose <strong>Uninstall</strong>. Confirm if Windows asks.</p>
    <WindowsSettings />
    <details className="older-installer">
      <summary>Getting a permissions error with the 2.0.9 installer?</summary>
      <p>Quit Strider from the system tray and try again. Closing Settings leaves the tray app running.</p>
      <p>If version 2.0.9 still shows “Insufficient permissions to close Strider”, back up your layouts before using this workaround. We tested this on a clean Windows account with the original 2.0.9 installer. For any other version, skip these steps and contact support.</p>
      <ol>
        <li>Close the failed uninstall window. Quit Strider from the tray. Continue only if Task Manager shows no <code>strider-app.exe</code> running.</li>
        <li>Open <code>%LOCALAPPDATA%\Strider</code> in File Explorer. Turn on File name extensions. Check that both <code>strider-app.exe</code> and <code>uninstall.exe</code> are present. If either file is missing, stop and contact support before renaming anything.</li>
        <li>Rename only <code>strider-app.exe</code> to <code>strider-app.exe.previous</code>. If that name already exists or Windows blocks the rename, stop and contact support.</li>
        <li>Retry Uninstall in Windows Settings → Apps. If it fails, close the uninstaller and rename the file back to <code>strider-app.exe</code>. Never overwrite another file.</li>
        <li>After Windows confirms removal and Strider disappears from Installed apps, you can remove the single <code>strider-app.exe.previous</code> file you renamed if it remains.</li>
      </ol>
      <p>If the steps don’t match your installation or the error returns, send support your version and a screenshot of Show details. Leave your settings and unrelated Windows processes alone.</p>
    </details>
    <h2 id="previous">Earlier purchases</h2>
    <p>Keep your receipt. A purchase made before the Store edition does not automatically transfer to your Microsoft account. Contact support before buying again. Include the order reference only. Never send a full key, password or card details.</p>
    <h2>Talk to the developer</h2>
    <p>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your Windows and Strider versions, display scaling and steps to reproduce. Blur window titles, account details and private files in screenshots.</p>
  </LegalPage>;
}
