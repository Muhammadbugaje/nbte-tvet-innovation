// ============================================================================
// Official documents for a project (API mode): dossier, publication
// certificate, referral letters. Every PDF carries the NBTE crest, a
// PROVISIONAL / DRAFT stamp until approval, and a QR + short code that anyone
// can check at /verify.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { api, ApiError, downloadFile } from '../../data/apiClient';
import { toast } from '../../store/toastStore';

interface IssuedDoc {
  id: number;
  kind: string;
  kind_label: string;
  title: string;
  reference: string;
  short_code: string;
  status: 'valid' | 'superseded' | 'revoked';
  watermark: string;
  issued_at: string;
  verify_count: number;
}

const STATUS_VARIANT = { valid: 'success', superseded: 'neutral', revoked: 'danger' } as const;

export function DocumentsPanel({ subjectId, canIssueDossier }: { subjectId: string; canIssueDossier: boolean }) {
  const [docs, setDocs] = useState<IssuedDoc[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get<IssuedDoc[]>(`/api/v1/documents/?subject=${encodeURIComponent(subjectId)}`)
      .then(setDocs)
      .catch(() => setDocs([]));
  }, [subjectId]);

  useEffect(load, [load]);

  const issueDossier = async () => {
    setBusy(true);
    try {
      const doc = await api.post<IssuedDoc>('/api/v1/documents/issue/', { kind: 'project_dossier', subject_id: subjectId });
      toast.success('Dossier generated', `${doc.short_code}${doc.watermark ? ` · stamped “${doc.watermark}”` : ''}`);
      load();
      await downloadFile(`/api/v1/documents/${doc.id}/download/`, 'dossier.pdf');
    } catch (err) {
      toast.error('Could not generate the dossier', err instanceof ApiError ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="card-header">
        <h3>Official documents</h3>
        {canIssueDossier && (
          <Button variant="ghost" size="sm" isBusy={busy} onClick={issueDossier}>
            Generate dossier PDF
          </Button>
        )}
      </div>
      {docs === null ? (
        <div className="skeleton-stack" aria-hidden="true">
          <span className="skeleton-line" />
          <span className="skeleton-line skeleton-line--short" />
        </div>
      ) : docs.length === 0 ? (
        <p className="muted">No documents yet. A publication certificate is issued automatically when the project goes live.</p>
      ) : (
        <ul className="issued-docs">
          <AnimatePresence initial={false}>
            {docs.map((d, i) => (
              <motion.li
                key={d.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
                exit={{ opacity: 0 }}
                className={`issued-docs__item is-${d.status}`}
              >
                <div className="issued-docs__main">
                  <strong>{d.kind_label}</strong>
                  <small>
                    <code>{d.short_code}</code> · {new Date(d.issued_at).toLocaleDateString()} · checked {d.verify_count}×
                  </small>
                </div>
                <Badge variant={STATUS_VARIANT[d.status]}>{d.watermark ? 'Provisional' : d.status}</Badge>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() =>
                    downloadFile(`/api/v1/documents/${d.id}/download/`, `${d.kind}.pdf`).catch((e) =>
                      toast.error('Download failed', e instanceof Error ? e.message : ''),
                    )
                  }
                >
                  PDF
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <p className="dash-subtle">Anyone can confirm a document is genuine at <a href="/verify">/verify</a> with its code or QR.</p>
    </Card>
  );
}
