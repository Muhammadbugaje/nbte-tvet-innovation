// ============================================================================
// Micro-interaction layer (ported from the NAMETS website lib/micro.ts).
// One delegated pointerdown listener gives every button, nav item, menu item
// and chip a liquid ripple that starts where the finger/cursor landed.
// Pure progressive enhancement: never blocks the action, respects
// reduced motion, and ignores disabled controls.
// ============================================================================

let started = false;

const RIPPLE = [
  '.btn', '.app-topbar-btn', '.theme-toggle', '.app-user-trigger', '.pp-nav a', '.pp-nav__link',
  '.ui-menu__item', '.dropdown-item', '.segmented__item', '.quick-chip', '.chip-btn',
  '.dh-card', '.bulk-bar button', '.tabs__item', '.actas__row', '.imp-banner__stop', '.pager button',
].join(',');

function reduced() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.getAttribute('data-motion') === 'reduce';
}

function ripple(target: HTMLElement, x: number, y: number) {
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.75;
  const dot = document.createElement('span');
  dot.className = 'mi-ripple';
  dot.setAttribute('aria-hidden', 'true');
  dot.style.width = dot.style.height = `${size}px`;
  dot.style.left = `${x - rect.left}px`;
  dot.style.top = `${y - rect.top}px`;
  target.classList.add('mi-ripple-host');
  target.appendChild(dot);
  const remove = () => dot.remove();
  dot.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0)', opacity: 0.32 },
      { transform: 'translate(-50%, -50%) scale(.55)', opacity: 0.2, offset: 0.45 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
    ],
    { duration: 640, easing: 'cubic-bezier(.22,.8,.22,1)' },
  ).finished.then(remove, remove);
  window.setTimeout(remove, 900);
}

export function startMicroInteractions() {
  if (started || typeof document === 'undefined') return;
  started = true;
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || reduced()) return;
    const el = (e.target as Element | null)?.closest?.(RIPPLE) as HTMLElement | null;
    if (!el || el.closest('[disabled],[aria-disabled="true"],[data-no-ripple]')) return;
    ripple(el, e.clientX, e.clientY);
  }, { passive: true });
}

/** A short burst of brand-coloured confetti — for real milestones only. */
export function burstConfetti(origin?: { x?: number; y?: number }) {
  if (reduced()) return;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight * 0.4;
  const layer = document.createElement('div');
  layer.className = 'mi-confetti-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const colors = ['#1f6b3e', '#34c759', '#a7f3d0', '#ffffff', '#c8a951', '#0a84ff'];
  for (let i = 0; i < 32; i++) {
    const p = document.createElement('span');
    p.className = 'mi-confetti-piece';
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colors[i % colors.length];
    p.style.width = `${5 + Math.random() * 6}px`;
    p.style.height = `${8 + Math.random() * 8}px`;
    p.style.borderRadius = i % 4 === 0 ? '50%' : '2px';
    layer.appendChild(p);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
    const power = 110 + Math.random() * 220;
    const dx = Math.cos(angle) * power;
    const dy = Math.sin(angle) * power - 40;
    const rot = (Math.random() - 0.5) * 780;
    p.animate(
      [
        { transform: 'translate3d(0,0,0) rotate(0) scale(.6)', opacity: 1 },
        { transform: `translate3d(${dx}px,${dy}px,0) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate3d(${dx * 0.92}px,${dy + 200}px,0) rotate(${rot}deg) scale(.85)`, opacity: 0 },
      ],
      { duration: 800 + Math.random() * 500, easing: 'cubic-bezier(.16,.72,.28,1)' },
    );
  }
  window.setTimeout(() => layer.remove(), 1500);
}
