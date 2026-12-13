import { Monitor } from 'lucide-react';
import { STORE_URL } from '../site';

export function DownloadButtons({ size = '' }: { size?: string }) {
  return <a className={'btn btn-primary ' + size} href="/install/">
    <Monitor aria-hidden />{STORE_URL ? 'Get Strider' : 'Store launch details'}
  </a>;
}
