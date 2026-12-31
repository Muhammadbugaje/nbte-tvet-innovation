// ============================================================================
// Public document verification — scan the QR on an NBTE PDF or type its code.
// Shows only public facts: type, title, reference, institution, status.
// ============================================================================

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { request } from '../../data/apiClient';
import { API_ENABLED } from '../../data/config';

interface VerifyResult {
  status: 'valid' | 'revoked' | 'superseded' | 'not_found' | 'rate_limited';
  kind_label?: string;
  title?: string;
  reference?: string;
  institution?: string;
  short_code?: string;
  issued_at?: string;
  revoked_reason?: string;
  error?: string;
}

const COPY: Record<VerifyResult['status'], { title: string; tone: string; body: string }> = {
  valid: { title: 'Genuine NBTE document', tone: 'success', body: 'This document was issued by the NBTE Innovation Portal and is current.' },
  superseded: { title: 'Replaced by a newer copy', tone: 'warning', body: 'This document was genuine but a newer version has since been issued. Ask the holder for the current copy.' },
  revoked: { title: 'Revoked', tone: 'danger', body: 'NBTE has withdrawn this document. It must not be relied on.' },
  not_found: { title: 'Not recognised', tone: 'danger', body: 'No NBTE Innovation Portal document has this code. Check the code and try again.' },
  rate_limited: { title: 'Too many checks', tone: 'warning', body: 'Please wait a little and try again.' },
};

function Icon({ tone }: { tone: string }) {
  const path =
    tone === 'success' ? 'M20 6 9 17l-5-5' : tone === 'warning' ? 'M12 9v4 M12 17h.01' : 'M18 6 6 18 M6 6l12 12';
  return (
    <svg
      className="draw-in"
      width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    >
      <path d={path} pathLength={1} />
    </svg>
  );
}

export default function VerifyPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(routeCode ?? '');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async (value: string) => {
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    try {
      setResult(await request<VerifyResult>(`/api/v1/verify/${encodeURIComponent(v)}/`, { auth: false }));
    } catch (err) {
      const status = (err as { status?: number }).status;
      setResult({ status: status === 429 ? 'rate_limited' : 'not_found' });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (routeCode) void check(routeCode);
  }, [routeCode]);

  const copy = result ? COPY[result.status] : null;

  return (
    <div className="verify-page">
      <motion.div className="verify-card" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
        <Link to="/" className="verify-card__brand">
          <img src="/img/brand/nbte-icon-512.png" alt="" width={44} height={44} />
          <span>NBTE · Innovation Portal</span>
        </Link>
        <h1>Verify a document</h1>
        <p className="muted">Scan the QR code on an NBTE certificate, dossier or referral letter, or type the code printed beside it.</p>

        {!API_ENABLED && (
          <div className="alert alert-warning">Verification needs the live NBTE server (VITE_DATA_BACKEND=api).</div>
        )}

        <form
          className="verify-form"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(`/verify/${encodeURIComponent(code.trim())}`, { replace: true });
            void check(code);
          }}
        >
          <input
            className="input verify-form__input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="NBTE-XXXX-XXXX"
            aria-label="Verification code"
            autoComplete="off"
            spellCheck={false}
          />
          <button className={`btn btn-primary ${busy ? 'is-busy' : ''}`} type="submit" disabled={!code.trim()}>
            Check
          </button>
        </form>

        <AnimatePresence mode="wait">
          {result && copy && (
            <motion.div
              key={result.status + (result.short_code ?? '')}
              className={`verify-result is-${copy.tone}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              role="status"
            >
              <div className="verify-result__icon"><Icon tone={copy.tone} /></div>
              <div>
                <h2>{copy.title}</h2>
                <p>{copy.body}</p>
                {result.title && (
                  <dl className="verify-result__facts">
                    <dt>Document</dt><dd>{result.kind_label}</dd>
                    <dt>Subject</dt><dd>{result.title}</dd>
                    {result.reference && (<><dt>Reference</dt><dd>{result.reference}</dd></>)}
                    {result.institution && (<><dt>Institution</dt><dd>{result.institution}</dd></>)}
                    <dt>Code</dt><dd><code>{result.short_code}</code></dd>
                    {result.issued_at && (<><dt>Issued</dt><dd>{new Date(result.issued_at).toLocaleDateString(undefined, { dateStyle: 'long' })}</dd></>)}
                    {result.revoked_reason && (<><dt>Reason</dt><dd>{result.revoked_reason}</dd></>)}
                  </dl>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
