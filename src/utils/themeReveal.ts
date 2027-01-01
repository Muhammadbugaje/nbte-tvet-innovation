// ============================================================================
// Theme wave — ported from the NAMETS website (lib/themeReveal.ts).
// View Transitions API: the page is snapshotted in the old theme, the theme is
// swapped inside the transition, and the NEW rendering is revealed through a
// softly wobbling clip-path that grows from the toggle. A glowing ring rides
// the wave front, and the toggle's own glyph spins/morphs as its own layer.
// No View Transitions → a quick cross-fade. Reduced motion → instant.
// ============================================================================

let revealing = false;
let seq = 0;

const easeWave = (p: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 2.15);

function wavePolygon(progress: number, x: number, y: number, maxR: number, points = 64): string {
  const p = Math.max(0, Math.min(1, progress));
  const radius = Math.max(0.5, maxR * easeWave(p));
  const amp = radius * (0.042 * Math.sin(Math.PI * Math.min(1, p * 1.15)) + 0.018 * (1 - p));
  const pts: string[] = [];
  for (let i = 0; i < points; i++) {
    const t = (i / points) * Math.PI * 2;
    const wobble = (Math.sin(t * 3 + p * 5.2) * 0.62 + Math.sin(t * 5 - p * 4.1 + 1.3) * 0.28 + Math.sin(t * 8 + p * 2.4) * 0.1) * amp;
    const r = Math.max(0.5, radius + wobble);
    pts.push(`${(x + Math.cos(t) * r).toFixed(1)}px ${(y + Math.sin(t) * r).toFixed(1)}px`);
  }
  return `polygon(${pts.join(', ')})`;
}

function stylesheet(id: string, x: number, y: number, maxR: number, ringR: number, dur: number, steps = 30) {
  const clip: string[] = [];
  const ring: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    const pct = (p * 100).toFixed(2);
    clip.push(`${pct}% { clip-path: ${wavePolygon(p, x, y, maxR)}; }`);
    const scale = Math.max(0.001, (maxR * easeWave(p)) / ringR);
    ring.push(`${pct}% { transform: scale(${scale.toFixed(4)}) rotate(${(-10 + 26 * p).toFixed(2)}deg); }`);
  }
  return `
@keyframes nbWave_${id} { ${clip.join(' ')} }
@keyframes nbRing_${id} { ${ring.join(' ')} }
@keyframes nbRingFade_${id} { 0% { opacity: 0 } 7% { opacity: .95 } 55% { opacity: .7 } 86% { opacity: .4 } 100% { opacity: 0 } }
@keyframes nbToggleOld_${id} { 0% { opacity: 1; transform: rotate(0) scale(1) } 60% { opacity: 0; transform: rotate(-110deg) scale(.5) } 100% { opacity: 0; transform: rotate(-110deg) scale(.5) } }
@keyframes nbToggleNew_${id} { 0% { opacity: 0; transform: rotate(84deg) scale(.45) } 66% { opacity: 1; transform: rotate(-6deg) scale(1.14) } 100% { opacity: 1; transform: rotate(0) scale(1) } }
::view-transition-old(root), ::view-transition-new(root) { animation: none !important; mix-blend-mode: normal !important; }
::view-transition-old(root) { z-index: 1; }
::view-transition-new(root) { z-index: 2; animation: nbWave_${id} ${dur}ms linear both !important; }
::view-transition-group(nb-theme-toggle) { z-index: 2147483002; animation-duration: 0ms !important; }
::view-transition-image-pair(nb-theme-toggle) { isolation: auto; }
::view-transition-old(nb-theme-toggle), ::view-transition-new(nb-theme-toggle) {
  mix-blend-mode: normal !important; animation-duration: ${Math.round(dur * 1.02)}ms !important;
  animation-timing-function: cubic-bezier(.34, 1.56, .64, 1) !important; animation-fill-mode: both !important;
}
::view-transition-old(nb-theme-toggle) { animation-name: nbToggleOld_${id} !important; }
::view-transition-new(nb-theme-toggle) { animation-name: nbToggleNew_${id} !important; }
::view-transition-group(nb-wave-ring) { z-index: 2147483001; transform-origin: ${x}px ${y}px; animation: nbRing_${id} ${dur}ms linear both !important; }
::view-transition-old(nb-wave-ring), ::view-transition-new(nb-wave-ring) { animation: nbRingFade_${id} ${dur}ms linear both !important; mix-blend-mode: normal !important; }
::view-transition-image-pair(nb-wave-ring) { isolation: auto; }
.nb-ring-a { fill: none; stroke: rgba(74, 222, 128, .85); stroke-width: 2.5; filter: drop-shadow(0 0 10px rgba(74, 222, 128, .6)) drop-shadow(0 0 26px rgba(31, 107, 62, .55)); }
.nb-ring-b { fill: none; stroke: rgba(255, 255, 255, .6); stroke-width: 1.4; stroke-dasharray: 16 12; stroke-linecap: round; }
.nb-front--to-light .nb-ring-a { stroke: rgba(31, 107, 62, .5); filter: drop-shadow(0 0 8px rgba(255, 255, 255, .7)) drop-shadow(0 0 22px rgba(31, 107, 62, .35)); }
.nb-front--to-light .nb-ring-b { stroke: rgba(31, 107, 62, .45); }
`;
}

function reduced() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.getAttribute('data-motion') === 'reduce';
  } catch {
    return false;
  }
}

export interface ThemeRevealOptions {
  event?: { clientX?: number; clientY?: number } | null;
  element?: HTMLElement | null;
  to: 'light' | 'dark';
  apply: () => void;
}

export function runThemeReveal({ event, element, to, apply }: ThemeRevealOptions) {
  type VT = { finished: Promise<void> };
  const start = (document as unknown as { startViewTransition?: (cb: () => void) => VT }).startViewTransition;
  if (reduced() || revealing) { apply(); return; }
  if (typeof start !== 'function') {
    const root = document.documentElement;
    root.classList.add('theme-fade');
    apply();
    window.setTimeout(() => root.classList.remove('theme-fade'), 420);
    return;
  }

  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const rect = element?.getBoundingClientRect();
  const hasPoint = !!event && typeof event.clientX === 'number' && (event.clientX !== 0 || event.clientY !== 0);
  let x = hasPoint ? Number(event!.clientX) : rect ? rect.left + rect.width / 2 : vw / 2;
  let y = hasPoint ? Number(event!.clientY) : rect ? rect.top + rect.height / 2 : vh / 2;
  x = Math.max(0, Math.min(vw, x));
  y = Math.max(0, Math.min(vh, y));
  const maxR = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) * 1.06 + 48;
  const dur = vw < 640 ? 820 : 940;
  const ringR = Math.max(24, Math.min(vw, vh) * 0.34);
  const id = String(++seq);

  const style = document.createElement('style');
  style.textContent = stylesheet(id, x, y, maxR, ringR, dur);
  document.head.appendChild(style);

  const ring = document.createElement('div');
  ring.className = `nb-front nb-front--to-${to}`;
  ring.setAttribute('aria-hidden', 'true');
  ring.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;view-transition-name:nb-wave-ring;opacity:0;';
  ring.innerHTML = `<svg width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}" style="position:absolute;inset:0;overflow:visible">`
    + `<circle class="nb-ring-a" cx="${x}" cy="${y}" r="${ringR}"/><circle class="nb-ring-b" cx="${x}" cy="${y}" r="${ringR - 7}"/></svg>`;
  document.body.appendChild(ring);
  if (element) element.style.setProperty('view-transition-name', 'nb-theme-toggle');

  revealing = true;
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    revealing = false;
    element?.style.removeProperty('view-transition-name');
    ring.remove();
    style.remove();
  };
  let applied = false;
  const applyOnce = () => { if (!applied) { applied = true; try { apply(); } catch { /* never stall */ } } };
  try {
    start.call(document, applyOnce).finished.then(cleanup, cleanup);
  } catch {
    applyOnce();
    cleanup();
    return;
  }
  window.setTimeout(() => { applyOnce(); cleanup(); }, dur + 1200);
}
