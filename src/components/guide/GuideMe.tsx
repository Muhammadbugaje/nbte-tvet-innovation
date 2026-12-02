// ============================================================================
// NBTE TVET Innovation — Guide me
// A real-time, page-aware walkthrough engine: dims the page, cuts a hole round
// the element being described, scrolls it into view and explains each step.
// ============================================================================

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthUser } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { GUIDE_EVENT, type OpenGuideDetail } from '../../guide/events';
import {
  GUIDE_TOURS,
  searchTours,
  toursForPath,
  type GuideStep,
  type GuideTour,
} from '../../guide/tours';

const SEEN_KEY = 'nbte-guide-seen';

function loadSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeen(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    /* ignore storage failures */
  }
}

function findTarget(step: GuideStep): HTMLElement | null {
  const selectors = step.target
    ? Array.isArray(step.target)
      ? step.target
      : [step.target]
    : [];
  for (const selector of selectors) {
    const nodes = Array.from(document.querySelectorAll(selector));
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width > 4 && rect.height > 4) return node;
    }
  }
  return null;
}

function useViewport() {
  const [size, setSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1280 : window.innerWidth,
    height: typeof window === 'undefined' ? 800 : window.innerHeight,
  }));

  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return size;
}

interface Hole {
  top: number;
  left: number;
  width: number;
  height: number;
}

function buildHole(rect: DOMRect, vp: { width: number; height: number }): Hole {
  const pad = 8;
  const top = Math.max(8, rect.top - pad);
  const left = Math.max(8, rect.left - pad);
  const right = Math.min(vp.width - 8, rect.right + pad);
  const bottom = Math.min(vp.height - 8, rect.bottom + pad);
  return {
    top,
    left,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
  };
}

interface CardPosition {
  left: number;
  top: number;
  width: number;
}

function positionCard(
  hole: Hole | null,
  vp: { width: number; height: number },
  cardHeight: number,
): CardPosition {
  const width = Math.min(372, vp.width - 28);
  const gap = 18;
  if (!hole) {
    return {
      left: Math.max(14, (vp.width - width) / 2),
      top: Math.max(14, (vp.height - cardHeight) / 2),
      width,
    };
  }

  const centerX = hole.left + hole.width / 2 - width / 2;
  const belowTop = hole.top + hole.height + gap;
  const aboveTop = hole.top - cardHeight - gap;

  if (belowTop + cardHeight < vp.height - 14) {
    return { left: Math.min(Math.max(14, centerX), vp.width - width - 14), top: belowTop, width };
  }
  if (aboveTop > 14) {
    return { left: Math.min(Math.max(14, centerX), vp.width - width - 14), top: aboveTop, width };
  }
  return {
    left: Math.min(Math.max(14, centerX), vp.width - width - 14),
    top: Math.max(14, (vp.height - cardHeight) / 2),
    width,
  };
}

export function GuideMe() {
  const user = useAuthUser();
  const location = useLocation();
  const navigate = useNavigate();
  const vp = useViewport();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tour, setTour] = useState<GuideTour | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [hole, setHole] = useState<Hole | null>(null);
  const [seen, setSeen] = useState<string[]>(loadSeen);
  const cardRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const isSheet = vp.width <= 640;
  const activeStep = tour?.steps[stepIndex];

  const onPage = useMemo(
    () => toursForPath(location.pathname, user?.role),
    [location.pathname, user?.role],
  );
  const searchResults = useMemo(
    () => searchTours(query, user?.role),
    [query, user?.role],
  );

  const rememberSeen = useCallback((id: string) => {
    setSeen((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveSeen(next);
      return next;
    });
  }, []);

  const closeTour = useCallback((completed: boolean) => {
    if (tour) rememberSeen(tour.id);
    if (completed) {
      toast.success(
        'Guide complete',
        'Press Guide me whenever you need another walkthrough.',
      );
    }
    setTour(null);
    setStepIndex(0);
    setHole(null);
  }, [tour, rememberSeen]);

  const startTour = useCallback(
    (next: GuideTour) => {
      setPickerOpen(false);
      setQuery('');
      setTour(next);
      setStepIndex(0);
      rememberSeen(next.id);
      if (
        location.pathname !== next.path &&
        !location.pathname.startsWith(`${next.path}/`) &&
        next.path !== '/'
      ) {
        navigate(next.path);
      }
    },
    [location.pathname, navigate, rememberSeen],
  );

  // External triggers (sidebar help, top bar help, empty states).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenGuideDetail>).detail;
      if (detail?.tourId) {
        const match = GUIDE_TOURS.find((t) => t.id === detail.tourId);
        if (match) {
          startTour(match);
          return;
        }
      }
      setPickerOpen(true);
    };
    window.addEventListener(GUIDE_EVENT, handler);
    return () => window.removeEventListener(GUIDE_EVENT, handler);
  }, [startTour]);

  // Focus the search field when the picker opens.
  useEffect(() => {
    if (pickerOpen) {
      const t = window.setTimeout(() => searchRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [pickerOpen]);

  // Escape closes the tour or the picker.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (tour) closeTour(false);
        else if (pickerOpen) setPickerOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tour, pickerOpen, closeTour]);

  // Track the target element in real time (scroll, resize, route change).
  useLayoutEffect(() => {
    if (!tour || !activeStep) return undefined;

    let frame = 0;
    const measure = (scroll: boolean) => {
      const el = findTarget(activeStep);
      if (el && scroll) {
        const rect = el.getBoundingClientRect();
        const outOfView = rect.top < 80 || rect.bottom > window.innerHeight - 80;
        if (outOfView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }
      if (!el) {
        setHole(null);
        return;
      }
      setHole(buildHole(el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }));
    };

    const onMove = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const el = findTarget(activeStep);
        setHole(
          el
            ? buildHole(el.getBoundingClientRect(), {
                width: window.innerWidth,
                height: window.innerHeight,
              })
            : null,
        );
      });
    };

    measure(true);
    const settle = window.setTimeout(() => measure(true), 320);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('orientationchange', onMove);

    return () => {
      window.clearTimeout(settle);
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('orientationchange', onMove);
    };
  }, [tour, activeStep, location.pathname]);

  const goNext = useCallback(() => {
    if (!tour) return;
    if (stepIndex >= tour.steps.length - 1) {
      closeTour(true);
      return;
    }
    setStepIndex((i) => i + 1);
  }, [tour, stepIndex, closeTour]);

  const goBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard: arrows move through the tour.
  useEffect(() => {
    if (!tour) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goBack();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tour, goNext, goBack]);

  if (!user || location.pathname.startsWith('/login')) return null;

  const cardHeight = 268;
  const position = positionCard(hole, vp, cardHeight);
  const progress = tour ? ((stepIndex + 1) / tour.steps.length) * 100 : 0;

  const renderPicker = () =>
    pickerOpen && typeof document !== 'undefined'
      ? createPortal(
          <div className="guide-picker-root" role="presentation">
            <button
              type="button"
              className="guide-picker-scrim"
              aria-label="Close guide"
              onClick={() => setPickerOpen(false)}
            />
            <section
              className="guide-picker"
              role="dialog"
              aria-modal="true"
              aria-label="Guide me — choose a walkthrough"
            >
              <header className="guide-picker__head">
                <span className="guide-picker__badge" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
                  </svg>
                </span>
                <div className="guide-picker__titles">
                  <h2>Guide me</h2>
                  <p>Step-by-step help on the real pages.</p>
                </div>
                <button
                  type="button"
                  className="guide-picker__close"
                  onClick={() => setPickerOpen(false)}
                  aria-label="Close guide picker"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </header>

              <div className="guide-picker__search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="What do you want to do?"
                  aria-label="Search guides"
                />
              </div>

              <div className="guide-picker__body">
                {!query && onPage.length > 0 && (
                  <div className="guide-picker__section">
                    <p className="guide-picker__label">On this page</p>
                    {onPage.map((item) => (
                      <TourRow key={item.id} tour={item} seen={seen.includes(item.id)} onStart={startTour} />
                    ))}
                  </div>
                )}

                <div className="guide-picker__section">
                  <p className="guide-picker__label">{query ? 'Search results' : 'All guides'}</p>
                  {searchResults.length === 0 && (
                    <div className="guide-picker__empty">
                      <p>No guide matches “{query}”.</p>
                      <button type="button" onClick={() => setQuery('')}>Clear search</button>
                    </div>
                  )}
                  {searchResults
                    .filter((item) => query || !onPage.some((p) => p.id === item.id))
                    .map((item) => (
                      <TourRow key={item.id} tour={item} seen={seen.includes(item.id)} onStart={startTour} />
                    ))}
                </div>
              </div>

              <footer className="guide-picker__foot">
                <span>{GUIDE_TOURS.length} walkthroughs · use ← → during a tour</span>
                <button type="button" className="guide-picker__footlink" onClick={() => { setPickerOpen(false); navigate('/guides'); }}>
                  Guides &amp; resources →
                </button>
              </footer>
            </section>
          </div>,
          document.body,
        )
      : null;

  const renderTour = () =>
    tour && activeStep && typeof document !== 'undefined'
      ? createPortal(
          <div className="guide-root">
            {hole ? (
              <>
                <div className="guide-shade" style={{ top: 0, left: 0, right: 0, height: hole.top }} />
                <div className="guide-shade" style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }} />
                <div className="guide-shade" style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }} />
                <div className="guide-shade" style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }} />
                <div
                  className="guide-ring"
                  style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="guide-shade guide-shade--full" />
            )}

            <div
              ref={cardRef}
              className={`guide-card ${isSheet || !hole ? 'guide-card--centred' : ''}`}
              role="dialog"
              aria-modal="true"
              aria-label={`${tour.title}: ${activeStep.title}`}
              style={
                isSheet
                  ? undefined
                  : {
                      left: position.left,
                      top: position.top,
                      width: position.width,
                    }
              }
            >
              <div className="guide-card__bar" aria-hidden="true">
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="guide-card__top">
                <span className="guide-card__kicker">
                  Step {stepIndex + 1} of {tour.steps.length} · {tour.title}
                </span>
                <button
                  type="button"
                  className="guide-card__close"
                  onClick={() => closeTour(false)}
                  aria-label="Close guide"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <h2 className="guide-card__title">{activeStep.title}</h2>
              <p className="guide-card__text">{activeStep.body}</p>
              <div className="guide-card__steps" aria-hidden="true">
                {tour.steps.map((_, i) => (
                  <span key={i} className={i === stepIndex ? 'is-active' : i < stepIndex ? 'is-done' : ''} />
                ))}
              </div>
              <div className="guide-card__foot">
                <button type="button" className="guide-card__skip" onClick={() => closeTour(false)}>
                  Skip tour
                </button>
                <div className="guide-card__nav">
                  {stepIndex > 0 && (
                    <button type="button" className="guide-btn guide-btn--ghost" onClick={goBack}>
                      Back
                    </button>
                  )}
                  <button type="button" className="guide-btn guide-btn--primary" onClick={goNext}>
                    {stepIndex >= tour.steps.length - 1 ? 'Finish' : 'Next'}
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {stepIndex >= tour.steps.length - 1 ? <path d="m20 6-11 11-5-5" /> : <path d="M5 12h14m-6-6 6 6-6 6" />}
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        className={`guide-launcher ${pickerOpen || tour ? 'is-active' : ''}`}
        data-tour="guide-launcher"
        onClick={() => {
          if (tour) return;
          setPickerOpen((open) => !open);
        }}
        aria-expanded={pickerOpen}
        aria-label="Open Guide me walkthroughs"
        title="Guide me: step-by-step help on the real pages"
      >
        <span className="guide-launcher__pulse" aria-hidden="true" />
        <span className="guide-launcher__icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
          </svg>
        </span>
        <span className="guide-launcher__label">Guide me</span>
      </button>

      {renderPicker()}
      {renderTour()}
    </>
  );
}

function TourRow({
  tour,
  seen,
  onStart,
}: {
  tour: GuideTour;
  seen: boolean;
  onStart: (tour: GuideTour) => void;
}) {
  return (
    <button type="button" className="guide-row" onClick={() => onStart(tour)}>
      <span className="guide-row__icon" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </span>
      <span className="guide-row__body">
        <span className="guide-row__title">
          {tour.title}
          {!seen && <span className="guide-row__new">New</span>}
        </span>
        <span className="guide-row__summary">{tour.summary}</span>
        <span className="guide-row__meta">{tour.steps.length} steps · {tour.group}</span>
      </span>
    </button>
  );
}

export default GuideMe;
