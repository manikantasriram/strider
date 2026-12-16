import { LegalPage } from '../components/Chrome';
export const metadata = { title:'Strider 1.0 release notes', description:'Learn about direct Windows installer, app triggers, adaptive widths and linked monitors.', alternates:{canonical:'/release-notes/'} };
export default function ReleaseNotes() {
  return <LegalPage title="What’s new in Strider">
    <h2>1.0 · Windows release</h2>
    <p>Strider 1.0 includes the workspace features from earlier releases, a tighter settings layout for large displays and a per-user Windows installer. The seven-day trial starts at first launch. Dodo Payments supplies licence keys.</p>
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
