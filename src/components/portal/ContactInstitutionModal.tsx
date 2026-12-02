// NBTE TVET Innovation - Contact Institution Modal
import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuthUser } from '../../store/authStore';
import { usePortalData, addEnquiry } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { ENQUIRY_REASONS, DEFAULT_ENQUIRY_REASON } from '../../rules/enquiry';
import type { ProjectRecord } from '../../store/portalStore';

interface Props { open: boolean; onClose: () => void; project: ProjectRecord; }

export function ContactInstitutionModal({ open, onClose, project }: Props) {
  const user = useAuthUser();
  const [form, setForm] = useState({ partner_name: user?.full_name ?? '', organisation: user?.organisation ?? '', email: user?.email ?? '', phone: user?.phone ?? '', reason: DEFAULT_ENQUIRY_REASON, message: '', consent: false });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) => setForm((p) => ({ ...p, [k]: v }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.partner_name.trim() || !form.organisation.trim() || !form.email.trim() || !form.message.trim()) { setError('Name, organisation, email and message are required.'); return; }
    if (!form.consent) { setError('Consent is required.'); return; }
    try {
      addEnquiry({ project_id: project.id, partner_name: form.partner_name.trim(), organisation: form.organisation.trim(), email: form.email.trim(), phone: form.phone.trim(), reason: form.reason, message: form.message.trim(), consent: form.consent, priority: 'normal' });
      toast.success('Request sent', 'NBTE will review and connect you.');
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed.'); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Contact ${project.institution_name}`} size="md"
      footer={[] as never}
    >
      {(!user || user.role !== 'industry_partner') && (
        <div style={{ padding: 'var(--space-5)' }}>
          <h3>Sign in as industry partner</h3>
          <p>NBTE reviews every request before a connection is made.</p>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
            <Button variant="primary" size="sm" onClick={onClose}>Sign in</Button>
            <Button variant="ghost" size="sm" onClick={onClose}>Register</Button>
          </div>
        </div>
      )}
      {(user && user.role === 'industry_partner') && (
        <form id="contact-form" onSubmit={submit} noValidate style={{ padding: 'var(--space-5)' }}>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <Input label="Your name" id="c-name" value={form.partner_name} onChange={(e) => set('partner_name', e.target.value)} required />
          <Input label="Organisation" id="c-org" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} required />
          <Input label="Email" id="c-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required />
          <Input label="Phone (optional)" id="c-phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
          <div className="field field--full">
            <label className="field-label" htmlFor="c-reason">Reason for enquiry</label>
            <select id="c-reason" className="input" value={form.reason} onChange={(e) => set('reason', e.target.value)}>
              {ENQUIRY_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="field field--full"><label className="field-label" htmlFor="c-msg">Message to NBTE</label><textarea id="c-msg" className="input" rows={4} value={form.message} onChange={(e) => set('message', e.target.value)} required /></div>
          <div className="field field--full"><label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}><input type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} /> I consent to NBTE sharing my details with this institution.</label></div>
          <div style={{ marginTop: 'var(--space-4)', display: 'flex', gap: 'var(--space-2)' }}>
            <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit">Send to NBTE</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
