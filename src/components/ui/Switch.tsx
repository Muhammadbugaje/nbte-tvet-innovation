// ============================================================================
// Switch — iOS-style toggle. The thumb springs across, stretches while held
// (like iOS) and the track colour cross-fades. role="switch" + aria-checked.
// ============================================================================

import { motion } from 'framer-motion';
import { spring } from './motion';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  id?: string;
  className?: string;
}

export function Switch({ checked, onChange, label, disabled, size = 'md', id, className = '' }: SwitchProps) {
  return (
    <motion.button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`ui-switch ui-switch--${size} ${checked ? 'is-on' : ''} ${className}`}
      onClick={() => onChange(!checked)}
      whileTap="pressed"
      initial={false}
    >
      <motion.span
        className="ui-switch__thumb"
        layout
        transition={spring.thumb}
        variants={{ pressed: { scaleX: 1.22 } }}
        style={{ originX: checked ? 1 : 0 }}
      />
    </motion.button>
  );
}
