// ============================================================================
// NBTE TVET Research & Innovation — Dashboard (Home)
// Redesigned in pieces: hero → KPI strip → real Recharts charts → work grid.
// ============================================================================

import { CountUp } from '../../components/motion/CountUp';
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuthUser } from '../../store/authStore';
import { usePortalData } from '../../store/portalStore';
import { evaluateGate } from '../../rules/publication';
import { StatusBadge } from '../../components/workflow/Badges';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { CrestWatermark } from '../../components/public/CrestWatermark';
import {
  CategoryBars,
  CHART_COLORS,
  ChartCard,
  DecisionColumns,
  FunnelBars,
  GateReadiness,
  StatusDonut,
  TrendChart,
  useGateRows,
  useTrendData,
} from './DashboardCharts';

type Tone = 'green' | 'blue' | 'amber' | 'violet' | 'teal' | 'rose';

interface Stat {
  label: string;
  value: string;
  delta: string;
  icon: string;
  tone: Tone;
  up?: boolean;
}

interface Action {
  label: string;
  hint: string;
  to: string;
  icon: string;
  tone: Tone;
}

const icon = {
  building: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  clock: 'M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  check: 'm20 6-11 11-5-5',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm14 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a4 4 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 1 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z',
  assign: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M9 5a3 3 0 0 0 6 0 M9 11h6 M9 15h4',
};

const WORKFLOW_STAGES = [
  { step: '01', label: 'Draft', hint: 'Institution prepares the 39 answers' },
  { step: '02', label: 'Submitted', hint: 'Desk officer assigns a reviewer' },
  { step: '03', label: 'Under review', hint: 'Ten checks and a decision' },
  { step: '04', label: 'Approved', hint: 'The six-point gate is checked' },
  { step: '05', label: 'Published', hint: 'Only four fields go public' },
];

const STATUS_COLORS: Record<string, string> = {
  draft: CHART_COLORS.slate,
  submitted: CHART_COLORS.blue,
  under_review: CHART_COLORS.amber,
  hold: CHART_COLORS.rose,
  approved: CHART_COLORS.teal,
  published: CHART_COLORS.green,
  rejected: '#ef4444',
  withdrawn: '#64748b',
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  hold: 'On hold',
  approved: 'Approved',
  published: 'Published',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function relative(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60_000));
  if (minutes < 60) return `${minutes || 1}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function currentWorkflowIndex(projectStatus: string): number {
  const order = ['draft', 'submitted', 'under_review', 'approved', 'published'];
  return order.indexOf(projectStatus);
}

function statusCount(projects: any[], status: string) {
  return projects.filter((p) => p.status === status).length;
}

/* ---------------------------------------------------- shared chart pieces -- */

function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="stat-strip reveal-stagger">
      {stats.map((stat) => (
        <div key={stat.label} className="stat-item reveal-in">
          <span className="stat-item__label">{stat.label}</span>
          <strong className="stat-item__value"><CountUp value={stat.value} /></strong>
          <span className={`stat-item__sub ${stat.up ? 'is-up' : ''}`}>{stat.delta}</span>
        </div>
      ))}
    </div>
  );
}

function SectionHead({ label, title, badge }: { label: string; title: string; badge?: string }) {
  return (
    <div className="section__head">
      <div>
        <span className="section__label">{label}</span>
        <h3 className="section__title">{title}</h3>
      </div>
      {badge && <Badge variant="success">{badge}</Badge>}
    </div>
  );
}

/* ============================================================================ Partner dashboard */

function PartnerDashboard() {
  const user = useAuthUser();
  const data = usePortalData();

  const myEnquiries = useMemo(
    () =>
      data.enquiries
        .filter((e) => e.email.toLowerCase() === (user?.email ?? '').toLowerCase())
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [data.enquiries, user?.email],
  );

  const published = useMemo(
    () =>
      data.projects
        .filter((p) => p.status === 'published')
        .sort((a, b) => (b.published_at ?? b.updated_at).localeCompare(a.published_at ?? a.updated_at)),
    [data.projects],
  );

  const responded = myEnquiries.filter((e) => e.status === 'responded' || e.status === 'closed').length;
  const open = myEnquiries.length - responded;
  const firstName = user?.full_name?.split(' ')[0] ?? 'there';

  const enquirySlices = useMemo(() => {
    const counts = [
      { name: 'New', value: myEnquiries.filter((e) => e.status === 'new').length, color: CHART_COLORS.blue },
      { name: 'Routed', value: myEnquiries.filter((e) => e.status === 'routed').length, color: CHART_COLORS.violet },
      { name: 'Responded', value: myEnquiries.filter((e) => e.status === 'responded').length, color: CHART_COLORS.green },
      { name: 'Closed', value: myEnquiries.filter((e) => e.status === 'closed').length, color: CHART_COLORS.slate },
    ];
    return counts;
  }, [myEnquiries]);

  const categoryData = useMemo(() => {
    const byCat = new Map<string, number>();
    published.forEach((p) => byCat.set(p.category, (byCat.get(p.category) ?? 0) + 1));
    return [...byCat.entries()].map(([name, value]) => ({ name, value }));
  }, [published]);

  const topPublished = useMemo(() => published.slice(0, 6), [published]);

  return (
    <div className="dashboard-page reveal-in">
      <section className="page-hero">
        <div className="page-hero__bg" aria-hidden="true" />
        <CrestWatermark className="page-hero__crest" />
        <div className="page-hero__content">
          <span className="page-hero__eyebrow">
            <span className="dash-hero__dot" /> Industry partner ·{' '}
            {new Date().toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          <h2>{greeting()}, {firstName}</h2>
          <p>
            Browse cleared innovations from Nigeria&apos;s TVET institutions and track the enquiries
            you have sent. Only published summaries and cleared photographs are shown here.
          </p>
          <div className="page-hero__actions">
            <NavLink to="/" className="btn btn-ghost btn-lg">
              ← Back to homepage
            </NavLink>
            <NavLink to="/publications" className="btn btn-primary btn-lg">
              Explore the showcase
            </NavLink>
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <SectionHead label="Your engagement" title="Enquiries at a glance" badge="Live data" />
        <StatStrip
          stats={[
            { label: 'Enquiries sent', value: String(myEnquiries.length), delta: `${open} awaiting a reply`, icon: icon.message, tone: 'rose' },
            { label: 'Answered', value: String(responded), delta: 'Institution responded', icon: icon.check, tone: 'teal', up: responded > 0 },
            { label: 'Published innovations', value: String(published.length), delta: 'Cleared for the public', icon: icon.folder, tone: 'blue' },
          ]}
        />
      </section>

      {/* Partner charts — real data, two cards side by side */}
      <section className="section">
        <SectionHead label="Insights" title="What is happening in the showcase" badge="Live data" />
        <div className="dash-charts dash-charts--two reveal-stagger">
          <ChartCard title="Your enquiry journey" hint="Status of every enquiry you have sent" className="reveal-in">
            <StatusDonut data={enquirySlices} totalLabel="enquiries" />
          </ChartCard>
          <ChartCard title="Cleared innovations by field" hint="Published records grouped by category" className="reveal-in">
            {categoryData.length ? (
              <CategoryBars data={categoryData} />
            ) : (
              <p className="chart-empty">Nothing published yet.</p>
            )}
          </ChartCard>
        </div>
      </section>

      <div className="dash-grid">
        <Card className="dash-panel dash-area-recent reveal-in">
          <div className="card-header">
            <div>
              <h3>My enquiries</h3>
              <p className="dash-subtle">Your latest submissions to NBTE</p>
            </div>
            <NavLink to="/enquiries" className="dash-link">View all →</NavLink>
          </div>
          {myEnquiries.length ? (
            <div className="table-wrap">
              <table className="data-table dash-table">
                <thead>
                  <tr><th>Reference</th><th>Innovation</th><th>Status</th><th>Sent</th></tr>
                </thead>
                <tbody>
                  {myEnquiries.slice(0, 5).map((enquiry) => (
                    <tr key={enquiry.id}>
                      <td><NavLink to={`/enquiries/${enquiry.id}`} className="dash-table__title">{enquiry.reference}</NavLink></td>
                      <td className="dash-table__inst">{enquiry.project_title ?? 'General enquiry'}</td>
                      <td><Badge variant={enquiry.status === 'responded' ? 'success' : enquiry.status === 'closed' ? 'neutral' : 'info'}>{enquiry.status.replace(/_/g, ' ')}</Badge></td>
                      <td className="dash-table__time">{relative(enquiry.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <h3>No enquiries yet</h3>
              <p>Open the showcase and send an enquiry about an innovation that interests you.</p>
              <NavLink to="/" className="btn btn-primary" style={{ marginTop: '0.75rem' }}>
                Explore the showcase
              </NavLink>
            </div>
          )}
        </Card>

        <Card className="dash-panel dash-area-activity reveal-in">
          <div className="card-header">
            <div>
              <h3>Latest cleared records</h3>
              <p className="dash-subtle">Fresh from the NBTE gate</p>
            </div>
            <NavLink to="/" className="dash-link">Showcase →</NavLink>
          </div>
          {topPublished.length ? (
            <div className="related-list reveal-stagger">
              {topPublished.map((project) => (
                <NavLink key={project.id} to="/" className="related-item related-item--button reveal-in">
                  <span className="related__title">{project.title}</span>
                  <span className="related__ref">{project.institution_name}</span>
                </NavLink>
              ))}
            </div>
          ) : (
            <div className="empty-state"><h3>Nothing published yet</h3><p>Cleared innovations will appear here.</p></div>
          )}
        </Card>
      </div>

      <p className="dash-role">
        Signed in as <strong>{user?.full_name}</strong> · <span>Industry partner</span>
      </p>
    </div>
  );
}

/* ============================================================================ Staff dashboard */

function StaffDashboard() {
  const user = useAuthUser();
  const data = usePortalData();
  const firstName = user?.full_name?.split(' ')[0] ?? 'there';
  const role = user?.role ?? 'institution_desk_officer';
  const roleLabel = role.replace(/_/g, ' ');
  const isInstitution = role === 'institution_desk_officer';

  const projects = useMemo(
    () => (isInstitution ? data.projects.filter((p) => p.institution_id === user?.institution_id) : data.projects),
    [data.projects, isInstitution, user?.institution_id],
  );

  const enquiries = useMemo(
    () => (isInstitution ? data.enquiries.filter((e) => e.routed_to_id === user?.institution_id) : data.enquiries),
    [data.enquiries, isInstitution, user?.institution_id],
  );

  const published = statusCount(projects, 'published');
  const approved = statusCount(projects, 'approved');
  const inReview = statusCount(projects, 'under_review');
  const submitted = statusCount(projects, 'submitted');
  const drafts = statusCount(projects, 'draft');
  const holds = statusCount(projects, 'hold');
  const openEnquiries = enquiries.filter((e) => ['new', 'held', 'routed'].includes(e.status)).length;
  const awaitingRouting = enquiries.filter((e) => e.status === 'new').length;
  const unassigned = data.projects.filter((p) => p.status === 'submitted' && !p.assigned_reviewer_id).length;
  const myReviews = data.projects.filter((p) => p.assigned_reviewer_id === user?.id && ['under_review', 'hold'].includes(p.status));
  const overdueReviews = myReviews.filter((p) => p.review_due_at && new Date(p.review_due_at).getTime() < Date.now()).length;
  const completedReviews = data.reviews.filter((r) => r.reviewer_id === user?.id);

  const roleStats = useMemo<Stat[]>(() => {
    if (isInstitution) {
      return [
        { label: 'My projects', value: String(projects.length), delta: `${drafts} draft${drafts === 1 ? '' : 's'}`, icon: icon.folder, tone: 'blue' },
        { label: 'In review', value: String(inReview + submitted), delta: holds ? `${holds} on hold` : 'No holds', icon: icon.clock, tone: 'amber' },
        { label: 'Published', value: String(published), delta: `${approved} approved`, up: published > 0, icon: icon.check, tone: 'teal' },
        { label: 'Enquiries routed', value: String(enquiries.length), delta: `${openEnquiries} open`, icon: icon.message, tone: 'rose' },
      ];
    }
    if (role === 'review_committee') {
      return [
        { label: 'My active reviews', value: String(myReviews.length), delta: overdueReviews ? `${overdueReviews} overdue` : 'All on time', icon: icon.clock, tone: 'amber' },
        { label: 'Completed', value: String(completedReviews.length), delta: 'Across all rounds', up: true, icon: icon.check, tone: 'teal' },
        { label: 'Unassigned', value: String(unassigned), delta: 'Need an owner', icon: icon.assign, tone: 'violet' },
        { label: 'Average score', value: completedReviews.length ? `${Math.round(completedReviews.reduce((sum, r) => sum + r.total, 0) / completedReviews.length)}` : '—', delta: 'Out of 100', icon: icon.shield, tone: 'blue' },
      ];
    }
    if (role === 'ict_publisher') {
      return [
        { label: 'Ready to publish', value: String(approved), delta: 'Gate checked', icon: icon.clock, tone: 'amber' },
        { label: 'Published', value: String(published), delta: 'Live on the showcase', up: published > 0, icon: icon.check, tone: 'teal' },
        { label: 'Blocked records', value: String(data.projects.filter((p) => p.status === 'approved' && !evaluateGate(p).ok).length), delta: 'See the gate', icon: icon.shield, tone: 'rose' },
        { label: 'Institutions', value: String(data.institutions.filter((i) => i.status === 'approved_for_submission').length), delta: 'Approved to submit', icon: icon.building, tone: 'green' },
      ];
    }
    if (role === 'ir_officer') {
      return [
        { label: 'Enquiries', value: String(enquiries.length), delta: `${awaitingRouting} to triage`, icon: icon.message, tone: 'rose' },
        { label: 'Routed', value: String(enquiries.filter((e) => e.status === 'routed').length), delta: 'Awaiting institution', icon: icon.clock, tone: 'amber' },
        { label: 'Responded', value: String(enquiries.filter((e) => e.status === 'responded').length), delta: 'Institution replied', up: true, icon: icon.check, tone: 'teal' },
        { label: 'Published projects', value: String(published), delta: 'Available to route', icon: icon.folder, tone: 'blue' },
      ];
    }
    return [
      { label: 'Institutions', value: String(data.institutions.length), delta: `${data.institutions.filter((i) => i.status === 'suspended').length} suspended`, icon: icon.building, tone: 'green' },
      { label: 'Projects', value: String(projects.length), delta: `${submitted} waiting`, icon: icon.folder, tone: 'blue' },
      { label: 'In review', value: String(inReview), delta: `${unassigned} unassigned`, icon: icon.clock, tone: 'amber' },
      { label: 'Published', value: String(published), delta: `${approved} approved`, up: published > 0, icon: icon.check, tone: 'teal' },
      { label: 'Enquiries', value: String(openEnquiries), delta: `${awaitingRouting} new`, icon: icon.message, tone: 'rose' },
      { label: 'Users', value: String(data.users.filter((u) => u.status === 'active').length), delta: 'Active accounts', icon: icon.users, tone: 'violet' },
    ];
  }, [isInstitution, role, projects.length, drafts, inReview, submitted, holds, published, approved, enquiries, openEnquiries, awaitingRouting, myReviews.length, overdueReviews, completedReviews, unassigned, data.institutions, data.users]);

  const actions = useMemo<Action[]>(() => {
    if (isInstitution) {
      return [
        { label: 'Submit a project', hint: 'Start the 39-question instrument', to: '/projects/submit', icon: icon.upload, tone: 'green' },
        { label: 'My projects', hint: 'Track clearance and holds', to: '/projects', icon: icon.folder, tone: 'blue' },
        { label: 'Enquiries routed to you', hint: 'Respond to industry partners', to: '/enquiries', icon: icon.message, tone: 'rose' },
      ];
    }
    if (role === 'review_committee') {
      return [
        { label: 'My review queue', hint: 'Assigned projects and due dates', to: '/reviews', icon: icon.shield, tone: 'amber' },
        { label: 'Browse projects', hint: 'Read any submission', to: '/projects', icon: icon.folder, tone: 'blue' },
      ];
    }
    if (role === 'ict_publisher') {
      return [
        { label: 'Publication queue', hint: 'Approved records and the gate', to: '/projects', icon: icon.clock, tone: 'amber' },
        { label: 'Public showcase', hint: 'See exactly what is live', to: '/publications', icon: icon.eye, tone: 'teal' },
      ];
    }
    if (role === 'ir_officer') {
      return [
        { label: 'Enquiry queue', hint: 'Triage, route and close', to: '/enquiries', icon: icon.message, tone: 'rose' },
        { label: 'Browse projects', hint: 'Check what may be routed', to: '/projects', icon: icon.folder, tone: 'blue' },
      ];
    }
    return [
      { label: 'Assignment queue', hint: `${unassigned} waiting for a reviewer`, to: '/assignments', icon: icon.assign, tone: 'amber' },
      { label: 'Institutions', hint: 'Registry and desk officers', to: '/institutions', icon: icon.building, tone: 'green' },
      { label: 'Projects', hint: 'The full national pipeline', to: '/projects', icon: icon.folder, tone: 'blue' },
      { label: 'Industry enquiries', hint: 'Route and track', to: '/enquiries', icon: icon.message, tone: 'rose' },
    ];
  }, [isInstitution, role, unassigned]);

  const recent = useMemo(
    () => [...projects].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5),
    [projects],
  );

  const activity = useMemo(() => data.activity.slice(0, 5), [data.activity]);

  /* ---- chart data (all live from the store) ---- */
  const trend = useTrendData(projects);
  const gateRows = useGateRows(projects);

  const pipelineSlices = useMemo(
    () =>
      ['published', 'approved', 'under_review', 'submitted', 'draft', 'hold', 'rejected', 'withdrawn']
        .map((s) => ({
          name: STATUS_LABELS[s],
          value: statusCount(projects, s),
          color: STATUS_COLORS[s],
        }))
        .filter((s) => s.value > 0),
    [projects],
  );

  const decisionData = useMemo(() => {
    const scope = isInstitution ? [] : data.reviews;
    return [
      { name: 'Approved', value: scope.filter((r) => r.decision === 'approved').length },
      { name: 'Hold', value: scope.filter((r) => r.decision === 'hold').length },
      { name: 'Rejected', value: scope.filter((r) => r.decision === 'reject').length },
    ];
  }, [data.reviews, isInstitution]);

  const enquiryFunnel = useMemo(
    () => [
      { name: 'New', value: enquiries.filter((e) => e.status === 'new').length },
      { name: 'Held', value: enquiries.filter((e) => e.status === 'held').length },
      { name: 'Routed', value: enquiries.filter((e) => e.status === 'routed').length },
      { name: 'Responded', value: enquiries.filter((e) => e.status === 'responded').length },
      { name: 'Closed', value: enquiries.filter((e) => e.status === 'closed').length },
    ],
    [enquiries],
  );

  const categoryData = useMemo(() => {
    const byCat = new Map<string, number>();
    projects
      .filter((p) => p.status === 'published')
      .forEach((p) => byCat.set(p.category, (byCat.get(p.category) ?? 0) + 1));
    if (!byCat.size) {
      projects.forEach((p) => byCat.set(p.category, (byCat.get(p.category) ?? 0) + 1));
    }
    return [...byCat.entries()].map(([name, value]) => ({ name, value }));
  }, [projects]);

  const today = new Date().toLocaleDateString('en-NG', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <div className="dashboard-page reveal-in">
      {/* ===== HERO ===== */}
      <section className="page-hero">
        <div className="page-hero__bg" aria-hidden="true" />
        <CrestWatermark className="page-hero__crest" />
        <div className="page-hero__content">
          <span className="page-hero__eyebrow">
            <span className="dash-hero__dot" /> {roleLabel} · {today}
          </span>
          <h2>{greeting()}, {firstName}</h2>
          <p>
            {isInstitution
              ? 'Prepare submissions, watch the clearance journey and answer industry enquiries from one workspace.'
              : role === 'review_committee'
                ? 'Your assigned projects, due dates and the ten-check review instrument.'
                : role === 'ict_publisher'
                  ? 'Only approved records that pass all six gate checks can reach the public showcase.'
                  : role === 'ir_officer'
                    ? 'Triage industry enquiries and route them only with consent and a published project.'
                    : 'Oversee institutions, assignments and publication readiness across the national TVET network.'}
          </p>
          <div className="page-hero__actions">
            <Link to="/" className="btn btn-ghost btn-lg">
              ← Back to homepage
            </Link>
            <NavLink to={actions[0]?.to ?? '/projects'} className="btn btn-primary btn-lg">
              {actions[0]?.label ?? 'Get started'}
            </NavLink>
          </div>
        </div>
      </section>

      {/* ===== KPI STRIP ===== */}
      <section className="section section--compact">
        <SectionHead label="Key metrics" title="Portfolio overview" badge="Live data" />
        <StatStrip stats={roleStats.slice(0, 4)} />
      </section>

      {/* ===== REAL CHARTS — piece by piece ===== */}
      <section className="section">
        <SectionHead label="Momentum" title="Submissions & publications" badge="Live data" />
        <div className="dash-charts dash-charts--hero reveal-stagger">
          <ChartCard
            title="Six-month trend"
            hint="Projects submitted vs published, per month"
            className="chart-card--wide reveal-in"
            action={
              <ul className="chart-key">
                <li><i style={{ background: CHART_COLORS.green }} /> Submitted</li>
                <li><i style={{ background: CHART_COLORS.blue }} /> Published</li>
              </ul>
            }
          >
            <TrendChart data={trend} />
          </ChartCard>
          <ChartCard title="Pipeline" hint="Where every record sits today" className="reveal-in">
            <StatusDonut data={pipelineSlices} totalLabel="projects" />
          </ChartCard>
        </div>
      </section>

      <section className="section">
        <SectionHead label="Decisions & demand" title="Reviews and enquiries" badge="Live data" />
        <div className="dash-charts dash-charts--three reveal-stagger">
          <ChartCard title="Review decisions" hint="Committee outcomes on record" className="reveal-in">
            <DecisionColumns data={decisionData} color={CHART_COLORS.green} />
          </ChartCard>
          <ChartCard title="Enquiry funnel" hint="Industry demand through the desk" className="reveal-in">
            <FunnelBars data={enquiryFunnel} />
          </ChartCard>
          <ChartCard title="Cleared by field" hint="Published records per category" className="reveal-in">
            <CategoryBars data={categoryData} />
          </ChartCard>
        </div>
      </section>

      <section className="section">
        <SectionHead label="Six-point publication gate" title="Gate readiness" badge="Live data" />
        <div className="dash-charts dash-charts--hero reveal-stagger">
          <ChartCard
            title="How approved records score"
            hint="Each of the six gate checks, across every approved or published project"
            className="chart-card--wide reveal-in"
          >
            <GateReadiness rows={gateRows} />
          </ChartCard>
          <ChartCard title="Where the work sits" hint="Quick counts for your scope" className="reveal-in">
            <ul className="mini-counts">
              <li><span>Submitted</span><b>{submitted}</b></li>
              <li><span>Under review</span><b>{inReview}</b></li>
              <li><span>On hold</span><b>{holds}</b></li>
              <li><span>Approved</span><b>{approved}</b></li>
              <li><span>Published</span><b>{published}</b></li>
            </ul>
          </ChartCard>
        </div>
      </section>

      {/* ===== WORK GRID ===== */}
      <div className="dash-grid">
        <Card className="dash-panel dash-area-recent reveal-in">
          <div className="card-header">
            <div>
              <h3>{isInstitution ? 'My recent projects' : 'Recent submissions'}</h3>
              <p className="dash-subtle">Latest activity in your scope</p>
            </div>
            <NavLink to="/projects" className="dash-link">View all →</NavLink>
          </div>
          {recent.length ? (
            <div className="table-wrap">
              <table className="data-table dash-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Institution</th>
                    <th>Status</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((project) => (
                    <tr key={project.id}>
                      <td>
                        <NavLink to={`/projects/${project.id}`} className="dash-table__title">{project.title}</NavLink>
                        <span className="dash-table__code">{project.project_ref || 'Draft'}</span>
                      </td>
                      <td className="dash-table__inst">{project.institution_name}</td>
                      <td><StatusBadge status={project.status} /></td>
                      <td className="dash-table__time">{relative(project.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <h3>No projects yet</h3>
              <p>{isInstitution ? 'Start a submission and it will appear here.' : 'No project has been recorded.'}</p>
            </div>
          )}
        </Card>

        <Card className="dash-panel dash-area-activity reveal-in">
          <div className="card-header">
            <div>
              <h3>Activity</h3>
              <p className="dash-subtle">Who did what, most recent first</p>
            </div>
          </div>
          <ol className="timeline reveal-stagger">
            {activity.map((item) => (
              <li className={`timeline__item timeline__item--${item.tone} reveal-in`} key={item.id}>
                <span className="timeline__dot" aria-hidden="true" />
                <div className="timeline__body">
                  <strong>{item.actor}</strong>
                  <span>{item.action}</span>
                </div>
                <span className="timeline__time">{relative(item.created_at)}</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="dash-panel dash-area-quick reveal-in">
          <div className="card-header">
            <div>
              <h3>Quick actions</h3>
              <p className="dash-subtle">Your shortest routes</p>
            </div>
          </div>
          <div className="action-list">
            {actions.map((action) => (
              <NavLink key={action.label} to={action.to} className="action-tile reveal-in">
                <span className={`action-tile__icon action-tile__icon--${action.tone}`}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={action.icon} />
                  </svg>
                </span>
                <span className="action-tile__text">
                  <strong>{action.label}</strong>
                  <small>{action.hint}</small>
                </span>
                <span className="action-tile__arrow" aria-hidden="true">→</span>
              </NavLink>
            ))}
          </div>
        </Card>

        <Card className="dash-panel dash-area-workflow reveal-in">
          <div className="card-header">
            <div>
              <h3>Publication workflow</h3>
              <p className="dash-subtle">Draft to public showcase, with NBTE clearance at every gate</p>
            </div>
            <Badge variant="primary">5 stages</Badge>
          </div>
          <div className="workflow-stage-bar">
            {WORKFLOW_STAGES.map((stage, index) => {
              const order = ['draft', 'submitted', 'under_review', 'approved', 'published'];
              const current = order.indexOf(projects[0]?.status ?? 'draft');
              const state = projects[0]?.status === 'hold' || projects[0]?.status === 'rejected' || projects[0]?.status === 'withdrawn'
                ? (index <= 2 ? 'done' : 'todo')
                : index < current ? 'done' : index === current ? 'current' : 'todo';
              return (
                <div key={stage.step} className={`workflow-stage__step is-${state}`}>
                  <div className="workflow-stage__num">{stage.step}</div>
                  <span className="workflow-stage__label">{stage.label}</span>
                </div>
              );
            })}
          </div>
          <p className="dash-note">
            <span className="dash-note__icon" aria-hidden="true">i</span>
            Only the institution name, project title, cleared summary and cleared photo with caption
            are ever published. Internal scores and reviewer notes stay confidential.
          </p>
        </Card>
      </div>

      <p className="dash-role">
        Signed in as <strong>{user?.full_name}</strong> · <span>{roleLabel}</span>
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const user = useAuthUser();
  if (user?.role === 'industry_partner') return <PartnerDashboard />;
  return <StaffDashboard />;
}
