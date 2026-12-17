import { LegalPage } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';
export const metadata = { title:'Privacy policy', description:'How Strider uses window titles, shortcuts and local layout data, plus website analytics, Dodo Payments purchases and privacy controls.', alternates:{canonical:'/privacy/'} };

export default function Privacy() {
  return <LegalPage title="Privacy policy" updated="17 December 2026" intro="This policy covers Strider 1.0 for Windows, this website and support from the developer.">
    <h2>What the Windows app uses</h2>
    <p>{AUTHOR} develops Strider. The app runs at your user level and reads information about other desktop windows to move, identify and restore them. It uses window titles, executable names, window classes and identifiers, positions, display settings and the focused window. Titles can include a document name or a website title.</p>
    <p>Strider listens for configured keyboard shortcuts, pointer movement, scrolling and supported touchpad gestures to arrange windows. It does not record a history of typed text or send your keystrokes, window titles, layout data or desktop screenshots to the developer. Strider has no in-app advertising or usage analytics.</p>
    <h2>Local storage and controls</h2>
    <p>Preferences, named layouts, session and recovery data and diagnostic logs stay in your Windows user profile. Saved arrangements can include app names and window titles. The embedded settings view keeps local preferences such as favorites. Local files use Windows account permissions. Anyone with access to your account may be able to read them.</p>
    <p>Use the eye button to mask window titles in the interface. This does not redact previously saved data. Delete workspaces in Workspaces, remove links under Automation, disable session restore in Settings or quit from the tray to stop window management. Settings → About shows the preferences file location. To remove retained files, quit Strider and delete only the Strider data you no longer need after backing up your layouts.</p>
    <h2>Dodo Payments</h2>
    <p>Dodo Payments processes checkout and emails your licence key. Strider uses a local Windows installation identifier to protect trial and activation records. When migrating old records it may also read hardware identifiers locally. Trial timestamps are retained in your Windows profile and registry after uninstall. For activation, Strider sends the key and a generic device label to Dodo Payments. Periodic checks and deactivation send the key and activation ID. Strider does not collect payment card details or require a separate app account.</p>
    <h2>Update checks</h2>
    <p>When automatic updates are enabled, Strider contacts this site at startup and every six hours to check your selected release channel. These requests expose your IP address to the hosting provider. The app verifies the release and can save a pending installer in your Windows user profile. You can change this in Settings → About.</p>
    <h2>Website and support</h2>
    <p>Vercel hosts this site and processes network information such as IP addresses and browser requests to deliver pages and protect the service. Web Analytics and Speed Insights measure page traffic and performance. When enabled, we count demo interactions, download clicks and checkout link clicks. We strip query strings and fragments from analytics page URLs. A browser setting remembers the theme. You can clear this in your browser. See <a href="https://vercel.com/legal/privacy-policy">Vercel’s privacy policy</a>.</p>
    <p>If you email us, we use your email address and the information you provide to respond. Remove private details from screenshots. Support and prior purchase records are retained only as needed to resolve requests, honor purchases and meet applicable recordkeeping obligations. We do not sell personal data. Providers may process information outside your country. We may disclose information where required by law.</p>
    <h2>Privacy requests</h2>
    <p>To ask about access, correction or deletion of information we hold, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We cannot access files stored only on your device. For data collected during checkout, contact Dodo Payments.</p>
  </LegalPage>;
}
