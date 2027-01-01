// ============================================================================
// NBTE TVET Research & Innovation — Public landing page
// NBTE ICT-style hero with animated logo, watermark background, 6 diverse
// projects, proper footer with contact details.
// ============================================================================

import { useMemo, useRef, useState } from 'react';
import { motion, useTransform } from 'framer-motion';
import { CountUp, ScrollProgress, SplitHeadline, Tilt, useParallax, useScrollReveal } from '../../components/public/landing/ScrollFX';
import { PathwayStory } from '../../components/public/landing/PathwayStory';
import { Link } from 'react-router-dom';
import { usePortalData } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { ThemeToggle } from '../../components/layout/ThemeToggle';
import { Modal } from '../../components/ui/Modal';
import { PublicEnquiryModal } from '../../components/public/PublicEnquiryModal';
import { CrestWatermark } from '../../components/public/CrestWatermark';
import { getPublicProject } from '../../rules/publication';
import type { PublicProject } from '../../rules/publication';
import { GUIDE_TOURS } from '../../guide/tours';

const WORKFLOW = [
  { step: '01', title: 'Institution submits', text: 'A TVET institution completes the 39-question innovation instrument.', icon: 'M12 5v14M5 12h14' },
  { step: '02', title: 'NBTE desk assigns', text: 'The desk officer checks completeness and assigns a committee reviewer.', icon: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
  { step: '03', title: 'Committee assesses', text: 'Ten checks and optional scoring produce a documented decision.', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a7.9 7.9 0 0 0 .1-1 7.9 7.9 0 0 0-.1-1l2-1.6-2-3.4-2.3 1a8 8 0 0 0-1.7-1L15 4h-4l-.4 2a8 8 0 0 0-1.7 1l-2.3-1-2 3.4L6.6 13a8 8 0 0 0 0 2l-2 1.6 2 3.4 2.3-1a8 8 0 0 0 1.7 1L11 22h4l.4-2a8 8 0 0 0 1.7-1l2.3 1 2-3.4Z' },
  { step: '04', title: 'Published nationally', text: 'The six-point gate releases only cleared content to the public showcase.', icon: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z' },
];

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

// Professional category photography (public/img/projects/cat-*.jpg, CC0 — see
// credits.json). Keyed by category code so renamed categories keep their art.
const CATEGORY_PHOTOS: Record<string, string> = {
  AGR: '/img/projects/cat-agriculture.jpg',
  ENV: '/img/projects/cat-environment.jpg',
  HLT: '/img/projects/cat-health.jpg',
  ICT: '/img/projects/cat-it.jpg',
  INN: '/img/projects/cat-prototype.jpg',
  REN: '/img/projects/cat-renewable.jpg',
  RES: '/img/projects/cat-research-output.jpg',
  PRD: '/img/projects/cat-research-product.jpg',
};

export default function LandingPage() {
  const data = usePortalData();
  const user = useAuthUser();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<PublicProject | null>(null);
  const [enquire, setEnquire] = useState<PublicProject | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  useScrollReveal(rootRef);
  const heroP = useParallax(heroRef);
  const copyY = useTransform(heroP, [0, 1], [0, -90]);
  const copyOpacity = useTransform(heroP, [0, 0.8], [1, 0]);
  const visualY = useTransform(heroP, [0, 1], [0, 140]);
  const visualScale = useTransform(heroP, [0, 1], [1, 0.9]);
  const visualRotate = useTransform(heroP, [0, 1], [0, -4]);
  const bgScale = useTransform(heroP, [0, 1], [1, 1.25]);

  const published = useMemo(
    () =>
      [...data.projects]
        // Newest first, matching the showcase — the freshest work leads.
        .sort((a, b) =>
          (b.published_at ?? b.updated_at).localeCompare(a.published_at ?? a.updated_at),
        )
        .map((project) => getPublicProject(project))
        .filter((item): item is PublicProject => Boolean(item)),
    [data.projects],
  );

  // Show 6 by default, expand to up to 12
  const featured = useMemo(
    () => published.slice(0, expanded ? 12 : 6),
    [published, expanded],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return published.filter(
      (item) =>
        (!q ||
          item.title.toLowerCase().includes(q) ||
          item.institution.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q)) &&
        (categoryFilter === 'all' || item.category === categoryFilter),
    );
  }, [published, query, categoryFilter]);

  const stats = [
    { value: data.institutions.filter((i) => i.status === 'approved_for_submission').length, label: 'TVET institutions' },
    { value: new Set(data.institutions.map((i) => i.state)).size, label: 'States represented' },
    { value: published.length, label: 'Published innovations' },
    { value: data.reviews.length, label: 'Peer reviews done' },
  ];

  // Category explorer — every chip counts real published records from the store.
  const categoryCards = useMemo(
    () =>
      data.categories
        .filter((c) => c.active)
        .map((c) => ({
          ...c,
          count: published.filter((item) => item.category === c.name).length,
        }))
        .sort((a, b) => b.count - a.count),
    [data.categories, published],
  );

  // Institution network — approved institutions only, straight from the store.
  const network = useMemo(
    () => data.institutions.filter((i) => i.status === 'approved_for_submission'),
    [data.institutions],
  );

  // Spotlight the freshest published innovation instead of a static quote.
  const spotlight = useMemo(() => {
    const freshest = [...data.projects]
      .filter((p) => p.status === 'published')
      .sort((a, b) => (b.published_at ?? b.updated_at).localeCompare(a.published_at ?? a.updated_at))[0];
    return freshest ? getPublicProject(freshest) : null;
  }, [data.projects]);

  // Transparency panel — live configuration from portal settings + rules.
  const activeRules = data.rules.filter((r) => r.enabled).length;
  const reviewsDone = data.reviews.length;
  const enquiriesHandled = data.enquiries.filter(
    (e) => e.status === 'responded' || e.status === 'closed',
  ).length;

  return (
    <div className="landing" ref={rootRef}>
      <ScrollProgress />
      {/* Persistent NBTE watermark behind screen */}
      <div className="landing-watermark" aria-hidden="true" />
      {/* Persistent NBTE crest — fixed behind every layer of the page */}
      <CrestWatermark />

      <header className="landing-nav">
        <div className="landing-nav__inner">
          <Link to="/" className="landing-brand">
            <img src="/img/brand/nbte-logo-dark.svg" alt="" width="36" height="36" />
            <img src="/img/brand/nbte-logo-light.svg" alt="" width="36" height="36" className="landing-brand__logo--light" />
            <span>
              <strong>{data.settings.portalName || 'NBTE TVET Innovation'}</strong>
              <small>{data.settings.brandTagline || 'Research & Innovation'}</small>
            </span>
          </Link>
          <nav className="landing-nav__links" aria-label="Public navigation">
            <a href="#innovations">Innovations</a>
            <a href="#categories">Fields</a>
            <a href="#network">Institutions</a>
            <a href="#how-it-works">How it works</a>
            <a href="#impact">Impact</a>
            <Link to="/publications">Showcase</Link>
          </nav>
          <div className="landing-nav__actions">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className="btn btn-primary btn-sm">Dashboard</Link>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">Sign in</Link>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ===== HERO — NBTE ICT style ===== */}
        <section className="landing-hero" ref={heroRef}>
          <motion.div className="landing-hero__bg" aria-hidden="true" style={{ scale: bgScale }} />
          <div className="landing-hero__aurora" aria-hidden="true"><i /><i /><i /></div>
          <div className="landing-hero__inner">
            <motion.div className="landing-hero__copy" style={{ y: copyY, opacity: copyOpacity }}>
              <span className="landing-eyebrow">
                <span className="landing-eyebrow__dot" />
                National Board for Technical Education
              </span>
              <SplitHeadline lines={[{ text: 'Nigeria’s TVET innovations,' }, { text: 'ready for the world.', accent: true }]} />
              <p>
                Discover breakthrough research and prototypes from polytechnics, colleges and
                universities across Nigeria — reviewed, cleared and published by NBTE.
              </p>
              <div className="landing-hero__actions reveal-in" style={{ animationDelay: '140ms' }}>
                <a href="#innovations" className="btn btn-primary btn-lg">Explore innovations</a>
                {user ? (
                  <Link to="/dashboard" className="btn btn-ghost btn-lg">Dashboard</Link>
                ) : (
                  <Link to="/login" className="btn btn-ghost btn-lg">Institution sign in</Link>
                )}
              </div>
              <div className="landing-hero__trust reveal-in" style={{ animationDelay: '220ms' }}>
                <div className="landing-avatars" aria-hidden="true">
                  <span>K</span><span>Y</span><span>A</span><span>+</span>
                </div>
                <p>
                  <strong>{data.institutions.filter((i) => i.status === 'approved_for_submission').length} institutions</strong>{' '}
                  already building with NBTE
                </p>
              </div>
            </motion.div>

            <motion.div className="landing-hero__visual" aria-hidden="true" style={{ y: visualY, scale: visualScale, rotate: visualRotate }}>
              <div className="hero-glow" />
              {featured.slice(0, 2).map((item, i) => (
                <article className={`hero-float hero-float--${i + 1}`} key={item.id}>
                  <Tilt className="hero-float__tilt" max={8}>
                    <PublicThumb item={item} className="hero-float__thumb" />
                    <div className="hero-float__body">
                      <span className="hero-float__cat">{item.institution}</span>
                      <strong>{item.title}</strong>
                    </div>
                  </Tilt>
                </article>
              ))}
              <div className="hero-badge">
                <span className="hero-badge__icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </span>
                <div>
                  <strong>NBTE cleared</strong>
                  <small>Every innovation verified</small>
                </div>
              </div>
              <div className="hero-chip hero-chip--one">39-question submission</div>
              <div className="hero-chip hero-chip--two">10-check peer review</div>
            </motion.div>
          </div>

          <div className="landing-stats reveal-in" style={{ animationDelay: '180ms' }}>
            {stats.map((s) => (
              <div className="landing-stat" key={s.label}>
                <strong>{typeof s.value === 'number' ? <CountUp to={s.value} /> : s.value}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ===== INNOVATIONS — 6 diverse projects ===== */}
        <section className="landing-section" id="innovations">
          <div className="landing-section__head reveal-in">
            <div>
              <span className="landing-kicker">Published innovations</span>
              <h2>Built in Nigeria. Ready for industry.</h2>
              <p>Browse NBTE-cleared projects from TVET institutions across the country.</p>
            </div>
            <div className="landing-showcase-tools reveal-in" style={{ animationDelay: '80ms' }}>
              <div className="landing-search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search innovations or institutions…"
                  aria-label="Search published innovations"
                />
              </div>
              <div className="landing-categories reveal-in" style={{ animationDelay: '120ms' }}>
                <label className="landing-cat__label">Category</label>
                <select
                  className="landing-cat-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">All categories</option>
                  {data.categories
                    .filter((c) => c.active)
                    .map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>

          {filtered.length > 0 ? (
            <div className="landing-grid reveal-stagger">
              {filtered.slice(0, expanded ? 12 : 6).map((item) => (
                <article className="innovation-card reveal-in" key={item.id}>
                  <button type="button" className="innovation-card__open" onClick={() => setSelected(item)}>
                    <PublicThumb item={item} className="innovation-card__thumb" />
                    <div className="innovation-card__body">
                      <span className="innovation-card__institution">{item.institution}</span>
                      <h3>{item.title}</h3>
                      <p>{item.summary}</p>
                      <span className="innovation-card__cta">Read the innovation →</span>
                    </div>
                  </button>
                  <button type="button" className="innovation-card__enquire" onClick={() => setEnquire(item)}>
                    Enquire about this innovation
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="landing-empty reveal-in">
              <p>No published innovations match your search yet.</p>
              {query && <button type="button" className="btn btn-ghost" onClick={() => setQuery('')}>Clear search</button>}
            </div>
          )}
          {published.length > 0 && (
            <div className="landing-expand-controls reveal-in">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? 'Show fewer' : 'Show more'}
              </button>
              <Link
                to="/publications"
                className="btn btn-primary"
              >
                See all →
              </Link>
            </div>
          )}
        </section>

        {/* ===== CATEGORY EXPLORER — counts pulled from the store ===== */}
        <section className="landing-section landing-cats" id="categories">
          <div className="landing-section__head reveal-in">
            <div>
              <span className="landing-kicker">Explore by field</span>
              <h2>Every discipline has a home here</h2>
              <p>Pick a category to filter the showcase — counts update live from the NBTE register.</p>
            </div>
          </div>
          <div className="cat-grid reveal-stagger">
            {categoryCards.map((cat) => (
              <button
                type="button"
                key={cat.id}
                className={`cat-card reveal-in ${categoryFilter === cat.name ? 'is-active' : ''}`}
                onClick={() => {
                  setCategoryFilter(categoryFilter === cat.name ? 'all' : cat.name);
                  setQuery('');
                  document.getElementById('innovations')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                {CATEGORY_PHOTOS[cat.code] && (
                  <span
                    className="cat-card__media"
                    style={{ backgroundImage: `url(${CATEGORY_PHOTOS[cat.code]})` }}
                    aria-hidden="true"
                  />
                )}
                <span className="cat-card__scrim" aria-hidden="true" />
                <span className={`cat-card__dot cat-card__dot--${cat.tone || 'green'}`} aria-hidden="true" />
                <strong>{cat.name}</strong>
                <small>{cat.count} published {cat.count === 1 ? 'innovation' : 'innovations'}</small>
                <span className="cat-card__arrow" aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        </section>

        {/* ===== HOW IT WORKS — pinned, scroll-scrubbed story ===== */}
        <div id="how-it-works">
          <PathwayStory chapters={WORKFLOW} />
        </div>

        {/* ===== INSTITUTION NETWORK — approved institutions from the registry ===== */}
        <section className="landing-section landing-network" id="network">
          <div className="landing-section__head landing-section__head--center reveal-in">
            <div>
              <span className="landing-kicker">The network</span>
              <h2>Approved institutions building with NBTE</h2>
              <p>
                {network.length} institutions across{' '}
                {new Set(network.map((i) => i.state)).size} states are cleared to submit
                innovations to the national register.
              </p>
            </div>
          </div>
          <div className="network-grid reveal-stagger">
            {network.slice(0, 9).map((inst) => (
              <div className="network-card reveal-in" key={inst.id}>
                <span className="network-card__mark" aria-hidden="true">
                  {inst.name.split(' ').slice(0, 2).map((w) => w[0]).join('')}
                </span>
                <div>
                  <strong>{inst.name}</strong>
                  <small>{inst.state} · {inst.zone}</small>
                </div>
              </div>
            ))}
          </div>
          {network.length > 9 && (
            <p className="network-more reveal-in">+ {network.length - 9} more institutions on the register</p>
          )}
        </section>

        {/* ===== IMPACT ===== */}
        <section className="landing-impact" id="impact">
          <div className="landing-impact__copy reveal-in">
            <span className="landing-kicker landing-kicker--light">Why it matters</span>
            <h2>Turning TVET research into jobs, products and community impact.</h2>
            <p>
              The portal gives institutions a credible national stage, gives industry a vetted
              pipeline of homegrown solutions, and gives NBTE a single source of truth for
              innovation across the technical education system.
            </p>
            <div className="landing-impact__points reveal-in" style={{ animationDelay: '80ms' }}>
              <div><strong>4 fields only</strong><span>Institution, title, summary and a cleared photo are ever public.</span></div>
              <div><strong>Human review</strong><span>Every submission passes a ten-check technical assessment.</span></div>
              <div><strong>Industry routing</strong><span>Enquiries are routed to the right institution by NBTE, with consent.</span></div>
            </div>
            <Link to="/login" className="btn btn-primary btn-lg reveal-in" style={{ animationDelay: '160ms' }}>Join the network</Link>
          </div>
          <div className="landing-impact__panel reveal-in" style={{ animationDelay: '120ms' }}>
            <span className="landing-impact__tag">Fresh from the register</span>
            {spotlight ? (
              <>
                <PublicThumb item={spotlight} className="landing-impact__thumb" />
                <p className="landing-impact__quote">{spotlight.title}</p>
                <div className="landing-impact__person">
                  <span>{spotlight.institution.charAt(0)}</span>
                  <div>
                    <strong>{spotlight.institution}</strong>
                    <small>{spotlight.category}</small>
                  </div>
                </div>
              </>
            ) : (
              <p className="landing-impact__quote">
                New cleared innovations are published here as soon as they pass the six-point gate.
              </p>
            )}
            <div className="landing-impact__metric">
              <span>Published innovations</span>
              <strong>{published.length}</strong>
            </div>
          </div>
        </section>

        {/* ===== TRANSPARENCY — live rules & settings from the portal ===== */}
        <section className="landing-section landing-trust" id="transparency">
          <div className="landing-section__head landing-section__head--center reveal-in">
            <div>
              <span className="landing-kicker">Built on rules, not promises</span>
              <h2>Transparency you can verify</h2>
              <p>Every figure below is read live from the NBTE portal configuration.</p>
            </div>
          </div>
          <div className="trust-grid reveal-stagger">
            <article className="trust-card reveal-in">
              <strong>{data.settings.reviewPassScore}</strong>
              <span>Pass score out of 100</span>
              <p>Reviews scoring below this mark cannot clear a project for publication.</p>
            </article>
            <article className="trust-card reveal-in">
              <strong>{data.settings.defaultReviewDays} days</strong>
              <span>Standard review window</span>
              <p>Every assigned review carries a due date so nothing sits unattended.</p>
            </article>
            <article className="trust-card reveal-in">
              <strong>{activeRules}</strong>
              <span>Active business rules</span>
              <p>Validation, workflow and publication guardrails enforced on every submission.</p>
            </article>
            <article className="trust-card reveal-in">
              <strong>{reviewsDone}</strong>
              <span>Peer reviews completed</span>
              <p>Ten-check technical assessments recorded with scores, reasons and decisions.</p>
            </article>
            <article className="trust-card reveal-in">
              <strong>{enquiriesHandled}</strong>
              <span>Industry enquiries answered</span>
              <p>Routed with consent to the right institution, then tracked to a response.</p>
            </article>
            <article className="trust-card reveal-in">
              <strong>{data.settings.publicationGate ? '6-point' : 'Open'}</strong>
              <span>Publication gate</span>
              <p>
                {data.settings.publicationGate
                  ? 'Summary, photo, caption, restrictions, declarations and approval must all be current.'
                  : 'The publication gate is currently switched off in portal settings.'}
              </p>
            </article>
          </div>
        </section>

        {/* ===== GUIDES — pulled from the guided tour catalogue ===== */}
        <section className="landing-section landing-guides" id="guides">
          <div className="landing-section__head reveal-in">
            <div>
              <span className="landing-kicker">Learn the portal</span>
              <h2>Guided tours for every role</h2>
              <p>Short, page-aware walkthroughs that explain the portal while you use it.</p>
            </div>
            <Link to="/guides" className="btn btn-ghost reveal-in" style={{ animationDelay: '80ms' }}>
              All guides →
            </Link>
          </div>
          <div className="guides-grid reveal-stagger">
            {GUIDE_TOURS.slice(0, 6).map((tour) => (
              <Link to="/guides" className="tour-card reveal-in" key={tour.id}>
                <span className="tour-card__steps">{tour.steps.length} steps</span>
                <strong>{tour.title}</strong>
                <p>{tour.summary}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* ===== PREMIUM / PARTNERS ===== */}
        <section className="landing-section landing-premium" id="partners">
          <div className="landing-section__head landing-section__head--center reveal-in">
            <div>
              <span className="landing-kicker">Trusted by the TVET ecosystem</span>
              <h2>Institutions and industry working together</h2>
              <p>NBTE connects cleared research with partners who can take it to market.</p>
            </div>
          </div>
          <div className="landing-premium__grid reveal-stagger">
            <article className="premium-card reveal-in">
              <span className="premium-card__badge">For institutions</span>
              <h3>Submit and track innovations</h3>
              <p>Complete the 39-question instrument, watch clearance progress, and respond to industry enquiries — all in one workspace.</p>
            </article>
            <article className="premium-card reveal-in">
              <span className="premium-card__badge">For industry</span>
              <h3>Discover homegrown solutions</h3>
              <p>Browse NBTE-cleared prototypes and research from polytechnics and colleges, then enquire about the ones that fit your needs.</p>
            </article>
            <article className="premium-card reveal-in">
              <span className="premium-card__badge">For NBTE</span>
              <h3>One source of truth</h3>
              <p>A single national register of TVET innovation, with reviews, gate checks and publication decisions recorded transparently.</p>
            </article>
          </div>
        </section>

        {/* ===== CTA ===== */}
        <section className="landing-cta reveal-in">
          <div>
            <h2>Have an innovation ready for the national stage?</h2>
            <p>Institution desk officers can submit projects, track clearance and respond to industry enquiries in one place.</p>
          </div>
          {user ? (
            <Link to="/dashboard" className="btn btn-primary btn-lg">Dashboard</Link>
          ) : (
            <Link to="/login" className="btn btn-primary btn-lg">Sign in to submit</Link>
          )}
        </section>
      </main>

      {/* ===== FOOTER — proper NBTE footer ===== */}
      <footer className="landing-footer">
        <div className="landing-footer__inner reveal-in">
          <div className="landing-footer__brand">
            <img src="/img/brand/nbte-logo-dark.svg" alt="" width="36" height="36" />
            <img src="/img/brand/nbte-logo-light.svg" alt="" width="36" height="36" className="landing-footer__brand__logo--light" />
            <div>
              <strong>{data.settings.portalName || 'National Board for Technical Education'}</strong>
              <small>{data.settings.brandTagline || 'TVET Innovation Portal'}</small>
            </div>
          </div>

          <div className="landing-footer__contact">
            <h4>Contact NBTE</h4>
            {data.settings.contactAddress && (
              <p className="landing-footer__contact-item">
                <span aria-hidden="true">📍</span>
                {data.settings.contactAddress}
              </p>
            )}
            {data.settings.supportEmail && (
              <p className="landing-footer__contact-item">
                <span aria-hidden="true">✉️</span>
                {data.settings.supportEmail}
              </p>
            )}
            {data.settings.contactPhone && (
              <p className="landing-footer__contact-item">
                <span aria-hidden="true">📞</span>
                {data.settings.contactPhone}
              </p>
            )}
            {data.settings.portalName && (
              <p className="landing-footer__contact-item">
                <span aria-hidden="true">🌐</span>
                www.nbte.gov.ng
              </p>
            )}
          </div>

          <div className="landing-footer__links">
            <a href="#innovations">Innovations</a>
            <a href="#categories">Fields</a>
            <a href="#network">Institutions</a>
            <a href="#how-it-works">How it works</a>
            <a href="#transparency">Transparency</a>
            <a href="#guides">Guides</a>
            <Link to="/publications">Showcase</Link>
            {user ? (
              <Link to="/dashboard">Dashboard</Link>
            ) : (
              <Link to="/login">Sign in</Link>
            )}
          </div>
        </div>

        <div className="landing-footer__bottom reveal-in">
          <p>© {new Date().getFullYear()} National Board for Technical Education. All rights reserved.</p>
          <div className="landing-footer__terms">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Use</a>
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
