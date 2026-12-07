import FeatureLanding, { landingMetadata } from '../../components/FeatureLanding';

const route = 'vs/glazewm-komorebi';
export const metadata = landingMetadata(route);
export default function Page() {
  return <FeatureLanding route={route} />;
}
