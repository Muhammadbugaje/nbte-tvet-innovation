// ============================================================================
// Theme toggle — the NAMETS wave: the new theme washes across the page from
// the button through a wobbling clip-path with a glowing ring, while the
// glyph spins from sun to moon on a spring. Writes the personal preference
// (synced in API mode). Reduced motion → instant swap.
// ============================================================================

import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { resolvedTheme, updatePreferences, usePreferences } from '../../store/preferencesStore';
import { runThemeReveal } from '../../utils/themeReveal';

export function ThemeToggle() {
  const prefs = usePreferences();
  const theme = resolvedTheme(prefs);
  const ref = useRef<HTMLButtonElement>(null);

  const toggleTheme = (e: React.MouseEvent) => {
    const to = theme === 'light' ? 'dark' : 'light';
    runThemeReveal({
      event: e,
      element: ref.current,
      to,
      apply: () => flushSync(() => { void updatePreferences({ theme: to }).catch(() => undefined); }),
    });
  };

  return (
    <motion.button
      ref={ref}
      className="theme-toggle"
      type="button"
      data-tour="theme-toggle"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={theme === 'dark'}
      onClick={toggleTheme}
      whileTap={{ scale: 0.86, rotate: -8 }}
      whileHover={{ scale: 1.06 }}
      transition={{ type: 'spring', stiffness: 520, damping: 22 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {theme === 'dark' ? (
          <motion.svg key="moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            initial={{ rotate: 90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: -90, scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </motion.svg>
        ) : (
          <motion.svg key="sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            initial={{ rotate: -90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
            <circle cx="12" cy="12" r="4" />
            <motion.g style={{ originX: '12px', originY: '12px' }} initial={{ rotate: -60, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.06 }}>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </motion.g>
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
