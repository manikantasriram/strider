'use client';

import { ArrowDownToLine, ArrowUpRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

export default function LaunchActions({ downloadUrl }: { downloadUrl: string }) {
  const reduced = useReducedMotion();
  return (
    <div className="cta-row">
      <motion.a
        href={downloadUrl}
        className="btn btn-primary"
        whileHover={reduced === false ? { y: -2 } : undefined}
        whileTap={reduced === false ? { scale: .98 } : undefined}
        transition={{ type: 'spring', stiffness: 480, damping: 33 }}
      >
        <ArrowDownToLine aria-hidden="true" />
        Download for Windows
      </motion.a>
      <a href="#demo" className="btn">
        Try the live demo
        <ArrowUpRight aria-hidden="true" />
      </a>
    </div>
  );
}
