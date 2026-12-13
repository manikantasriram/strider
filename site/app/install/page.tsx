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
    <p>For a resizable window that stays outside the strip, try <strong>Automation → Rules → Always tile</strong> for that app. Remove the rule if tool panels move unexpectedly. It cannot control administrator windows.</p>
    <h2>What you need</h2>
    <p>Windows 10 version 2004 (build 19041) or later, or Windows 11, on an x64 PC. Strider uses Microsoft Edge WebView2 Runtime for Settings. Multi-monitor profiles are in beta.</p>
    <div className="cta-row">
      {STORE_URL && <a className="btn btn-primary" href={STORE_URL}>Download for Windows</a>}
      <a className={STORE_URL ? 'btn' : 'btn btn-primary'} href="/#demo">Try the browser demo</a>
    </div>
    <h2>After purchase</h2>
    <p>Install from Microsoft Store, open Strider from Start, and choose two open apps in Home. Microsoft handles updates. Turn on startup only if you want Strider to run at sign-in.</p>
    <p>Moving from an older version? <a href="/support/#previous">Read this before paying again.</a> For removal help, see <a href="/support/#uninstall">uninstalling Strider</a>.</p>
  </LegalPage>;
}
