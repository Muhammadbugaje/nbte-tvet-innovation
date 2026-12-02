// ============================================================================
// NBTE TVET — Dashboard charts (real data charts, powered by Recharts)
// Every chart reads live portal data; palette works in light + dark themes.
// ============================================================================

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { evaluateGate } from '../../rules/publication';

/* ------------------------------------------------------------------ palette */

export const CHART_COLORS = {
  green: '#2ea462',
  greenDeep: '#1f6b3e',
  blue: '#4c8dff',
  amber: '#f5a623',
  violet: '#8b5cf6',
  rose: '#f4648a',
  teal: '#14b8a6',
  slate: '#94a3b8',
};

const AXIS_TICK = { fill: 'var(--text-subtle)', fontSize: 11 } as const;
const GRID_STROKE = 'rgba(128,128,128,0.16)';

/* --------------------------------------------------------------- primitives */

interface TipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TipEntry[];
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {label !== undefined && <strong className="chart-tip__label">{label}</strong>}
      {payload.map((entry, i) => (
        <span className="chart-tip__row" key={`${String(entry.dataKey ?? entry.name)}-${i}`}>
          <i style={{ background: entry.color }} aria-hidden="true" />
          {entry.name}
          <b>{entry.value}</b>
        </span>
      ))}
    </div>
  );
}

export function ChartCard({
  title,
  hint,
  action,
  className = '',
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article className={`chart-card reveal-in ${className}`}>
      <header className="chart-card__head">
        <div>
          <h4>{title}</h4>
          {hint && <p>{hint}</p>}
        </div>
        {action}
      </header>
      <div className="chart-card__body">{children}</div>
    </article>
  );
}

/* ------------------------------------------------------------ 1. trend ---- */

export interface TrendPoint {
  month: string;
  submitted: number;
  published: number;
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  return (
    <div className="chart-box chart-box--trend">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="trendSubmitted" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={0.35} />
              <stop offset="100%" stopColor={CHART_COLORS.green} stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="trendPublished" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_COLORS.blue} stopOpacity={0.3} />
              <stop offset="100%" stopColor={CHART_COLORS.blue} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: GRID_STROKE }} />
          <Area
            type="monotone"
            dataKey="submitted"
            name="Submitted"
            stroke={CHART_COLORS.green}
            strokeWidth={2.5}
            fill="url(#trendSubmitted)"
            animationDuration={900}
          />
          <Area
            type="monotone"
            dataKey="published"
            name="Published"
            stroke={CHART_COLORS.blue}
            strokeWidth={2.5}
            fill="url(#trendPublished)"
            animationDuration={900}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ----------------------------------------------------------- 2. donut ----- */

export interface SliceDatum {
  name: string;
  value: number;
  color: string;
}

export function StatusDonut({ data, totalLabel }: { data: SliceDatum[]; totalLabel: string }) {
  const total = useMemo(() => data.reduce((sum, d) => sum + d.value, 0), [data]);
  const visible = data.filter((d) => d.value > 0);

  return (
    <div className="donut-wrap">
      <div className="chart-box chart-box--donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={visible}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={3}
              stroke="none"
              animationDuration={900}
            >
              {visible.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center" aria-hidden="true">
          <strong>{total}</strong>
          <span>{totalLabel}</span>
        </div>
      </div>
      <ul className="chart-legend">
        {visible.map((entry) => (
          <li key={entry.name}>
            <i style={{ background: entry.color }} aria-hidden="true" />
            {entry.name}
            <b>{entry.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------- 3. columns ----- */

export interface ColumnDatum {
  name: string;
  value: number;
}

export function DecisionColumns({ data, color }: { data: ColumnDatum[]; color: string }) {
  return (
    <div className="chart-box chart-box--bars">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }} barCategoryGap="32%">
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(128,128,128,0.08)' }} />
          <Bar dataKey="value" name="Count" radius={[8, 8, 3, 3]} animationDuration={900}>
            {data.map((entry, i) => (
              <Cell
                key={entry.name}
                fill={[CHART_COLORS.green, CHART_COLORS.amber, CHART_COLORS.rose][i % 3] ?? color}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------------------------------------------- 4. funnel ----- */

export function FunnelBars({ data }: { data: ColumnDatum[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="funnel">
      {data.map((row, i) => (
        <li className="funnel__row" key={row.name}>
          <span className="funnel__label">{row.name}</span>
          <span className="funnel__track">
            <span
              className="funnel__fill"
              style={{
                width: `${Math.round((row.value / max) * 100)}%`,
                background: [CHART_COLORS.teal, CHART_COLORS.blue, CHART_COLORS.violet, CHART_COLORS.green, CHART_COLORS.slate][i % 5],
              }}
            />
          </span>
          <b className="funnel__value">{row.value}</b>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------ 5. gate readiness -- */

export interface GateRow {
  key: string;
  label: string;
  passed: number;
  total: number;
}

export function GateReadiness({ rows }: { rows: GateRow[] }) {
  if (!rows.length) {
    return <p className="chart-empty">No approved or published records yet.</p>;
  }
  return (
    <ul className="gate-bars">
      {rows.map((row) => {
        const pct = row.total > 0 ? Math.round((row.passed / row.total) * 100) : 0;
        const good = pct === 100;
        return (
          <li className="gate-bars__row" key={row.key}>
            <span className="gate-bars__label">{row.label}</span>
            <span className="gate-bars__track">
              <span
                className={`gate-bars__fill ${good ? 'is-perfect' : ''}`}
                style={{ width: `${pct}%` }}
              />
            </span>
            <b className="gate-bars__value">
              {row.passed}/{row.total}
            </b>
            <em className={`gate-bars__pct ${good ? 'is-perfect' : ''}`}>{pct}%</em>
          </li>
        );
      })}
    </ul>
  );
}

/** Aggregate the six-point gate across every approved/published record. */
export function useGateRows(projects: Array<Parameters<typeof evaluateGate>[0] & { id: string }>): GateRow[] {
  return useMemo(() => {
    const pool = projects.filter((p) => p.status === 'approved' || p.status === 'published');
    if (!pool.length) return [];
    const results = pool.map((p) => evaluateGate(p));
    return results[0].checks.map((check, i) => ({
      key: check.key,
      label: check.label,
      passed: results.filter((r) => r.checks[i]?.passed).length,
      total: pool.length,
    }));
  }, [projects]);
}

/* ------------------------------------------------------ 6. categories ----- */

export function CategoryBars({ data }: { data: ColumnDatum[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="cat-bars">
      {data.map((row, i) => (
        <li className="cat-bars__row" key={row.name}>
          <span className="cat-bars__label">{row.name}</span>
          <span className="cat-bars__track">
            <span
              className="cat-bars__fill"
              style={{
                width: `${Math.round((row.value / max) * 100)}%`,
                background: [CHART_COLORS.green, CHART_COLORS.violet, CHART_COLORS.teal, CHART_COLORS.amber, CHART_COLORS.blue][i % 5],
              }}
            />
          </span>
          <b className="cat-bars__value">{row.value}</b>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ 7. spark ----- */

/** Six-month buckets (oldest first) for the submission/published trend. */
export function useTrendData(
  projects: Array<{ created_at: string; published_at?: string }>,
): TrendPoint[] {
  return useMemo(() => {
    const now = new Date();
    const buckets: TrendPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        month: d.toLocaleDateString('en-NG', { month: 'short' }),
        submitted: 0,
        published: 0,
      });
    }
    const keyOf = (iso: string) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${d.getMonth()}`;
    };
    const index = new Map(buckets.map((b, i) => [keyOf(new Date(now.getFullYear(), now.getMonth() - (5 - i), 1).toISOString()), i]));
    projects.forEach((p) => {
      const si = index.get(keyOf(p.created_at));
      if (si !== undefined) buckets[si].submitted += 1;
      if (p.published_at) {
        const pi = index.get(keyOf(p.published_at));
        if (pi !== undefined) buckets[pi].published += 1;
      }
    });
    return buckets;
  }, [projects]);
}
