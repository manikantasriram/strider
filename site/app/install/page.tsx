import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { Compatibility } from '../components/StriderPricing';
import { CHECKOUT_URL, PRICE } from '../site';
import { DownloadButtons } from '../components/GetButtons';
import '../direct.css';

export const metadata: Metadata = {
  title: 'Strider for Windows · Installer and app compatibility',
  description: 'Check Windows requirements, known limitations for Adobe creative apps and purchase availability before buying Strider.',
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return <LegalPage title="Install Strider for Windows" intro="Strider 1.0 · Windows x64">
    <p>{CHECKOUT_URL ? `Strider costs $${PRICE} USD once. Dodo Payments emails a download link after a completed purchase.` :
      `Strider will cost $${PRICE} USD once. Checkout opens when the Windows installer is ready.`}</p>
    <Compatibility />
    <h2>Apps we checked</h2>
    <p>Quick Pair resized <strong>Notepad, Paint, Chrome, Microsoft Edge, Firefox, Visual Studio Code and PowerShell ISE</strong> across automated Windows Server 2025 desktop tests. We measured each window at two different widths. Results vary with the app version, startup state and display. PowerShell ISE didn’t appear in every run.</p>
    <p><strong>Firefox stayed full width in one first-run test.</strong> Its main window resized after startup in a repeat test. If this happens, finish the welcome screens, restore the window and try Pair windows again.</p>
    <p>For a resizable window that stays outside the strip, try <strong>Automation → Rules → Always tile</strong> for that app. Remove the rule if tool panels move unexpectedly. It cannot control administrator windows.</p>
    <h2>What you need</h2>
    <p>Windows 10 version 2004 (build 19041) or later, or Windows 11, on an x64 PC. Strider uses Microsoft Edge WebView2 Runtime for Settings. Multi-monitor profiles are in beta. Windows in S mode does not support this standalone installer.</p>
    <div className="cta-row">
      {CHECKOUT_URL && <DownloadButtons />}
      <a className={CHECKOUT_URL ? 'btn' : 'btn btn-primary'} href="/#demo">Try the browser demo</a>
    </div>
    <h2>After purchase</h2>
    <p>Download the installer from your Dodo receipt or customer portal, extract it if it arrives in a ZIP, then run Setup. Open Strider from Start and choose two open apps in Home. Check release notes for updates and use your purchase email to get your download again. Turn on startup only if you want Strider to run at sign-in.</p>
    <p>Moving from an older version? <a href="/support/#previous">Read this before paying again.</a> For removal help, see <a href="/support/#uninstall">uninstalling Strider</a>.</p>
  </LegalPage>;
}
