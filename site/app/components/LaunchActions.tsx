'use client';

import { ArrowDownToLine, KeyRound } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

export default function LaunchActions({ downloadUrl, checkoutUrl, location = 'hero' }: { downloadUrl: string; checkoutUrl: string; location?: 'hero' | 'demo' | 'closing' }) {
  const reduced = useReducedMotion();
  return (
    <div className={`cta-row launch-actions launch-actions-${location}`}>
      {checkoutUrl && (
        <motion.a
          href={checkoutUrl}
          className="btn btn-primary"
          whileHover={reduced === false ? { y: -2 } : undefined}
          whileTap={reduced === false ? { scale: .98 } : undefined}
          transition={{ type: 'spring', stiffness: 480, damping: 33 }}
        >
          <KeyRound aria-hidden="true" />
          Buy a licence
        </motion.a>
      )}
      <a href={downloadUrl} className={`btn ${checkoutUrl ? '' : 'btn-primary'}`}>
        <ArrowDownToLine aria-hidden="true" />
        Download for Windows
      </a>
    </div>
  );
}
