import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { AUTHOR, DEVICES_PER_LICENCE, PROVIDER, SUPPORT_EMAIL, TRIAL_DAYS } from '../site';

export const metadata: Metadata = {
  title: 'Terms and refunds',
  description: 'The Strider licence terms and refund policy: a free trial, a one-time licence for two PCs, and refunds within 14 days.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return (
    <LegalPage title="Terms and refunds" updated="6 December 2026">
      <p style={{ marginTop: 24 }}>
        These terms cover your use of Strider, a window manager for Windows made by {AUTHOR}. By installing or using Strider you agree to them.
      </p>

      <h2>Free trial</h2>
      <p>You can use every feature of Strider free for {TRIAL_DAYS} days. After the trial, Strider needs a licence key to keep arranging windows.</p>

      <h2>Your licence</h2>
      <ul>
        <li>A licence is a one-time purchase. It is personal and lets you use Strider on up to {DEVICES_PER_LICENCE} PCs that you use.</li>
        <li>You can move a licence to a new PC by deactivating it on an old one, or by asking support to free the slot.</li>
        <li>You may not resell, share publicly or redistribute licence keys, or try to get around the licence check.</li>
        <li>
          Strider remains the property of its author. The source code is published for transparency; publishing it does not grant a licence to use it
          without paying.
        </li>
      </ul>

      <h2>Payment</h2>
      <p>
        Orders are processed by {PROVIDER}, our merchant of record, which handles payment, sales tax and VAT, and receipts. Its buyer terms apply to
        the purchase. Prices are shown in US dollars; your bank may convert them.
      </p>

      <h2>Refunds</h2>
      <p>
        If Strider is not right for you, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> within 14 days of your purchase with your order
        email or number, and you will get a full refund. No reason is needed. The licence key is deactivated once the refund is made. Refunds are paid
        back to the original payment method through {PROVIDER}; how long they take to appear depends on your bank.
      </p>

      <h2>Updates and support</h2>
      <p>Bug fixes and updates are delivered through the Microsoft Store or as new downloads from this site. Support is by email, from the developer.</p>

      <h2>No warranty</h2>
      <p>
        Strider is provided as it is. It is built to put every window back when it stops, but we cannot promise it will work with every app or never
        have bugs. To the extent the law allows, our total liability is limited to the amount you paid for your licence. Nothing in these terms limits
        rights you have under consumer law where you live.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
