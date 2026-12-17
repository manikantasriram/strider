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
    <p>The trial lasts seven days from download with no automatic charge. A one-time $12 USD licence covers one PC. Tiling pauses after the trial until activation. After activation, Strider needs a successful online licence check at least once every seven days. Dodo Payments handles checkout and shows the final price, currency and applicable taxes before payment. A completed purchase gives you a licence key by email.</p>
    <h2>Refunds and earlier purchases</h2>
    <p>Use your Dodo Payments receipt to get help with a payment or refund request. For help with a previous Strider purchase, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the order reference. These terms do not limit your statutory rights.</p>
  </LegalPage>;
}
