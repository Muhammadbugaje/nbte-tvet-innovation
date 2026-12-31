// ============================================================================
// Forgot / reset password (API mode). The server never says whether an email
// exists, and the reset link expires.
// ============================================================================

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { auth } from '../../store/authStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="auth-page auth-page--single">
      <motion.div className="auth-form" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 26 }}>
        <Card className="auth-card">
          <div className="auth-card__header">
            <img src="/img/brand/nbte-icon-512.png" alt="" width={48} height={48} className="auth-card__crest" />
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          {children}
          <div className="auth-card__footer"><p><Link to="/login">Back to sign in</Link></p></div>
        </Card>
      </motion.div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <Shell title="Reset your password" subtitle="We will email you a link to choose a new one.">
      {sent ? (
        <div className="alert alert-success" role="status">
          If an account exists for <strong>{email}</strong>, a reset link is on its way. It expires in a few hours.
        </div>
      ) : (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setBusy(true);
            try {
              await auth.requestPasswordReset(email.trim());
              setSent(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Try again shortly.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <Input label="Email address" id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" variant="primary" size="lg" block isBusy={busy} disabled={!email.trim()}>Send reset link</Button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uid = params.get('uid') ?? '';
  const token = params.get('token') ?? '';

  return (
    <Shell title="Choose a new password" subtitle="At least 8 characters. Avoid common passwords.">
      {!uid || !token ? (
        <div className="alert alert-danger">This reset link is incomplete. Request a new one.</div>
      ) : (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            if (password.length < 8) return setError('Password must be at least 8 characters.');
            if (password !== confirm) return setError('Passwords do not match.');
            setBusy(true);
            try {
              await auth.confirmPasswordReset(uid, token, password);
              navigate('/login?reset=1');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'The link may have expired.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <Input label="New password" id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Input label="Confirm password" id="confirm-password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <Button type="submit" variant="primary" size="lg" block isBusy={busy}>Save new password</Button>
        </form>
      )}
    </Shell>
  );
}
