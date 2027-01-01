// ============================================================================
// Add / edit a person — role-aware fields, generated temporary password with
// a strength meter, "must change at first sign-in" switch (API mode).
// ============================================================================

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Switch';
import { Icon } from '../../components/ui/icons';
import { PasswordStrength, generatePassword } from '../../components/security/PasswordStrength';
import { addUser, updateUser, usePortalData } from '../../store/portalStore';
import type { UserRecord } from '../../store/portalStore';
import { auth, ROLE_LABELS } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { API_ENABLED } from '../../data/config';
import type { UserRole } from '../../types';

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

interface Props { open: boolean; editing: UserRecord | null; onClose: () => void; onSaved?: (temp?: { email: string; password: string }) => void }

export function PersonFormModal({ open, editing, onClose, onSaved }: Props) {
  const data = usePortalData();
  const [form, setForm] = useState({ full_name: '', email: '', role: 'institution_desk_officer' as UserRole, institution_id: '', organisation: '', phone: '', active: true });
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [mustChange, setMustChange] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setShow(false);
    if (editing) {
      setForm({ full_name: editing.full_name, email: editing.email, role: editing.role, institution_id: editing.institution_id ?? '', organisation: editing.organisation ?? '', phone: editing.phone ?? '', active: editing.status === 'active' });
      setPassword('');
    } else {
      setForm({ full_name: '', email: '', role: 'institution_desk_officer', institution_id: '', organisation: '', phone: '', active: true });
      setPassword(generatePassword());
      setMustChange(true);
    }
  }, [open, editing]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const self = editing && auth.user?.id === editing.id;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = 'Name is required.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = 'Enter a valid email address.';
    if (form.role === 'institution_desk_officer' && !form.institution_id) e.institution_id = 'Choose the institution.';
    if (!editing && password.length < 8) e.password = 'At least 8 characters.';
    if (editing && password && password.length < 8) e.password = 'At least 8 characters.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const payload = {
      full_name: form.full_name.trim(), email: form.email.trim().toLowerCase(), role: form.role,
      institution_id: form.role === 'institution_desk_officer' ? form.institution_id : undefined,
      status: (form.active ? 'active' : 'inactive') as 'active' | 'inactive',
      organisation: form.organisation.trim() || undefined, phone: form.phone.trim() || undefined,
      ...(password ? { password } : {}),
      ...(API_ENABLED && !editing ? { must_change_password: mustChange } : {}),
    };
    try {
      if (editing) {
        updateUser(editing.id, payload);
        auth.refresh();
        toast.success('Saved', `${payload.full_name}'s account was updated.`);
        onSaved?.();
      } else {
        addUser(payload);
        toast.success('Person added', `${payload.full_name} can now sign in.`);
        onSaved?.({ email: payload.email, password });
      }
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      tone="brand"
      icon={<Icon name={editing ? 'edit' : 'plus'} size={20} />}
      title={editing ? `Edit ${editing.full_name}` : 'Add a person'}
      description={editing ? 'Change their details, role or access.' : 'Create a portal account and choose what they can do.'}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="person-form" isBusy={busy}>{editing ? 'Save changes' : 'Add person'}</Button>
        </>
      }
    >
      <form id="person-form" className="form-grid" onSubmit={save} noValidate>
        <AnimatePresence>
          {errors.form && (
            <motion.div className="alert alert-danger field--full" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>{errors.form}</motion.div>
          )}
        </AnimatePresence>
        <label className="field">
          <span className="field-label">Full name<span className="field-required">*</span></span>
          <input className={`input ${errors.full_name ? 'is-invalid' : ''}`} value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="e.g. Dr. Amina Bello" />
          {errors.full_name && <span className="field-error">{errors.full_name}</span>}
        </label>
        <label className="field">
          <span className="field-label">Email address<span className="field-required">*</span></span>
          <input className={`input ${errors.email ? 'is-invalid' : ''}`} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@nbte.gov.ng" autoComplete="off" />
          {errors.email && <span className="field-error">{errors.email}</span>}
        </label>
        <label className="field">
          <span className="field-label">Role</span>
          <select className="input" value={form.role} onChange={(e) => set('role', e.target.value as UserRole)} disabled={!!self}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
          {self && <span className="field-hint">You cannot change your own role.</span>}
        </label>
        <div className="field">
          <span className="field-label">Access</span>
          <span className="switch-row">
            <Switch checked={form.active} onChange={(v) => set('active', v)} disabled={!!self} label="Account active" />
            <span>{form.active ? 'Active — can sign in' : 'Inactive — sign-in blocked'}</span>
          </span>
        </div>
        <AnimatePresence initial={false}>
          {form.role === 'institution_desk_officer' && (
            <motion.label key="inst" className="field field--full" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <span className="field-label">Institution<span className="field-required">*</span></span>
              <select className={`input ${errors.institution_id ? 'is-invalid' : ''}`} value={form.institution_id} onChange={(e) => set('institution_id', e.target.value)}>
                <option value="">Select institution…</option>
                {data.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              {errors.institution_id && <span className="field-error">{errors.institution_id}</span>}
            </motion.label>
          )}
          {form.role === 'industry_partner' && (
            <motion.label key="org" className="field" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <span className="field-label">Organisation</span>
              <input className="input" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} placeholder="Company or trading name" />
            </motion.label>
          )}
        </AnimatePresence>
        <label className="field">
          <span className="field-label">Phone</span>
          <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+234…" />
        </label>

        <div className="field field--full">
          <span className="field-label">{editing ? 'New password (optional)' : 'Temporary password'}</span>
          <div className="inline-input">
            <input className={`input ${errors.password ? 'is-invalid' : ''}`} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={editing ? 'Leave blank to keep the current password' : ''} autoComplete="new-password" spellCheck={false} />
            <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'lock' : 'eye'} /></button>
            <Button type="button" variant="ghost" onClick={() => { setPassword(generatePassword()); setShow(true); }}><Icon name="wand" /> Generate</Button>
          </div>
          <PasswordStrength value={password} />
          {errors.password && <span className="field-error">{errors.password}</span>}
          {!editing && API_ENABLED && (
            <span className="switch-row" style={{ marginTop: 10 }}>
              <Switch checked={mustChange} onChange={setMustChange} size="sm" label="Ask for a new password at first sign-in" />
              <span>Ask them to choose their own password at first sign-in</span>
            </span>
          )}
          {!API_ENABLED && <span className="field-hint">Demo environment — passwords are stored locally in your browser.</span>}
        </div>
      </form>
    </Modal>
  );
}
