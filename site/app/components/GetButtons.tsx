import { ArrowUpRight } from 'lucide-react';

/** Until a verified free installer is published, do not promote the legacy trial download. */
export function DownloadButtons({ size = '' }: { size?: string }) {
  return <a className={'btn btn-primary ' + size} href="/install/">
    Check release availability <ArrowUpRight aria-hidden />
  </a>;
}
