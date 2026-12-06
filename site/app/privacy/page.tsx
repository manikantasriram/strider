import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, PROVIDER, PROVIDER_START, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'Strider collects no personal data. Licence checks send only the licence key and a device name.',
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="6 December 2026">
      <p style={{ marginTop: 24 }}>
        Strider is a window manager for Windows, made by {AUTHOR}. This policy covers the Strider app (from the Microsoft Store or the direct
        download) and this website. The short version: Strider does not collect personal data.
      </p>

      <h2>The app</h2>
      <ul>
        <li>Strider has no analytics, telemetry, advertising or tracking of any kind.</li>
        <li>It reads window titles and positions on your PC only to arrange your windows. That information never leaves your PC.</li>
        <li>
          Your settings and saved layouts are stored on your PC, in <code>%APPDATA%\Strider</code> and <code>%LOCALAPPDATA%\Strider</code>.
        </li>
        <li>
          <strong>Licence checks.</strong> When you activate, check or deactivate a licence, Strider sends the licence key and a device name (so you can
          tell your two activations apart) to {PROVIDER}, which sells and manages licences for us, over an encrypted connection. Nothing else is sent. During the free
          trial Strider does not go online at all.
        </li>
      </ul>

      <h2>Buying a licence</h2>
      <p>
        Purchases are handled by {PROVIDER}, which acts as the merchant of record. When you buy, {PROVIDER_START} collects your name, email address,
        billing country and payment details to take the payment, calculate tax and send your receipt and licence key. We receive your name, email
        address and order details so we can help with support and refunds. We never see your card details. {PROVIDER_START}’s own privacy policy applies
        to the checkout.
      </p>

      <h2>The Microsoft Store</h2>
      <p>
        If you install Strider from the Microsoft Store, Microsoft handles the download and updates under its own privacy statement. Microsoft may share
        aggregated install and crash statistics with developers; Strider adds nothing to this.
      </p>

      <h2>This website</h2>
      <p>
        The site is hosted by Vercel and uses Vercel Web Analytics, which counts page views without cookies and without storing personal data. Your
        light or dark theme choice is saved in your browser’s local storage and never sent anywhere. Vercel keeps standard server logs, such as IP
        addresses, for security for a short time.
      </p>

      <h2>Email</h2>
      <p>
        If you email {SUPPORT_EMAIL}, we use your message and address only to reply, and we delete support conversations when they are no longer
        needed.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask us what we hold about you (usually just your order), ask for a copy, or ask us to delete it, by emailing {SUPPORT_EMAIL}. We do not
        sell or share personal data, and we do not knowingly collect data from children.
      </p>

      <h2>Changes</h2>
      <p>If this policy changes, the new version will be posted here with a new date.</p>
    </LegalPage>
  );
}
