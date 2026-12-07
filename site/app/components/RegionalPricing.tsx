'use client';

import { useEffect, useState } from 'react';

type Region = { currency: string; estimate: number; coupon?: string };

export default function RegionalPricing() {
  const [region, setRegion] = useState<Region>();

  useEffect(() => {
    const controller = new AbortController();
    fetch('/pricing-region', { signal: controller.signal })
      .then(async response => response.ok ? await response.json() as Region | null : null)
      .then(value => { if (value) setRegion(value); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!region) return null;
  const formatted = new Intl.NumberFormat(undefined, { style: 'currency', currency: region.currency }).format(region.estimate);
  return (
    <p className="cta-note">
      Personal costs about {formatted} in your region. Dodo shows your final total at checkout.
      {region.coupon && <> Enter <strong>{region.coupon}</strong> at checkout for the regional discount.</>}
    </p>
  );
}
