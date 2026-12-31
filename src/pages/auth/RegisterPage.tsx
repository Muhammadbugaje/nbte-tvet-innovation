// ============================================================================
// NBTE TVET Innovation — Industry registration
// One account per industry (MVP rule). On success the partner is logged in
// straight away and lands on their own dashboard.
// ============================================================================

import React, { useState } from 'react';
import { API_ENABLED } from '../../data/config';
import { Link, useNavigate } from 'react-router-dom';
import { auth } from '../../store/authStore';
import { registerIndustryPartner } from '../../store/portalStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

type AccountType = 'organisation' | 'personal';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [accountType, setAccountType] = useState<AccountType>('organisation');
  const [organisation, setOrganisation] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!organisation.trim()) {
      setError(accountType === 'organisation' ? 'Organisation name is required.' : 'Trading name is required.');
      return;
    }
    if (!fullName.trim()) {
      setError('Your name is required.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < (API_ENABLED ? 8 : 6)) {
      setError(`Password must be at least ${API_ENABLED ? 8 : 6} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      if (API_ENABLED) {
        // The server enforces one account per industry and signs the partner in.
        await auth.register({ accountType, organisation: organisation.trim(), fullName: fullName.trim(),
          email: email.trim(), phone: phone.trim(), password });
        navigate('/dashboard');
        return;
      }
      // One account per industry is enforced inside the store action.
      registerIndustryPartner({
        accountType,
        organisation: organisation.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
      });
      // Auto sign-in — the new partner gets their own session immediately.
      await auth.login(email.trim(), password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-art">
        <div className="auth-art__content">
          <img src="/img/brand/nbte-logo-dark.svg" alt="NBTE" className="auth-art__logo" />
          <h1>Join the showcase</h1>
          <p>Create an industry account to enquire about innovations and track every response from NBTE.</p>
          <div className="auth-art__features">
            <div className="feature">• Auto-filled enquiries with your details</div>
            <div className="feature">• Reference code for every enquiry</div>
            <div className="feature">• Track progress and read responses</div>
            <div className="feature">• One account per industry</div>
          </div>
        </div>
      </div>

      <div className="auth-form">
        <Card className="auth-card">
          <div className="auth-card__header">
            <h2>Create your account</h2>
            <p>Industry &amp; company registration</p>
          </div>

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Account type selector */}
            <fieldset className="reg-types">
              <legend className="field-label">
                Account type<span className="field-required" aria-hidden="true">*</span>
              </legend>
              <div className="reg-types__row">
                <label className={`reg-type ${accountType === 'organisation' ? 'reg-type--active' : ''}`}>
                  <input
                    type="radio"
                    name="accountType"
                    value="organisation"
                    checked={accountType === 'organisation'}
                    onChange={() => setAccountType('organisation')}
                  />
                  <span className="reg-type__title">Industry organisation</span>
                  <span className="reg-type__hint">A registered company, agency or institution</span>
                </label>
                <label className={`reg-type ${accountType === 'personal' ? 'reg-type--active' : ''}`}>
                  <input
                    type="radio"
                    name="accountType"
                    value="personal"
                    checked={accountType === 'personal'}
                    onChange={() => setAccountType('personal')}
                  />
                  <span className="reg-type__title">Personal company</span>
                  <span className="reg-type__hint">Sole trader or individual business</span>
                </label>
              </div>
            </fieldset>

            <Input
              label={accountType === 'organisation' ? 'Organisation name' : 'Trading name'}
              id="reg-org"
              name="organisation"
              value={organisation}
              onChange={(e) => setOrganisation(e.target.value)}
              placeholder={accountType === 'organisation' ? 'e.g. PowerGrid Solutions' : 'e.g. Adeyemi Consults'}
              required
            />
            <Input
              label="Contact person"
              id="reg-name"
              name="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              required
            />
            <Input
              label="Email Address"
              id="reg-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />
            <Input
              label="Phone"
              id="reg-phone"
              name="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0800 000 0000"
              hint="Optional — used for enquiry follow-up"
            />
            <Input
              label="Password"
              id="reg-password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
            <Input
              label="Confirm password"
              id="reg-confirm"
              name="confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat your password"
              required
            />

            <Button type="submit" variant="primary" size="lg" isBusy={isBusy} block>
              Create account &amp; sign in
            </Button>
          </form>

          <div className="auth-card__footer reg-footer">
            <p>
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
            <p className="reg-note">NBTE allows one account per industry for now.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
