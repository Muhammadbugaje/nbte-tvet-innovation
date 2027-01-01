// ============================================================================
// Act-as dialog (API mode, superadmin) — NBTE ICT "view as" design.
// 1. Pick a person (segments: NBTE staff · Institutions · Industry, search).
// 2. Say why, choose how long and whether changes are allowed, re-enter your
//    password. Read-only by default; owner-only actions are always blocked.
// Open from anywhere with openActAs(userId?) or the 'nbte:act-as' event.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../data/apiClient';
import { auth, ROLE_LABELS } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { spring, thumbPop } from '../ui/motion';
import type { UserRole } from '../../types';

interface Person { id: string; full_name: string; email: string; role: UserRole; organisation: string; last_login: string | null }

const SEGMENTS: Array<{ key: string; label: string; roles: UserRole[] }> = [
  { key: 'staff', label: 'NBTE staff', roles: ['nbte_desk_officer', 'ir_officer', 'review_committee', 'ict_publisher'] as UserRole[] },
  { key: 'inst', label: 'Institutions', roles: ['institution_desk_officer'] as UserRole[] },
  { key: 'industry', label: 'Industry', roles: ['industry_partner'] as UserRole[] },
];
const REASONS = ['Support call', 'Reproducing a reported problem', 'Checking a fix', 'Training walkthrough'];
const DURATIONS = [10, 15, 30];

export function openActAs(userId?: string, reason?: string) {
  window.dispatchEvent(new CustomEvent('nbte:act-as', { detail: { userId, reason } }));
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export function ActAsDialog() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [segment, setSegment] = useState('staff');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Person | null>(null);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(15);
  const [mode, setMode] = useState<'read' | 'write'>('read');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const pendingId = useRef<string | undefined>();

  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ userId?: string; reason?: string }>).detail || {};
      pendingId.current = d.userId;
      setPicked(null); setReason(d.reason ?? ''); setPassword(''); setError(''); setMode('read'); setMinutes(15); setQ('');
      setOpen(true);
    };
    window.addEventListener('nbte:act-as', onOpen);
    return () => window.removeEventListener('nbte:act-as', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    let live = true;
    api.get<Person[]>('/api/v1/impersonate/people/').then((rows) => {
      if (!live) return;
      setPeople(rows);
      const pre = pendingId.current && rows.find((r) => r.id === pendingId.current);
      if (pre) {
        setPicked(pre);
        setSegment(SEGMENTS.find((s) => s.roles.includes(pre.role))?.key ?? 'staff');
      }
    }).catch((err) => { if (live) { setPeople([]); setError(err instanceof ApiError ? err.message : 'Could not load people.'); } });
    return () => { live = false; };
  }, [open]);

  const counts = useMemo(() => Object.fromEntries(SEGMENTS.map((s) => [s.key, (people ?? []).filter((p) => s.roles.includes(p.role)).length])), [people]);
  const list = useMemo(() => {
    const seg = SEGMENTS.find((s) => s.key === segment)!;
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (people ?? []).filter((p) => seg.roles.includes(p.role))
      .filter((p) => terms.every((t) => `${p.full_name} ${p.email} ${p.organisation}`.toLowerCase().includes(t)));
  }, [people, segment, q]);

  const canStart = !!picked && reason.trim().length >= 5 && password.length > 0 && !busy;

  const startActAs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked || !canStart) return;
    setBusy(true);
    setError('');
    try {
      await auth.impersonate(picked.id, { reason: reason.trim(), password, minutes, mode });
      setOpen(false);
      toast.info(`Acting as ${picked.full_name}`, mode === 'read'
        ? 'Read-only. Every page you open is recorded under your name.'
        : 'Changes allowed. Everything is recorded under both names.');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start act-as.');
      if (err instanceof ApiError && err.code === 'reauth_failed') { setPassword(''); setShake((n) => n + 1); }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && setOpen(false)}
      dismissible={!busy}
      size="lg"
      tone="warning"
      className="actas"
      icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m17 11 2 2 4-4" /></svg>}
      title={picked ? `Act as ${picked.full_name}` : 'Act as someone'}
      description={picked ? 'See the portal exactly as they do. Read-only unless you allow changes.' : 'Choose whose portal you need to see.'}
      footer={picked ? (
        <>
          {!pendingId.current && <Button variant="ghost" type="button" onClick={() => setPicked(null)} disabled={busy}>Back</Button>}
          <span className="actas__spacer" />
          <Button variant="ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="actas-form" disabled={!canStart} isBusy={busy}>
            {mode === 'read' ? 'Open read-only' : 'Start act-as'}
          </Button>
        </>
      ) : undefined}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!picked ? (
          <motion.div key="pick" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0, transition: spring.layer }} exit={{ opacity: 0, x: -16, transition: spring.exit }}>
            <div className="segmented" role="tablist" aria-label="Group">
              {SEGMENTS.map((s) => (
                <button key={s.key} type="button" role="tab" aria-selected={segment === s.key} className={`segmented__item ${segment === s.key ? 'is-active' : ''}`} onClick={() => setSegment(s.key)}>
                  {segment === s.key && <motion.span className="segmented__thumb" {...thumbPop} />}
                  <span className="segmented__label">{s.label}</span>
                  <span className="segmented__count">{counts[s.key] ?? 0}</span>
                </button>
              ))}
            </div>
            <label className="search-field actas__search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input className="search-field__input" placeholder="Search name, email or organisation…" value={q} onChange={(e) => setQ(e.target.value)} data-autofocus />
            </label>
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            <ul className="actas__list" role="listbox" aria-label="People">
              {people === null && Array.from({ length: 5 }).map((_, i) => <li key={i} className="actas__row is-skeleton"><span className="skeleton skeleton--avatar" /><span className="skeleton skeleton--line" /></li>)}
              {people && list.map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { ...spring.snappy, delay: Math.min(i, 10) * 0.02 } }}>
                  <button type="button" role="option" aria-selected={false} className="actas__row" onClick={() => setPicked(p)}>
                    <span className="avatar-chip" aria-hidden="true">{initials(p.full_name)}</span>
                    <span className="actas__who">
                      <strong>{p.full_name}</strong>
                      <small>{p.email}{p.organisation ? ` · ${p.organisation}` : ''}</small>
                    </span>
                    <span className="chip">{ROLE_LABELS[p.role]}</span>
                    <svg className="actas__chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
                  </button>
                </motion.li>
              ))}
              {people && list.length === 0 && <li className="actas__empty">{q ? 'No one matches your search.' : 'No active accounts in this group.'}</li>}
            </ul>
          </motion.div>
        ) : (
          <motion.form key="confirm" id="actas-form" onSubmit={startActAs} className="actas__form"
            initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0, transition: spring.layer }} exit={{ opacity: 0, x: 16, transition: spring.exit }}>
            <div className="actas__target">
              <span className="avatar-chip avatar-chip--lg" aria-hidden="true">{initials(picked.full_name)}</span>
              <div>
                <strong>{picked.full_name}</strong>
                <small>{picked.email} · {ROLE_LABELS[picked.role]}{picked.organisation ? ` · ${picked.organisation}` : ''}</small>
              </div>
            </div>

            <ul className="actas__safeguards" aria-label="Safeguards">
              <li><b>{mode === 'read' ? 'Read-only' : 'Changes allowed'}</b><span>{mode === 'read' ? 'Nothing can be saved, submitted or deleted.' : 'Edits are saved under both your names.'}</span></li>
              <li><b>Time-boxed</b><span>Ends on its own after {minutes} minutes.</span></li>
              <li><b>Audited</b><span>Every page and action is recorded.</span></li>
              <li><b>Owner-only</b><span>Passwords, devices, exports and admin stay locked.</span></li>
            </ul>

            <label className="field">
              <span className="field-label">Why do you need to act as them?<span className="field-required">*</span></span>
              <textarea className="input" rows={2} value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. the complaint, ticket or phone call" data-autofocus />
              <span className="quick-chips">
                {REASONS.map((r) => <button key={r} type="button" className={`quick-chip ${reason === r ? 'is-on' : ''}`} onClick={() => setReason(r)}>{r}</button>)}
              </span>
            </label>

            <div className="actas__grid">
              <div className="field">
                <span className="field-label">Session length</span>
                <div className="segmented segmented--sm" role="radiogroup" aria-label="Session length">
                  {DURATIONS.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={minutes === m} className={`segmented__item ${minutes === m ? 'is-active' : ''}`} onClick={() => setMinutes(m)}>
                      {minutes === m && <motion.span className="segmented__thumb" {...thumbPop} />}
                      <span className="segmented__label">{m} min</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="field-label">Mode</span>
                <div className="segmented segmented--sm" role="radiogroup" aria-label="Mode">
                  {(['read', 'write'] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={mode === m} className={`segmented__item ${mode === m ? 'is-active' : ''} ${m === 'write' ? 'is-warn' : ''}`} onClick={() => setMode(m)}>
                      {mode === m && <motion.span className="segmented__thumb" {...thumbPop} />}
                      <span className="segmented__label">{m === 'read' ? 'Read-only' : 'Can make changes'}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <motion.label className="field" key={shake} animate={shake ? { x: [0, -8, 8, -6, 6, -3, 0] } : undefined} transition={{ duration: 0.42 }}>
              <span className="field-label">Your password<span className="field-required">*</span></span>
              <input className={`input ${error && !password ? 'is-invalid' : ''}`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <span className="field-hint">Confirms it is really you before opening someone else's portal.</span>
            </motion.label>

            <AnimatePresence>
              {error && (
                <motion.div className="alert alert-danger" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  {error}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.form>
        )}
      </AnimatePresence>
    </Modal>
  );
}
