import FeatureLanding, { landingMetadata } from '../../components/FeatureLanding';

const route = 'vs/paperwm-for-windows';
export const metadata = landingMetadata(route);
export default function Page() {
  return <FeatureLanding route={route} />;
}
