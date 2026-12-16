import { Monitor } from 'lucide-react';
import { CHECKOUT_URL, PRICE, PURCHASE_URL } from '../site';

export function DownloadButtons({ size = '' }: { size?: string }) {
  return (
    <a className={'btn btn-primary ' + size} href={PURCHASE_URL}>
      <Monitor aria-hidden />{CHECKOUT_URL ? 'Buy Strider · $' + PRICE : 'Get Strider for Windows'}
    </a>
  );
}
