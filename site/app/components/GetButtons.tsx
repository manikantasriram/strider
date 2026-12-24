import { ArrowUpRight } from 'lucide-react';
import { DOWNLOAD_URL } from '../site';

/** Direct download of the verified free-edition RC1 installer. */
export function DownloadButtons({ size = '' }: { size?: string }) {
  return <a className={'btn btn-primary ' + size} href={DOWNLOAD_URL}>
    Download free RC1 for Windows <ArrowUpRight aria-hidden />
  </a>;
}
