// ============================================================================
// Shared motion vocabulary — one set of springs for every interactive layer.
// Critically damped (no bounce) for things that merely appear; a touch of
// bounce only where a gesture carries momentum (switch thumb, press release).
// MotionConfig reducedMotion="user" (main.tsx) turns travel into cross-fades.
// ============================================================================

import type { Transition, Variants } from 'framer-motion';

export const spring = {
  /** Dialogs, sheets, popovers appearing. */
  layer: { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as Transition,
  /** Small moves: menu items, tab indicator, list reorder. */
  snappy: { type: 'spring', stiffness: 560, damping: 40 } as Transition,
  /** Switch thumb, segmented knob — a little life. */
  thumb: { type: 'spring', stiffness: 700, damping: 30, mass: 0.7 } as Transition,
  /** Drawer from the edge. */
  drawer: { type: 'spring', stiffness: 360, damping: 40 } as Transition,
  /** Exits: quick and quiet. */
  exit: { duration: 0.18, ease: [0.4, 0, 1, 1] } as Transition,
};

/** Glass surfaces materialise: blur + scale + opacity together. */
export const materialize: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8, filter: 'blur(6px)' },
  shown: { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', transition: spring.layer },
  gone: { opacity: 0, scale: 0.97, y: 6, filter: 'blur(4px)', transition: spring.exit },
};

/** Popovers grow from their trigger (set transformOrigin on the element). */
export const popover: Variants = {
  hidden: { opacity: 0, scale: 0.92, y: -4, filter: 'blur(4px)' },
  shown: { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', transition: { ...spring.layer, staggerChildren: 0.018, delayChildren: 0.03 } },
  gone: { opacity: 0, scale: 0.95, y: -2, filter: 'blur(2px)', transition: { duration: 0.14 } },
};

export const popoverItem: Variants = {
  hidden: { opacity: 0, x: -4 },
  shown: { opacity: 1, x: 0, transition: spring.snappy },
  gone: { opacity: 0 },
};

export const scrim: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: 0.22 } },
  gone: { opacity: 0, transition: { duration: 0.18 } },
};

/** Lists that stagger in once (not on every re-render). */
export const listParent: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.035 } },
};
export const listChild: Variants = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: spring.snappy },
};

/**
 * Active-state indicator for segmented controls / tabs INSIDE modals and
 * drawers. A shared `layoutId` there blocks the layer's exit animation
 * (framer keeps the projection alive), so in overlays the thumb pops in
 * with a spring instead of sliding. Pages keep the sliding layoutId thumb.
 */
export const thumbPop = {
  initial: { opacity: 0, scale: 0.82 },
  animate: { opacity: 1, scale: 1, transition: { type: 'spring' as const, stiffness: 520, damping: 30 } },
};
