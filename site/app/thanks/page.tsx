import { LegalPage } from '../components/Chrome';
export const metadata = { title: 'Earlier Strider orders', robots: {index:false, follow:false} };

export default function EarlierOrders() {
  return <LegalPage title="Looking for your receipt?">
    <p>For a purchase made before the Microsoft Store edition, check your original receipt email. <a href="/support/#previous">Get help with an earlier order</a>.</p>
    <p>This page cannot verify a payment. Check your Microsoft account order history for Store purchases.</p>
  </LegalPage>;
}
