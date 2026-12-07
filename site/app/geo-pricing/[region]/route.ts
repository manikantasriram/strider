import { LAUNCH_PRICE, LAUNCH_ENDS, PRICE } from '../../site';

const currencies = {"IN": "INR", "BR": "BRL", "ID": "IDR", "PH": "PHP", "MX": "MXN"} as const;
type Region = keyof typeof currencies;

export const dynamic = 'force-static';

export function generateStaticParams() {
  return Object.keys(currencies).map(region => ({ region: region.toLowerCase() }));
}

export async function GET(_: Request, { params }: { params: Promise<{ region: string }> }) {
  const region = (await params).region.toUpperCase() as Region;
  const rate = Number(process.env[`STRIDER_PPP_RATE_${region}`]);
  const coupon = process.env[`STRIDER_PPP_COUPON_${region}`];
  const currency = currencies[region];
  const usd = Date.now() <= Date.parse(`${LAUNCH_ENDS}T23:59:59Z`) ? LAUNCH_PRICE : PRICE;
  return Response.json(currency && Number.isFinite(rate) && rate > 0
    ? { currency, estimate: usd * rate, coupon }
    : null);
}
