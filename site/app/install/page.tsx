import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { Compatibility } from '../components/StriderPricing';
import { INSTALLER_SHA256, PRICE } from '../site';
import { DownloadButtons } from '../components/GetButtons';
import '../direct.css';

export const metadata: Metadata = {
  title: 'Download Strider for Windows 11 and 10 (x64)',
  description: 'Download the 7-day trial of Strider 1.0.0, verify the installer checksum and check compatibility with your Windows apps.',
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return <LegalPage title="Install Strider for Windows" intro="Strider 1.0.0 · Build 2 · Windows x64">
    <p>Download Strider without a card. The seven-day trial starts at download. Setup uses the creation time of the installer on this PC. Reinstalling keeps the original trial date. A licence costs ${PRICE} USD once for one PC.</p>
    <div className="cta-row"><DownloadButtons /><a className="btn" href="/#demo">Try the browser demo</a></div>
    <p>Run Setup and open Strider from Start. If your copy of 1.0.0 has no Updates section, run this installer once over the existing copy. Use the same Windows account and installation folder to keep your layouts.</p>
    <p><strong>Unsigned installer.</strong> Windows may warn you about an unknown publisher or block installation. Keep your security protections on. Check the file before running it.</p>
    <h2 id="updates">Automatic updates</h2>
    <p>Open Settings → About → Updates. By default, Strider checks at startup and every six hours, verifies the release signature and downloads new builds. Choose Quit Strider from the tray to install a pending update. Closing Settings leaves Strider running. You can also select Update and restart when an update is available.</p>
    <details><summary>Installer security and SHA-256</summary><p>In PowerShell, run <code>Get-FileHash .\Strider_1.0.0_x64-setup.exe</code> from your download folder. Compare the result with the SHA-256 below. If it differs, delete the file and contact support.</p><code style={{overflowWrap:'anywhere',whiteSpace:'normal'}}>{INSTALLER_SHA256}</code></details>
    <Compatibility />
    <h2>Apps we checked</h2>
    <p>Quick Pair resized <strong>Notepad, Paint, Chrome, Microsoft Edge, Firefox, Visual Studio Code and PowerShell ISE</strong> across automated Windows Server 2025 desktop tests. We measured each window at two different widths. Results vary with the app version, startup state and display. PowerShell ISE didn’t appear in every run.</p>
    <p><strong>Firefox stayed full width in one first-run test.</strong> Its main window resized after startup in a repeat test. If this happens, finish the welcome screens, restore the window and try Pair windows again.</p>
    <p>For a resizable window that stays outside the strip, try <strong>Automation → Rules → Always tile</strong> for that app. Remove the rule if tool panels move unexpectedly. It cannot control administrator windows.</p>
    <h2>Using two screens</h2>
    <p>On Windows 11, we moved a test window between two 1920 × 1080 displays and back. The primary screen used 125% scaling and the second used 100%. <a href="/guide/#two-displays">Try it on your desk</a>. Automatic layout recovery after disconnecting a dock is still in beta.</p>
    <h2>What you need</h2>
    <p>Windows 10 version 2004 (build 19041) or later, or Windows 11, on an x64 PC. Strider uses Microsoft Edge WebView2 Runtime for Settings. Multi-monitor profiles are in beta. Windows in S mode does not support this standalone installer.</p>
    <h2>Activate a licence</h2>
    <p>After seven days, tiling pauses. <a href="/#pricing">Buy a licence</a> and enter the key from Dodo Payments in Settings → Licence. To move to another PC, choose Release PC on the first computer before uninstalling.</p>
    <p>Moving from an older version? <a href="/support/#previous">Read this before paying again.</a> For removal help, see <a href="/support/#uninstall">uninstalling Strider</a>.</p>
  </LegalPage>;
}
