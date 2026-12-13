import { Monitor } from 'lucide-react';
import { STORE_URL } from '../site';

export function DownloadButtons({ size = '' }: { size?: string }) {
  return <a className={'btn btn-primary ' + size} href={STORE_URL || "/install/"}>
    <Monitor aria-hidden />{STORE_URL ? 'Download for Windows' : 'Store launch details'}
  </a>;
}
