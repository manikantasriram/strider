import { LegalPage } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';

export const metadata = {
  title: 'Purchase terms and refunds',
  description: 'Purchase, download, compatibility and refund information for Strider.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return <LegalPage title="Purchase terms and refunds">
    <p>Strider is a Windows utility by {AUTHOR}. Check <a href="/install/">system requirements and app compatibility</a> before purchasing.</p>
    <h2>Purchase and delivery</h2>
    <p>Strider is a one-time purchase with no subscription or desktop trial. Dodo Payments handles checkout and shows the final price, currency and applicable taxes before payment. A completed purchase gives you access to the Windows installer through your Dodo receipt or customer portal.</p>
    <h2>Refunds and earlier purchases</h2>
    <p>Use your Dodo Payments receipt to get help with a payment or refund request. For help with a previous Strider purchase, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the order reference. These terms do not limit your statutory rights.</p>
  </LegalPage>;
}
