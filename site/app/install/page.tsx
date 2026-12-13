import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { Compatibility } from '../components/StriderPricing';
import { STORE_STATUS, STORE_URL, PRICE } from '../site';
import '../store.css';

export const metadata: Metadata = {
  title: 'Strider for Windows · Microsoft Store and app compatibility',
  description: 'Check Windows requirements, known limitations for Adobe creative apps and Microsoft Store availability before buying Strider.',
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return <LegalPage title={STORE_STATUS} intro="Strider 1.0 · Windows x64">
    <p>{STORE_URL ? 'Microsoft Store shows the price for your region and handles installation.' :
      <>The Store edition is in preparation. The planned price is ${PRICE} USD once. Purchases and installation will open after publication.</>}</p>
    <Compatibility />
    <h2>Apps we checked</h2>
    <p>Quick Pair resized <strong>Notepad, Paint, Chrome, Microsoft Edge, Firefox, Visual Studio Code and PowerShell ISE</strong> across automated Windows Server 2025 desktop tests. We measured each window at two different widths. Results vary with the app version, startup state and display. PowerShell ISE didn’t appear in every run.</p>
    <p><strong>Firefox stayed full width in one first-run test.</strong> Its main window resized after startup in a repeat test. If this happens, finish the welcome screens, restore the window and try Pair windows again.</p>
    <p>For a resizable window that stays outside the strip, try <strong>Automation → Rules → Always tile</strong> for that app. Remove the rule if tool panels move unexpectedly. It cannot control administrator windows.</p>
    <h2>What you need</h2>
    <p>Windows 10 version 2004 (build 19041) or later, or Windows 11, on an x64 PC. Strider uses Microsoft Edge WebView2 Runtime for Settings. Multi-monitor profiles are in beta. Windows in S mode can restrict which apps a saved workspace may open. Open them yourself, then choose <strong>Apply</strong>.</p>
    <div className="cta-row">
      {STORE_URL && <a className="btn btn-primary" href={STORE_URL}>Download for Windows</a>}
      <a className={STORE_URL ? 'btn' : 'btn btn-primary'} href="/#demo">Try the browser demo</a>
    </div>
    <h2>After purchase</h2>
    <p>Install from Microsoft Store, open Strider from Start, and choose two open apps in Home. Microsoft handles updates. Turn on startup only if you want Strider to run at sign-in.</p>
    <p>Moving from an older version? <a href="/support/#previous">Read this before paying again.</a> For removal help, see <a href="/support/#uninstall">uninstalling Strider</a>.</p>
  </LegalPage>;
}
