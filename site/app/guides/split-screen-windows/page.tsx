import FeatureLanding, { landingMetadata } from '../../components/FeatureLanding';

const route = 'guides/split-screen-windows';
export const metadata = landingMetadata(route);
export default function Page() {
  return <FeatureLanding route={route} />;
}
