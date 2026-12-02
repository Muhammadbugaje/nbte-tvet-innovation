// ============================================================================
// NBTE TVET Research & Innovation — Public showcase
// The public projection is exactly four items: institution, title, summary,
// and a cleared photograph with caption (category + slug are allowed extras).
// Publication dates are used ONLY for filtering/sorting and are never rendered.
// ============================================================================

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../components/layout/ThemeToggle';
import { Modal } from '../../components/ui/Modal';
import { PublicEnquiryModal } from '../../components/public/PublicEnquiryModal';
import { usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { getPublicProject } from '../../rules/publication';
import type { PublicProject } from '../../rules/publication';

function PublicThumb({ item, className }: { item: PublicProject; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`project-thumb ${className ?? ''}`}>
      {item.photo && !failed ? (
        <img src={item.photo.url} alt={item.photo.caption || item.title} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span className="project-thumb__fallback" aria-hidden="true">{item.title.charAt(0)}</span>
      )}
    </div>
  );
}

type DateWindow = 'all' | '30' | '90' | 'year';
type SortMode = 'newest' | 'oldest' | 'a-z' | 'z-a';

interface ShowcaseEntry {
  item: PublicProject;
  /** Internal only — drives the date filter and sort, never rendered. */
  publishedAt: string;
}

const DATE_LABELS: Record<DateWindow, string> = {
  all: 'Any time',
  '30': 'Last 30 days',
  '90': 'Last 90 days',
  year: 'This year',
};

export default function PublicationsShowcasePage() {
  const data = usePortalData();
  const user = useAuthUser();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [institutionFilter, setInstitutionFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateWindow>('all');
  const [sort, setSort] = useState<SortMode>('newest');
  const [selected, setSelected] = useState<PublicProject | null>(null);
  const [enquire, setEnquire] = useState<PublicProject | null>(null);

  // Published projection + the internal timestamp that travels beside it.
  const entries: ShowcaseEntry[] = useMemo(
    () =>
      data.projects
        .map((project) => {
          const item = getPublicProject(project);
          return item ? { item, publishedAt: project.published_at ?? project.updated_at } : null;
        })
        .filter((entry): entry is ShowcaseEntry => entry !== null),
    [data.projects],
  );

  const institutions = useMemo(
    () => [...new Set(entries.map((e) => e.item.institution))].sort(),
    [entries],
  );

  const categories = useMemo(
    () => data.categories.filter((c) => c.active).map((c) => c.name),
    [data.categories],
  );

  const hasActiveFilters =
    query.trim() !== '' || categoryFilter !== 'all' || institutionFilter !== 'all' || dateFilter !== 'all';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const windowMs =
      dateFilter === '30' ? 30 * 86400000 : dateFilter === '90' ? 90 * 86400000 : null;
    const thisYear = new Date().getFullYear();

    const result = entries.filter(({ item, publishedAt }) => {
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.institution.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesInstitution = institutionFilter === 'all' || item.institution === institutionFilter;
      let matchesDate = true;
      if (windowMs !== null) {
        matchesDate = now - new Date(publishedAt).getTime() <= windowMs;
      } else if (dateFilter === 'year') {
        matchesDate = new Date(publishedAt).getFullYear() === thisYear;
      }
      return matchesQuery && matchesCategory && matchesInstitution && matchesDate;
    });

    result.sort((a, b) => {
      if (sort === 'a-z') return a.item.title.localeCompare(b.item.title);
      if (sort === 'z-a') return b.item.title.localeCompare(a.item.title);
      if (sort === 'oldest') return a.publishedAt.localeCompare(b.publishedAt);
      return b.publishedAt.localeCompare(a.publishedAt);
    });

    return result;
  }, [entries, query, categoryFilter, institutionFilter, dateFilter, sort]);

  const clearFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setInstitutionFilter('all');
    setDateFilter('all');
  };

  // Active filter chips — one removable pill per engaged control.
  const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (query.trim()) chips.push({ key: 'q', label: `“${query.trim()}”`, onClear: () => setQuery('') });
  if (categoryFilter !== 'all') {
    chips.push({ key: 'cat', label: categoryFilter, onClear: () => setCategoryFilter('all') });
  }
  if (institutionFilter !== 'all') {
    chips.push({ key: 'inst', label: institutionFilter, onClear: () => setInstitutionFilter('all') });
  }
  if (dateFilter !== 'all') {
    chips.push({ key: 'date', label: DATE_LABELS[dateFilter], onClear: () => setDateFilter('all') });
  }

  const stats = [
    { value: entries.length, label: 'Published' },
    { value: institutions.length, label: 'Institutions' },
    { value: categories.filter((c) => entries.some((e) => e.item.category === c)).length, label: 'Fields' },
  ];

  return (
    <div className="landing showcase-page">
      <header className="landing-nav">
        <div className="landing-nav__inner">
          <Link to="/" className="landing-brand">
            <img src="/img/brand/nbte-logo-dark.svg" alt="" width="36" height="36" />
            <img src="/img/brand/nbte-logo-light.svg" alt="" width="36" height="36" className="landing-brand__logo--light" />
            <span><strong>NBTE</strong><small>TVET Innovation</small></span>
          </Link>
          <nav className="landing-nav__links" aria-label="Public navigation">
            <Link to="/">Home</Link>
            <Link to="/#innovations">Innovations</Link>
            <Link to="/#how-it-works">How it works</Link>
          </nav>
          <div className="landing-nav__actions">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className="btn btn-primary btn-sm">Dashboard</Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-ghost btn-sm showcase-nav__signup">Create account</Link>
                <Link to="/login" className="btn btn-primary btn-sm">Sign in</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ===== HERO — search-first showcase header ===== */}
      <section className="showcase-hero">
        <div className="showcase-hero__bg" aria-hidden="true" />
        <div className="showcase-hero__inner">
          <span className="landing-kicker landing-kicker--light">Public showcase</span>
          <h1>Published innovations</h1>
          <p className="showcase-hero__lede">
            Every project below has cleared NBTE's six-point publication gate — real research and
            innovation from TVET institutions across Nigeria.
          </p>

          <div className="showcase-hero__search landing-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search innovations, institutions or fields…"
              aria-label="Search published innovations"
            />
            {query && (
              <button type="button" className="showcase-hero__clear" onClick={() => setQuery('')} aria-label="Clear search">
                ×
              </button>
            )}
          </div>

          <div className="showcase-hero__stats">
            {stats.map((s) => (
              <div className="showcase-hero__stat" key={s.label}>
                <strong>{s.value}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <main className="landing-section showcase-main">
        {/* ===== FILTER BAR ===== */}
        <div className="showcase-toolbar" role="search" aria-label="Filter published innovations">
          <div className="showcase-toolbar__fields">
            <label className="showcase-field">
              <span>Category</span>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="showcase-field">
              <span>Institution</span>
              <select value={institutionFilter} onChange={(e) => setInstitutionFilter(e.target.value)}>
                <option value="all">All institutions</option>
                {institutions.map((inst) => (
                  <option key={inst} value={inst}>{inst}</option>
                ))}
              </select>
            </label>

            <label className="showcase-field">
              <span>Date published</span>
              <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value as DateWindow)}>
                {(Object.keys(DATE_LABELS) as DateWindow[]).map((key) => (
                  <option key={key} value={key}>{DATE_LABELS[key]}</option>
                ))}
              </select>
            </label>

            <label className="showcase-field">
              <span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="a-z">A–Z</option>
                <option value="z-a">Z–A</option>
              </select>
            </label>
          </div>

          <div className="showcase-toolbar__meta">
            <span className="showcase-count" aria-live="polite">
              <strong>{filtered.length}</strong> of {entries.length} innovation{entries.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilters && (
              <button type="button" className="showcase-clear" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        {chips.length > 0 && (
          <div className="showcase-chips" aria-label="Active filters">
            {chips.map((chip) => (
              <button type="button" className="showcase-chip" key={chip.key} onClick={chip.onClear}>
                {chip.label}
                <span aria-hidden="true">×</span>
                <span className="sr-only">Remove filter</span>
              </button>
            ))}
          </div>
        )}

        {/* ===== RESULTS ===== */}
        {filtered.length ? (
          <div className="landing-grid showcase-grid">
            {filtered.map(({ item }) => (
              <article className="innovation-card reveal-in" key={item.id}>
                <button type="button" className="innovation-card__open" onClick={() => setSelected(item)}>
                  <PublicThumb item={item} className="innovation-card__thumb" />
                  <div className="innovation-card__body">
                    <span className="innovation-card__institution">{item.institution}</span>
                    <h3>{item.title}</h3>
                    <p>{item.summary}</p>
                    <div className="innovation-card__foot">
                      <span className="innovation-card__cat">{item.category}</span>
                      <span className="innovation-card__cta">Read the innovation →</span>
                    </div>
                  </div>
                </button>
                <button type="button" className="innovation-card__enquire" onClick={() => setEnquire(item)}>
                  Enquire about this innovation
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="landing-empty showcase-empty">
            <div className="showcase-empty__icon" aria-hidden="true">⌕</div>
            <h3>No innovations match your filters</h3>
            <p>Try a different institution or category, or clear the filters to see everything.</p>
            <button type="button" className="btn btn-primary" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        )}

        <div className="showcase-privacy">
          <strong>What you see is all that is public.</strong>
          <p>
            NBTE publishes only four items for each project: the institution, the project title, the
            cleared summary and a cleared photograph with its caption. Contacts, evidence, scores and
            internal references stay private.
          </p>
        </div>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer__inner">
          <div className="landing-footer__brand">
            <img src="/img/brand/nbte-app-icon.svg" alt="" width="34" height="34" />
            <div><strong>National Board for Technical Education</strong><small>TVET Innovation Portal</small></div>
          </div>
          <p>© {new Date().getFullYear()} NBTE. All rights reserved.</p>
          <div className="landing-footer__links">
            <Link to="/">Home</Link>
            {user ? <Link to="/dashboard">Dashboard</Link> : <Link to="/login">Sign in</Link>}
          </div>
        </div>
      </footer>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title}
        description={selected?.institution}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>Close</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const item = selected;
                setSelected(null);
                setEnquire(item);
              }}
            >
              Enquire about this innovation
            </button>
          </>
        }
      >
        {selected && (
          <div className="project-modal">
            <PublicThumb item={selected} className="project-modal__photo" />
            <div className="project-modal__meta">
              <span>{selected.institution}</span>
            </div>
            <p className="project-modal__summary">{selected.summary}</p>
            {selected.photo?.caption && <small className="project-modal__caption">{selected.photo.caption}</small>}
          </div>
        )}
      </Modal>

      <PublicEnquiryModal open={Boolean(enquire)} project={enquire} onClose={() => setEnquire(null)} />
    </div>
  );
}
