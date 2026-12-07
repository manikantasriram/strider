import FeatureLanding, { landingMetadata } from '../../components/FeatureLanding';

const route = 'features/bento-grid';
export const metadata = landingMetadata(route);
export default function Page() {
  return <FeatureLanding route={route} />;
}
