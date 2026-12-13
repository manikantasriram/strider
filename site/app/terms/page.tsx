import { LegalPage } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';
export const metadata = { title:'Purchase terms and refunds', description:'Microsoft Store purchase, updates, compatibility, older purchases and refund requests for Strider.', alternates:{canonical:'/terms/'} };

export default function Terms() {
  return <LegalPage title="Purchase terms and refunds" updated="13 December 2026">
    <p>Strider is a Windows desktop utility by {AUTHOR}. This page describes the Microsoft Store edition. Microsoft’s Store terms and the applicable licence shown with your purchase govern your use of that edition.</p>
    <h2>Before buying</h2>
    <p>Check <a href="/install/#compatibility">compatibility and system requirements</a> first. Some apps cannot be tiled reliably. You can explore a simulation in the <a href="/#demo">browser demo</a>.</p>
    <h2>One-time purchase</h2>
    <p>Purchase and install the app through Microsoft Store when available. There is no desktop trial or recurring subscription. The Microsoft Store listing shows the final price, currency and applicable taxes for your market. Access and device limits follow the Store terms associated with your Microsoft account.</p>
    <h2>Updates and refunds</h2>
    <p>Use Microsoft Store to update or reinstall. For purchases made through Microsoft, open <a href="https://account.microsoft.com/billing/orders">Microsoft order history</a> and check whether you can request a refund. Microsoft determines eligibility subject to applicable law. This page does not limit your statutory rights.</p>
    <h2>Earlier purchases</h2>
    <p>Earlier purchases keep their original terms. Existing receipts and keys do not automatically transfer to Microsoft Store. Before purchasing again, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order reference. Keep your full key and payment details private.</p>
    <p>See the <a href="/privacy/">privacy policy</a> for data use and controls.</p>
  </LegalPage>;
}
