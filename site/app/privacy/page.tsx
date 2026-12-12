import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, PROVIDER, PROVIDER_START, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'See what stays on your PC and what Dodo Payments processes when you purchase, activate, or check a Strider licence.',
  alternates: { canonical: '/privacy/' },
};

const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="7 December 2026"
      intro="The short version: Strider works on your PC and keeps your data there. It has no analytics, no tracking and no account. The only time it goes online is to check a licence key."
    >
      <h2>At a glance</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">What</th>
            <th scope="col">Where it goes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Your windows: titles, apps, positions, layouts</td>
            <td>Nowhere. Used on your PC only to arrange windows.</td>
          </tr>
          <tr>
            <td>Settings, saved layouts, crash log</td>
            <td>Files on your PC. Never uploaded.</td>
          </tr>
          <tr>
            <td>Licence key and a device name</td>
            <td>{PROVIDER}, only when you activate, check or deactivate a licence.</td>
          </tr>
          <tr>
            <td>Name, email, country, payment details</td>
            <td>{PROVIDER}, when you buy. We never see your card.</td>
          </tr>
          <tr>
            <td>Emails you send us</td>
            <td>Our support inbox, used only to reply.</td>
          </tr>
        </tbody>
      </table>

      <h2>Who we are</h2>
      <p>
        Strider is made by {AUTHOR}, an independent developer, who is responsible for the personal data described here. You can reach us at {mail}.
        This policy covers the Strider app for Windows and this website.
      </p>

      <h2>The app</h2>
      <ul>
        <li>Strider has no analytics, telemetry, advertising, crash uploads or tracking of any kind.</li>
        <li>
          It reads window titles, app names and positions on your PC only to arrange your windows and show them in its settings. That information never
          leaves your PC.
        </li>
        <li>
          It stores, on your PC only: your settings and licence status in <code>%APPDATA%\Strider</code>, your layout and saved layouts in{' '}
          <code>%LOCALAPPDATA%\Strider</code>, the trial start date in the Windows registry (<code>HKCU\Software\Strider</code>), and, if it ever
          crashes, a <code>crash.log</code> with technical details. You can delete these at any time; uninstalling Strider removes the app.
        </li>
        <li>During the free trial Strider does not go online at all.</li>
      </ul>

      <h3>Licence checks</h3>
      <p>
        When you activate a licence, Strider sends the licence key and your PC’s name (so you can tell which PC holds the licence) to {PROVIDER}, which
        sells and manages licences for us. About once a day, and when you deactivate, it sends the licence key and the activation id that {PROVIDER}{' '}
        returned. Every request is encrypted (HTTPS). Nothing else is sent: no window data, no files, no usage.
      </p>

      <h2>Buying a licence</h2>
      <p>
        Purchases are handled by {PROVIDER}, which acts as the merchant of record: it is the seller, and it takes the payment, works out sales tax or
        VAT, sends your receipt and creates your licence key. To do that, {PROVIDER_START} collects your name, email address, billing country and
        payment details. {PROVIDER_START}’s own privacy policy applies to the checkout.
      </p>
      <p>
        We receive your name, email address, country and order details from {PROVIDER} so we can help with support, licence problems and refunds. We
        never see or store your card details.
      </p>
      <p>
        After paying you return to our <a href="/thanks/">thank-you page</a> with your licence key in the address. The page shows the key in
        your browser, then removes it from the address. It is not sent to us or to anyone else from that page.
      </p>

      <h2>This website</h2>
      <ul>
        <li>The site uses no cookies and no advertising or tracking scripts.</li>
        <li>Fonts are served from this site, so visiting it does not contact Google or any other font service.</li>
        <li>Your light or dark theme choice is kept in your browser’s local storage and never sent anywhere.</li>
        <li>
          The site is hosted by Vercel, which keeps standard server logs (such as IP address and browser type) for a short time for security and to
          keep the site running.
        </li>
        <li>
          We count page views with Vercel Web Analytics and measure how fast pages load with Vercel Speed Insights. Both work without cookies and
          do not identify you. We remove query strings and fragments from analytics URLs. Visits to the installation checklist help estimate download interest. When interaction counts are enabled, we also count clicks on the demo, installer and checkout. These counts do not tell us whether you installed Strider.
        </li>
      </ul>

      <h2>Email</h2>
      <p>
        If you email {mail}, we use your message and address only to reply. The mailbox is hosted by Google (Gmail). We delete support conversations
        when they are no longer needed, and at the latest two years after the last message.
      </p>

      <h2>Who we share data with</h2>
      <p>We do not sell or rent personal data, and we do not share it for advertising. We use only these services, each for the purpose stated:</p>
      <ul>
        <li>
          <strong>{PROVIDER}</strong>: payments, tax, receipts and licence keys.
        </li>
        <li>
          <strong>Vercel</strong>: hosting this website.
        </li>
        <li>
          <strong>Google (Gmail)</strong>: our support mailbox.
        </li>
      </ul>
      <p>We may also disclose data if the law requires it.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Order records: as long as tax and accounting law requires, usually up to eight years.</li>
        <li>Licence records: for as long as your licence is active, so it keeps working.</li>
        <li>Support emails: until they are no longer needed, and at most two years after the last message.</li>
      </ul>

      <h2>Why we may use it</h2>
      <p>
        We use order and licence data to provide the licence you bought (a contract with you), to meet tax and accounting law (a legal obligation), and
        to keep the licence system free from abuse (our legitimate interest). We use support emails to answer you.
      </p>

      <h2>Your rights</h2>
      <p>
        Wherever you live, you can ask us what personal data we hold about you (usually just your order), ask for a copy, ask us to correct it, or ask
        us to delete it, by emailing {mail}. We answer within 30 days. Depending on where you live, laws such as the GDPR and UK GDPR, India’s Digital
        Personal Data Protection Act 2023 and the California Consumer Privacy Act give you these rights, and you can also complain to your local data
        protection authority.
      </p>

      <h2>International transfers</h2>
      <p>
        {PROVIDER}, Vercel and Google may process data in countries other than yours, including the United States and India. They protect it with
        safeguards such as standard contractual clauses.
      </p>

      <h2>Security</h2>
      <p>
        Every connection the app and this site make is encrypted. The licence file on your PC is signed so it cannot be edited or copied to another
        PC. We keep the personal data we hold to the minimum needed.
      </p>

      <h2>Children</h2>
      <p>Strider is not directed at children, and we do not knowingly collect data from anyone under 16.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the new version will be posted here with a new date. Significant changes will also appear in the release notes.</p>

      <h2>Contact</h2>
      <p>Questions about privacy, or a request about your data: {mail}.</p>
    </LegalPage>
  );
}
