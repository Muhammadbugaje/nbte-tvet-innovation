// ============================================================================
// Landing motion kit — scroll-driven storytelling for the public homepage.
//   ScrollProgress   thin gradient rail that tracks the whole page
//   useScrollReveal  .reveal-in blocks rise + unblur as they enter the view
//   SplitHeadline    words rise out of a mask, one after another
//   Tilt             pointer-follow 3D tilt with a moving glare
//   CountUp          numbers roll up when first seen
//   useParallax      map scroll through an element to y / scale / opacity
// Everything falls back to static when the visitor prefers reduced motion.
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  animate, motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
} from 'framer-motion';

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <motion.div className="landing-progress" style={{ scaleX }} aria-hidden="true" />;
}

/** Adds .is-inview to every `.reveal-in` inside `root` as it scrolls into view. */
export function useScrollReveal(root: RefObject<HTMLElement>) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (reduce || typeof IntersectionObserver === 'undefined') return;
    el.classList.add('js-reveal');
    const all = Array.from(el.querySelectorAll<HTMLElement>('.reveal-in'));
    // Above the fold: play immediately (staggered by CSS), never wait for the observer.
    all.filter((t) => t.closest('.landing-hero')).forEach((t) => t.classList.add('is-inview'));
    const targets = all.filter((t) => !t.closest('.landing-hero'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-inview'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    targets.forEach((t) => io.observe(t));
    return () => { io.disconnect(); el.classList.remove('js-reveal'); };
  }, [root, reduce]);
}

export function SplitHeadline({ lines, className }: { lines: Array<{ text: string; accent?: boolean }>; className?: string }) {
  const reduce = useReducedMotion();
  let i = 0;
  return (
    <h1 className={className} aria-label={lines.map((l) => l.text).join(' ')}>
      {lines.map((line, li) => (
        <span key={li} className={`split-line ${line.accent ? 'is-accent' : ''}`} aria-hidden="true">
          {line.text.split(' ').map((word, wi) => {
            const delay = 0.12 + (i++) * 0.06;
            return (
              <span key={wi}>
                <span className="split-word">
                  <span className="split-word__inner" style={reduce ? undefined : { animationDelay: `${delay}s` }}>{word}</span>
                </span>{' '}
              </span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

export function Tilt({ children, className, max = 10 }: { children: ReactNode; className?: string; max?: number }) {
  const reduce = useReducedMotion();
  const rx = useSpring(0, { stiffness: 180, damping: 18 });
  const ry = useSpring(0, { stiffness: 180, damping: 18 });
  const gx = useMotionValue(50);
  const gy = useMotionValue(50);
  const glare = useTransform([gx, gy], ([x, y]) => `radial-gradient(420px circle at ${x}% ${y}%, rgba(255,255,255,0.35), transparent 45%)`);
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={`tilt ${className ?? ''}`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        ry.set((px - 0.5) * max * 2);
        rx.set(-(py - 0.5) * max * 2);
        gx.set(px * 100); gy.set(py * 100);
      }}
      onPointerLeave={() => { rx.set(0); ry.set(0); }}
    >
      {children}
      <motion.span className="tilt__glare" style={{ background: glare }} aria-hidden="true" />
    </motion.div>
  );
}

export function CountUp({ to, pad = 2 }: { to: number; pad?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: '-10% 0px' });
  const reduce = useReducedMotion();
  const [val, setVal] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!seen || reduce) { if (reduce) setVal(to); return; }
    const c = animate(0, to, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setVal(Math.round(v)) });
    return () => c.stop();
  }, [seen, to, reduce]);
  return <span ref={ref} className="tabular">{String(val).padStart(pad, '0')}</span>;
}

/** Scroll progress through `target` (0 when its top hits the viewport top → 1 when its bottom does). */
export function useParallax(target: RefObject<HTMLElement>) {
  const { scrollYProgress } = useScroll({ target, offset: ['start start', 'end start'] });
  return useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.4 });
}
