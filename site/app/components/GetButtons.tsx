import { Download } from 'lucide-react';
import { DOWNLOAD_URL } from '../site';

export function DownloadButtons({ size = '' }: { size?: string }) {
  return <a className={'btn btn-primary ' + size} href={DOWNLOAD_URL} download>
    <Download aria-hidden />Download for Windows
  </a>;
}
