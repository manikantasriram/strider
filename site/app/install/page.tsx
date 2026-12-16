import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { Compatibility } from '../components/StriderPricing';
import { INSTALLER_SHA256, PRICE } from '../site';
import { DownloadButtons } from '../components/GetButtons';
import '../direct.css';

export const metadata: Metadata = {
  title: 'Strider for Windows · Installer and app compatibility',
  description: 'Check Windows requirements, known limitations for Adobe creative apps and purchase availability before buying Strider.',
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return <LegalPage title="Install Strider for Windows" intro="Strider 1.0 · Windows x64">
    <p>Download Strider without a card. The seven-day trial starts when you first open the app. A licence costs ${PRICE} USD once for one PC.</p>
    <div className="cta-row"><DownloadButtons /><a className="btn" href="/#demo">Try the browser demo</a></div>
    <p>Run Setup and open Strider from Start. To update a previous direct installation of 1.0, run Setup over it. Quit the old tray app first if possible. Your layouts are kept.</p>
    <details><summary>Installer security and SHA-256</summary><p>The installer is unsigned. Windows may display an unknown publisher warning. Check the file against this SHA-256 before installing. If it differs, delete the file and contact support.</p><code style={{overflowWrap:'anywhere',whiteSpace:'normal'}}>{INSTALLER_SHA256}</code></details>
    <Compatibility />
    <h2>Apps we checked</h2>
    <p>Quick Pair resized <strong>Notepad, Paint, Chrome, Microsoft Edge, Firefox, Visual Studio Code and PowerShell ISE</strong> across automated Windows Server 2025 desktop tests. We measured each window at two different widths. Results vary with the app version, startup state and display. PowerShell ISE didn’t appear in every run.</p>
    <p><strong>Firefox stayed full width in one first-run test.</strong> Its main window resized after startup in a repeat test. If this happens, finish the welcome screens, restore the window and try Pair windows again.</p>
    <p>For a resizable window that stays outside the strip, try <strong>Automation → Rules → Always tile</strong> for that app. Remove the rule if tool panels move unexpectedly. It cannot control administrator windows.</p>
    <h2>What you need</h2>
    <p>Windows 10 version 2004 (build 19041) or later, or Windows 11, on an x64 PC. Strider uses Microsoft Edge WebView2 Runtime for Settings. Multi-monitor profiles are in beta. Windows in S mode does not support this standalone installer.</p>
    <h2>Activate a licence</h2>
    <p>After seven days, tiling pauses. <a href="/#pricing">Buy a licence</a> and enter the key from Dodo Payments in Settings → Licence. To move to another PC, choose Release PC on the first computer before uninstalling.</p>
    <p>Moving from an older version? <a href="/support/#previous">Read this before paying again.</a> For removal help, see <a href="/support/#uninstall">uninstalling Strider</a>.</p>
  </LegalPage>;
}
