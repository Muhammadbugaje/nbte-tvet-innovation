// ============================================================================
// NBTE TVET Innovation — Login Page (Auth logic inlined to avoid import issues)
// ============================================================================

import React, { useState } from 'react';
import { API_ENABLED } from '../../data/config';
import { Link, useNavigate } from 'react-router-dom';
import { auth } from '../../store/authStore';
import { landingPath, syncPreferences } from '../../store/preferencesStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const navigate = useNavigate();
  const resetDone = new URLSearchParams(window.location.search).get('reset') === '1';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsBusy(true);
    try {
      const signedIn = await auth.login(email, password);
      const prefs = await syncPreferences();
      navigate(landingPath(signedIn.role, prefs));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-art">
        <div className="auth-art__content">
          <img src="/img/brand/nbte-logo-dark.svg" alt="NBTE" className="auth-art__logo" />
          <h1>NBTE TVET Innovation</h1>
          <p>Research & Innovation Management Portal for TVET Institutions in Nigeria</p>
          <div className="auth-art__features">
            <div className="feature">• 39-Question Project Submission</div>
            <div className="feature">• Review & Clearance Workflow</div>
            <div className="feature">• Publication Gate</div>
            <div className="feature">• Industry Enquiry Routing</div>
          </div>
        </div>
      </div>

      <div className="auth-form">
        <Card className="auth-card">
          <div className="auth-card__header">
            <h2>Sign In</h2>
            <p>Access the NBTE TVET Innovation Portal</p>
          </div>

          {resetDone && !error && (
            <div className="alert alert-success" role="status">Password changed. Sign in with your new password.</div>
          )}
          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <Input
              label="Email Address"
              id="login-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@nbte.gov.ng"
              required
              error={error && !password ? 'Enter your email' : undefined}
            />
            <Input
              label="Password"
              id="login-password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />

            <Button type="submit" variant="primary" size="lg" isBusy={isBusy} block>
              Sign In
            </Button>
          </form>

          <div className="auth-card__footer">
            <p className="login-signup">
              New here? <Link to="/register">Create an industry account</Link>
            </p>
            {API_ENABLED && (
              <p className="login-signup">
                <Link to="/forgot-password">Forgot your password?</Link>
              </p>
            )}
            {(!API_ENABLED || import.meta.env.DEV) && (<>
            <p>Demo credentials:</p>
            <ul className="demo-creds">
              <li><strong>Superadmin:</strong> admin@nbte.gov.ng / admin123</li>
              <li><strong>Desk Officer:</strong> desk@nbte.gov.ng / desk123</li>
              <li><strong>IR Officer:</strong> ir@nbte.gov.ng / ir123</li>
              <li><strong>Reviewer:</strong> review@nbte.gov.ng / review123</li>
              <li><strong>ICT Publisher:</strong> ict@nbte.gov.ng / ict123</li>
              <li><strong>Institution:</strong> inst@nbte.gov.ng / inst123</li>
            </ul>
            </>)}
          </div>
        </Card>
      </div>
    </div>
  );
}
