import { LegalPage } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';

export const metadata = {
  title: 'License and previous purchases',
  description: 'Strider open-source licensing and support for previous purchases.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return <LegalPage title="License and previous purchases">
    <p>Strider is a Windows utility by {AUTHOR}. Strider 1.0.0 Free Edition RC1 is publicly available under the MIT License. Older release installers are legacy trial builds.</p>
    <h2>Open-source license</h2>
    <p>The source code is publicly available under the <a href="https://github.com/manikantasriram/strider/blob/main/LICENSE">MIT License</a>. Free Edition RC1 requires no activation, subscription or payment.</p>
    <h2>Support for previous purchases</h2>
    <p>Previous purchases and refund requests remain subject to their original transaction terms and applicable consumer rights. For assistance, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order reference. Do not post payment information publicly.</p>
  </LegalPage>;
}
