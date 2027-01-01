import type { Metadata } from 'next';
import { Doc, Download } from '../components/Chrome';
import { APP_VERSION, INSTALLER_NAME, INSTALLER_SHA256, INSTALLER_SIZE, REPO_URL } from '../site';

export const metadata: Metadata = {
  title: 'Download for Windows 11 and 10',
  description: 'Download Strider for Windows 10 and 11, check the installer, and see which apps work with it.',
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return (
    <Doc title="Install Strider" intro={`Version ${APP_VERSION} for Windows 10 and 11, x64. Free and open source.`}>
      <div className="get"><Download />{INSTALLER_SIZE && <span>{INSTALLER_SIZE}</span>}</div>
      <p>Run the installer, then open Strider from Start. It installs for your account only, so it doesn’t ask for administrator rights.</p>

      <h2 id="warning">Windows will probably warn you</h2>
      <p>The installer has no publisher certificate, so Windows can show “Windows protected your PC”. You can check that your copy is the one published here before you run it. In PowerShell, from your download folder:</p>
      <p><code>Get-FileHash .\{INSTALLER_NAME}</code></p>
      <p>The result should be exactly this. If it isn’t, delete the file.</p>
      <p><code>{INSTALLER_SHA256 || 'Published with the release'}</code></p>

      <h2 id="requirements">What you need</h2>
      <ul>
        <li>Windows 11, or Windows 10 version 2004 or later, on an x64 PC. Windows in S mode can’t run it.</li>
        <li>Microsoft Edge WebView2, for Strider’s own window. Windows 11 includes it.</li>
      </ul>

      <h2 id="updates">Updating</h2>
      <p>Run the new installer over your copy, or let Strider do it. Your settings, shortcuts and saved layouts stay. Strider looks for updates at startup and every six hours, accepts only those with its own signature, and installs them when you quit or when you choose to. Change this under Settings, Updates and help.</p>

      <h2 id="compatibility">Apps that don’t cooperate</h2>
      <ul>
        <li>Photoshop, Premiere Pro and After Effects can resist being resized. If you depend on Strider to arrange them, try it with them first.</li>
        <li>Strider leaves alone full-screen apps, fixed-size dialogs, windows that stay on top and programs running as administrator.</li>
        <li>If a window that can be resized isn’t tiled, add an “Always tile it” rule for that app.</li>
        <li>Run one window manager at a time. Turn off FancyZones, GlazeWM or komorebi first.</li>
      </ul>

      <h2 id="uninstall">Uninstalling</h2>
      <p>Remove Strider from Windows Settings, Apps, Installed apps, like any other program. <a href="/support/#uninstall">What happens to your settings</a>.</p>

      <h2>Build it yourself</h2>
      <p>The <a href={REPO_URL}>source code</a> is on GitHub, with instructions.</p>
    </Doc>
  );
}
