import { DownloadButtons } from './GetButtons';

export default function LaunchActions({ location }: { location: 'demo' | 'closing' }) {
  return (
    <div className={'cta-row launch-actions launch-actions-' + location}>
      <DownloadButtons />
      <a href="/install/#compatibility" className="btn">Check compatibility</a>
    </div>
  );
}
