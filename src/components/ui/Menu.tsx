// ============================================================================
// Menu / Popover — glass popover that grows from its trigger, staggers its
// items in, closes on outside click / Esc / selection, and supports arrow-key
// navigation (roving focus) like a native menu.
// ============================================================================

import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { popover, popoverItem } from './motion';

interface MenuCtx { close: () => void }
const Ctx = createContext<MenuCtx>({ close: () => undefined });

export interface MenuProps {
  /** Render the trigger; spread `props` onto a <button>. */
  trigger: (props: { onClick: (e: React.MouseEvent) => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu'; 'aria-controls': string; open: boolean }) => React.ReactNode;
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
  width?: number;
  className?: string;
  /** role="menu" (default) or "dialog" for rich popovers (notifications). */
  role?: 'menu' | 'dialog';
  label?: string;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}

export function Menu({ trigger, align = 'end', side = 'bottom', width, className = '', role = 'menu', label, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        wrap.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
        return;
      }
      if (role !== 'menu' || !list.current) return;
      const items = Array.from(list.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'));
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
      if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open, role]);

  const origin = `${side === 'bottom' ? 'top' : 'bottom'} ${align === 'end' ? 'right' : 'left'}`;

  return (
    <Ctx.Provider value={{ close }}>
      <div className={`ui-menu ${className}`} ref={wrap}>
        {trigger({
          onClick: (e) => { e.stopPropagation(); setOpen((v) => !v); },
          'aria-expanded': open,
          'aria-haspopup': 'menu',
          'aria-controls': id,
          open,
        })}
        <AnimatePresence>
          {open && (
            <motion.div
              ref={list}
              id={id}
              role={role}
              aria-label={label}
              className={`ui-menu__panel ui-menu__panel--${align} ui-menu__panel--${side}`}
              style={{ transformOrigin: origin, width }}
              variants={popover}
              initial="hidden"
              animate="shown"
              exit="gone"
            >
              {typeof children === 'function' ? children(close) : children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export interface MenuItemProps {
  onSelect?: () => void;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** keep the menu open after selecting */
  keepOpen?: boolean;
  children: React.ReactNode;
}

export function MenuItem({ onSelect, icon, hint, danger, disabled, keepOpen, children }: MenuItemProps) {
  const { close } = useContext(Ctx);
  return (
    <motion.button
      type="button"
      role="menuitem"
      disabled={disabled}
      variants={popoverItem}
      className={`ui-menu__item ${danger ? 'is-danger' : ''}`}
      onClick={(e) => { e.stopPropagation(); if (!keepOpen) close(); onSelect?.(); }}
    >
      {icon && <span className="ui-menu__icon" aria-hidden="true">{icon}</span>}
      <span className="ui-menu__label">{children}</span>
      {hint && <span className="ui-menu__hint">{hint}</span>}
    </motion.button>
  );
}

export function MenuSeparator() {
  return <motion.div variants={popoverItem} className="ui-menu__sep" role="separator" />;
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <motion.div variants={popoverItem} className="ui-menu__group">{children}</motion.div>;
}

export function useMenuClose() {
  return useContext(Ctx).close;
}
