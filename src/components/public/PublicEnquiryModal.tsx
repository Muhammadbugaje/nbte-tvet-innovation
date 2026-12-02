// ============================================================================
// Public enquiry form
// Consent is mandatory, a hidden honeypot catches bots, and nothing is shared
// with an institution until NBTE routes the enquiry. Signed-in industry
// partners are prefilled with their own profile details.
// ============================================================================

import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { addEnquiry } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';
import { validateEnquiry } from '../../rules/validation';
import { ENQUIRY_REASONS } from '../../rules/enquiry';
import type { PublicProject } from '../../rules/publication';

interface Props {
  open: boolean;
  project: PublicProject | null;
  onClose: () => void;
}

const EMPTY = {
  partnerName: '',
  organisation: '',
  email: '',
  phone: '',
  reason: '',
  reasonOther: '',
  message: '',
  consent: false,
  honeypot: '',
};

export function PublicEnquiryModal({ open, project, onClose }: Props) {
  const user = useAuthUser();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [reference, setReference] = useState('');

  const set = <K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Signed-in partners carry their profile into every enquiry automatically.
  // Seeded partners hold their company name in full_name; registered partners
  // have an explicit organisation field (checked first).
  useEffect(() => {
    if (!open) return;
    setForm((prev) =>
      user
        ? {
            ...prev,
            partnerName: prev.partnerName || user.full_name,
            organisation:
              prev.organisation || user.organisation || (user.role === 'industry_partner' ? user.full_name : ''),
            email: prev.email || user.email,
            phone: prev.phone || user.phone || '',
          }
        : prev,
    );
  }, [open, user]);

  const reset = () => {
    setForm(EMPTY);
    setErrors([]);
    setReference('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateEnquiry(form);
    if (found.length) {
      setErrors(found);
      return;
    }
    try {
      // A linked project is required for routing, so use the published title.
      const enquiry = addEnquiry({
        project_id: project?.id,
        partner_name: form.partnerName,
        organisation: form.organisation,
        email: form.email,
        phone: form.phone,
        reason: form.reason,
        reason_other: form.reason === 'Other' ? form.reasonOther : undefined,
        message: form.message,
        consent: form.consent,
      });
      setReference(enquiry.reference);
      toastSaved();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'The enquiry could not be sent.']);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={reference ? 'Enquiry received' : 'Enquire about this innovation'}
      description={
        reference
          ? 'NBTE will review the enquiry and route it to the institution when consent and publication rules are met.'
          : project
            ? `${project.title} · ${project.institution}`
            : 'Tell NBTE what you would like to discuss.'
      }
      size="lg"
    >
      {reference ? (
        <div className="enquiry-success">
          <div className="enquiry-success__icon" aria-hidden="true">✓</div>
          <h3>Thank you</h3>
          <p>
            Your enquiry reference is <strong className="mono-code">{reference}</strong>. Keep it for
            any follow-up. Your details will only be shared with the institution if you gave consent.
          </p>
          <p className="enquiry-success__hint">
            Sign in with your industry account any time to track this enquiry and read the response.
          </p>
          <Button variant="primary" onClick={close}>Close</Button>
        </div>
      ) : (
        <form className="form-grid" onSubmit={submit} noValidate>
          {errors.length > 0 && (
            <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>
              <ul className="blocker-list">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </div>
          )}
          <div className="field">
            <label className="field-label" htmlFor="pub-name">Your name <span className="required-dot">*</span></label>
            <input id="pub-name" className="input" value={form.partnerName} onChange={(e) => set('partnerName', e.target.value)} autoComplete="name" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pub-org">Organisation <span className="required-dot">*</span></label>
            <input id="pub-org" className="input" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} autoComplete="organization" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pub-email">Email <span className="required-dot">*</span></label>
            <input id="pub-email" className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pub-phone">Telephone</label>
            <input id="pub-phone" className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" />
          </div>

          {/* Reason category — required before the message */}
          <div className="field field--full">
            <label className="field-label" htmlFor="pub-reason">Reason for enquiry <span className="required-dot">*</span></label>
            <select
              id="pub-reason"
              className="input"
              value={form.reason}
              onChange={(e) => set('reason', e.target.value)}
            >
              <option value="">Select a reason…</option>
              {ENQUIRY_REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          {form.reason === 'Other' && (
            <div className="field field--full">
              <label className="field-label" htmlFor="pub-reason-other">State your reason <span className="required-dot">*</span></label>
              <input
                id="pub-reason-other"
                className="input"
                value={form.reasonOther}
                onChange={(e) => set('reasonOther', e.target.value)}
                placeholder="In a few words — what is this about?"
              />
            </div>
          )}

          <div className="field field--full">
            <label className="field-label" htmlFor="pub-message">Message <span className="required-dot">*</span></label>
            <textarea
              id="pub-message"
              className="input"
              rows={5}
              value={form.message}
              onChange={(e) => set('message', e.target.value)}
              placeholder="What would you like to discuss with the institution?"
            />
            <span className="field-hint">{form.message.trim().length}/1500 characters · minimum 20</span>
          </div>
          <div className="honeypot" aria-hidden="true">
            <label htmlFor="pub-company-url">Company website</label>
            <input id="pub-company-url" tabIndex={-1} autoComplete="off" value={form.honeypot} onChange={(e) => set('honeypot', e.target.value)} />
          </div>
          <label className="declaration field--full">
            <input type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
            <span>
              I consent to my name and contact details being shared with NBTE and, if the enquiry is
              routed, with the relevant institution. <span className="required-dot">*</span>
            </span>
          </label>
          <div className="modal-actions field--full">
            <Button variant="ghost" type="button" onClick={close}>Cancel</Button>
            <Button variant="primary" type="submit">Send enquiry</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function toastSaved() {
  // Imported lazily to keep this component free of store side effects on load.
  import('../../store/toastStore').then(({ toast }) => {
    toast.success('Enquiry sent', 'NBTE has received your enquiry and will review it.');
  });
}
