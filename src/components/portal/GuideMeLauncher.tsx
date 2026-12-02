// NBTE TVET Innovation - Guide Me docked launcher
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthUser } from '../../store/authStore';
import { openGuide } from '../../guide/events';

export function GuideMeLauncher() {
  const user = useAuthUser();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // NOTE: hooks must run unconditionally — the early return happens after them.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setExpanded(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  if (!user || location.pathname.startsWith('/login')) return null;

  return (
    <div className="guide-dock" ref={ref}>
      <button
        type="button"
        className={`guide-dock__btn ${expanded ? 'is-expanded' : ''}`}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onClick={(e) => { e.stopPropagation(); openGuide(); }}
        aria-expanded={expanded}
        aria-label="Guide me: step-by-step help"
        title="Guide me"
      >
        <span className="guide-dock__icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
          </svg>
        </span>
        <span className="guide-dock__label">Guide me</span>
      </button>
    </div>
  );
}

export default GuideMeLauncher;
