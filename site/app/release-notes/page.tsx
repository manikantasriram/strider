import { LegalPage } from '../components/Chrome';
import { STORE_STATUS } from '../site';
export const metadata = { title:'Strider 1.0 release notes', description:'Learn about the Microsoft Store edition, app triggers, adaptive widths and linked monitors.', alternates:{canonical:'/release-notes/'} };
export default function ReleaseNotes() {
  return <LegalPage title="What’s new in Strider" intro={STORE_STATUS}>
    <h2>1.0 · Store edition</h2>
    <p>The Store edition starts a new version line at 1.0. It includes the earlier 2.0.9 workspace features. Microsoft Store handles purchase, installation, updates and removal through Windows.</p>
    <ul>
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
