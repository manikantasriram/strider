import type { Metadata } from 'next';
import { Footer, Header } from '../components/Chrome';
import { LicenceKey } from './LicenceKey';

// Where the checkout sends buyers back to. The licence key arrives in the
// address (?license_key=...&status=succeeded) and is shown by LicenceKey in
// the browser only: it is never sent anywhere from this page.
export const metadata: Metadata = {
  title: 'Thank you',
  description: 'Your Strider licence key and how to activate it.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/thanks/' },
};

export default function Thanks() {
  return (
    <>
      <Header />
      <main id="main" className="doc">
        <div className="wrap" style={{ maxWidth: 780 }}>
          <LicenceKey />
        </div>
      </main>
      <Footer />
    </>
  );
}
