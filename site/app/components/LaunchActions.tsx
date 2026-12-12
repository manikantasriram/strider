'use client';

import { ArrowDownToLine, KeyRound } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { PRICE, TRIAL_DAYS } from '../site';

export default function LaunchActions({ downloadUrl, checkoutUrl, location = 'hero' }: { downloadUrl: string; checkoutUrl: string; location?: 'hero' | 'demo' | 'closing' }) {
  const reduced = useReducedMotion();
  const buyFirst = location === 'closing' && !!checkoutUrl;
  const download = (
    <motion.a href={downloadUrl} className={`btn ${buyFirst ? '' : 'btn-primary'}`}
      whileHover={reduced === false ? { y: -2 } : undefined}
      whileTap={reduced === false ? { scale: .98 } : undefined}
      transition={{ type: 'spring', stiffness: 480, damping: 33 }}>
      <ArrowDownToLine aria-hidden="true" />
      Download · {TRIAL_DAYS} days free
    </motion.a>
  );
  const buy = checkoutUrl && (
    <a href={checkoutUrl} className={`btn ${buyFirst ? 'btn-primary' : ''}`}>
      <KeyRound aria-hidden="true" /> Buy for ${PRICE}
    </a>
  );
  return (
    <div className={`cta-row launch-actions launch-actions-${location}`}>
      {buyFirst ? <>{buy}{download}</> : <>{download}{buy}</>}
    </div>
  );
}
