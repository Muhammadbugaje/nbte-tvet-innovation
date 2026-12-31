// Animated number: counts from the previous value to the new one with a spring.
// Non-numeric strings ("—", "4.2k") render as-is. Respects reduced motion.
import { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

export function CountUp({ value, className }: { value: string | number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  const text = String(value);
  const numeric = /^\d+$/.test(text);

  useEffect(() => {
    const node = ref.current;
    if (!node || !numeric) return;
    const to = Number(text);
    if (reduce) {
      node.textContent = to.toLocaleString();
      from.current = to;
      return;
    }
    const controls = animate(from.current, to, {
      duration: Math.min(1.2, 0.4 + Math.log10(Math.max(1, to)) * 0.3),
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        node.textContent = Math.round(v).toLocaleString();
      },
    });
    from.current = to;
    return () => controls.stop();
  }, [text, numeric, reduce]);

  return (
    <span ref={ref} className={className}>
      {numeric ? '0' : text}
    </span>
  );
}
