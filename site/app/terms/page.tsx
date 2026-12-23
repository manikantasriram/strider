import { LegalPage } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';

export const metadata = {
  title: 'License and previous purchases',
  description: 'Strider open-source licensing and support for previous purchases.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return <LegalPage title="License and previous purchases">
    <p>Strider is a Windows utility by {AUTHOR}. The upcoming free edition is licensed under the MIT License. The previously distributed installer remains a legacy trial build until its replacement is published.</p>
    <h2>Open-source license</h2>
    <p>The source code will be available under the <a href="https://github.com/manikantasriram/strider/blob/main/LICENSE">MIT License</a> once the release is published. No activation or subscription is required for the new edition.</p>
    <h2>Support for previous purchases</h2>
    <p>Previous purchases and refund requests remain subject to their original transaction terms and applicable consumer rights. For assistance, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order reference. Do not post payment information publicly.</p>
  </LegalPage>;
}
