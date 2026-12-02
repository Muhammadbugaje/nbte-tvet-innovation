// ============================================================================
// Email preview — the real system's message, shown without sending anything.
// ============================================================================

import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export interface EmailPreview {
  to: string;
  subject: string;
  body: string;
  template: string;
}

export function EmailPreviewModal({
  open,
  email,
  onClose,
}: {
  open: boolean;
  email: EmailPreview | null;
  onClose: () => void;
}) {
  if (!email) return null;
  return (
    <Modal open={open} onClose={onClose} title="Email preview" size="md">
      <div className="email-preview">
        <div className="email-preview__banner">
          Simulated email · no message is actually sent from this prototype.
        </div>
        <dl className="email-preview__meta">
          <div><dt>Template</dt><dd>{email.template}</dd></div>
          <div><dt>To</dt><dd>{email.to}</dd></div>
          <div><dt>Subject</dt><dd>{email.subject}</dd></div>
        </dl>
        <pre className="email-preview__body">{email.body}</pre>
        <div className="email-preview__actions">
          <Button variant="ghost" onClick={() => navigator.clipboard?.writeText(`${email.subject}\n\n${email.body}`)}>
            Copy text
          </Button>
          <Button variant="primary" onClick={onClose}>Close preview</Button>
        </div>
      </div>
    </Modal>
  );
}
