// ============================================================================
// Route progress rail (NAMETS TopLoader): a 3px brand gradient that grows on
// every navigation and finishes with a glow. Waits 120ms so instant routes
// never flash it. scaleX only (compositor-friendly).
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';

export function TopLoader() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = window.setTimeout(() => setRun((n) => n + 1), 120);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return (
    <AnimatePresence>
      {run > 0 && (
        <motion.div
          key={run}
          className="top-loader"
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: [0, 0.7, 1], opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, times: [0, 0.55, 1], ease: [0.22, 1, 0.36, 1] }}
          onAnimationComplete={() => setRun(0)}
        />
      )}
    </AnimatePresence>
  );
}
