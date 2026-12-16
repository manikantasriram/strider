import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Find your installer',
  robots: { index: false, follow: false },
};

export default function Thanks() {
  return <LegalPage title="Check your email for Strider" intro="Dodo Payments sends the installer link once your payment completes.">
    <p>Look for a receipt at the email address you used in checkout. It includes access to your download in the Dodo Payments customer portal.</p>
    <p>Check spam or promotions if you do not see it. For help with a completed order, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the order reference.</p>
    <p><a href="/install/">Read the Windows installation guide</a></p>
  </LegalPage>;
}
