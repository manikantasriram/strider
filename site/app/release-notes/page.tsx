import { LegalPage } from '../components/Chrome';
export const metadata = { title:'Strider 1.0 release notes', description:'See Strider 1.0 Build 1 changes for Windows, including automatic updates, recovery after a failed upgrade, tray removal and trial timing.', alternates:{canonical:'/release-notes/'} };
export default function ReleaseNotes() {
  return <LegalPage title="What’s new in Strider">
    <h2>1.0 · Build 1 · 17 December 2026</h2>
    <p>The <a href="/install/">Windows x64 installer</a> includes automatic updates. Earlier direct installations without an Updates section need this installer once. The seven-day trial starts at download. Dodo Payments supplies licence keys.</p>
    <h3>Updates and recovery</h3>
    <ul>
      <li>Check for updates from Settings → About. Automatic checks run at startup and every six hours.</li>
      <li>Strider verifies each update signature and installer checksum. Setup keeps the previous executable and attempts to restore it if the new build fails its startup check.</li>
      <li>Installed apps and Control Panel can ask the tray process to exit, even after Settings has closed.</li>
    </ul>
    <p>Build 1 has no Windows publisher certificate. <a href="/install/#updates">Read the installation and update guide</a>.</p>
    <h3>Layouts and controls</h3>
    <p>Build a workspace around the apps you use every day.</p>
    <ul>
      <li>Save up to 12 custom presets or pause tiling for a meeting with automatic resume after 15, 30 or 60 minutes.</li>
      <li>Settings cards flow independently on wide screens. Quit Strider from General to exit the tray as well.</li>
      <li>Setup checks the installed file directly and can close a paused tray without using PowerShell.</li>
      <li>Link a saved layout to an app. Opening its first managed window arranges matching open apps.</li>
      <li>Choose Adaptive width to size new windows according to usable screen space and scaling.</li>
      <li>Link workspaces to display configurations, including position and scaling. Multi-monitor support remains in beta.</li>
      <li>Use F11, compact navigation, Quick restore, saved workspaces, Timeline and the command bar.</li>
      <li>Start at sign-in is off by default. Change it in Settings → General.</li>
    </ul>
    <p><a href="/guide/#automation">Set up automation</a> · <a href="/install/#compatibility">Check app compatibility</a></p>
    <h2>Moving from 2.0.9 or earlier</h2>
    <p>The previous editions used a separate installer and purchase system. <a href="/support/#previous">Contact support before repurchasing</a>. Back up your layouts before moving between editions.</p>
  </LegalPage>;
}
