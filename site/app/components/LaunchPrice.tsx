'use client';
import { useEffect, useState } from 'react';
import { LAUNCH_ENDS, LAUNCH_PRICE, PRICE } from '../site';

/** True until the end of the launch day (the visitor's local time). */
export function useLaunch() {
  const [launch, setLaunch] = useState(true);
  useEffect(() => {
    const end = new Date(`${LAUNCH_ENDS}T23:59:59`);
    setLaunch(Date.now() <= end.getTime());
  }, []);
  return launch;
}

/** "$12" during the launch, "$19" afterwards. The full version shows the struck-through full price too. */
export default function LaunchPrice({ short = false }: { short?: boolean }) {
  const launch = useLaunch();
  if (short) return <>${launch ? LAUNCH_PRICE : PRICE}</>;
  return launch ? (
    <>
      <span className="now">${LAUNCH_PRICE}</span>
      <s aria-label={`was $${PRICE}`}>${PRICE}</s>
    </>
  ) : (
    <span className="now">${PRICE}</span>
  );
}

export function LaunchNote({ buyers }: { buyers: number }) {
  const launch = useLaunch();
  const ends = new Date(`${LAUNCH_ENDS}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  if (!launch) return <p className="sub">One payment, yours to keep.</p>;
  return (
    <p className="sub">
      Launch price for the first {buyers} buyers or until {ends}, whichever comes first. Then ${PRICE}, still one payment.
    </p>
  );
}
