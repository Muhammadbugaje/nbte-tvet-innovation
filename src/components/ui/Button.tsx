// ============================================================================
// NBTE TVET Innovation — Button Component
// Copied styling from NBTE QA components.css .btn classes
// ============================================================================

import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'subtle' | 'danger' | 'ghost-danger';
  size?: 'sm' | 'md' | 'lg';
  isBusy?: boolean;
  block?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  isBusy = false,
  block = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const base = 'btn';
  const variantClass = `btn-${variant}`;
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  const busyClass = isBusy ? 'is-busy' : '';
  const blockClass = block ? 'btn-block' : '';

  return (
    <button
      className={[base, variantClass, sizeClass, busyClass, blockClass, className].filter(Boolean).join(' ')}
      disabled={disabled || isBusy}
      {...props}
    >
      {isBusy ? (
        <>
          <span className="anim-spin" style={{ display: 'inline-block', width: '16px', height: '16px' }} />
          <span className="sr-only">Loading...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
