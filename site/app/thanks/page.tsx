import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Support for previous Strider orders',
  robots: { index: false, follow: false },
};

export default function Thanks() {
  return <LegalPage title="Support for previous Strider orders" intro="Strider is transitioning to a free and open-source edition.">
    <p>New purchases are no longer available. If you previously purchased Strider, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order reference for support.</p>
    <p><a href="/install/">See current installer and release information</a></p>
  </LegalPage>;
}
