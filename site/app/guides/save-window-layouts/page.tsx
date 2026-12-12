import FeatureLanding, { landingMetadata } from '../../components/FeatureLanding';

const route = 'guides/save-window-layouts';
export const metadata = landingMetadata(route);
export default function Page() {
  return <FeatureLanding route={route} />;
}
