import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { APP_VERSION, DOWNLOAD_URL, TRIAL_DAYS, PRICE } from '../site';

export const metadata: Metadata = {
  title: 'Install Strider and set up Quick Pair',
  description: 'Verify the Windows installer and arrange your first two windows.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/install/' },
};

export default function Install() {
  return <LegalPage title="Set up your first pair" intro="Look for the Strider installer in your browser’s Downloads list. If it didn’t start, use the link below.">
    <div className="cta-row"><a className="btn btn-primary" href={DOWNLOAD_URL} download>Download v{APP_VERSION} again</a>
      <a className="btn" href="/guide/#install">Installation help</a></div>
    <h2>1. Check the installer</h2>
    <p>Use a Windows 10 (1809 or newer) or Windows 11 x64 PC. The installer is unsigned, so Windows may show a SmartScreen warning. Check the file against the <a href="/downloads/SHA256SUMS.txt">published SHA-256</a>. If the values differ, stop and <a href="/support/">contact support</a>.</p>
    <p>From your Downloads folder, run this in PowerShell.</p>
    <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><code>{'Get-FileHash .\\Strider_'+APP_VERSION+'_x64-setup.exe -Algorithm SHA256'}</code></pre>
    <h2>2. Start with two apps</h2>
    <p>Run the verified installer. Open a browser and a document on the same monitor. Find Strider in the system tray and open Settings → Windows. Start in Strip mode with both windows unpinned.</p>
    <h2>3. Make room for your work</h2>
    <p>Choose the document on the left and the browser on the right. Choose Wide left and click Pair windows. Press Ctrl+Alt+U to undo with the default shortcuts, or <a href="/guides/save-window-layouts/">save this arrangement</a> below the strip.</p>
    <p>All features are free for {TRIAL_DAYS} days from first launch. There’s no automatic charge. <a href="/#pricing">Keep using Strider for ${PRICE} once.</a></p>
  </LegalPage>;
}
