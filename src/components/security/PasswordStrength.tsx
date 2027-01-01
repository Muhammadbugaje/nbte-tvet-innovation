// ============================================================================
// Password strength meter — five pills that fill and colour as the password
// grows stronger, with a plain-words verdict. Advisory only: the server's
// validators decide.
// ============================================================================

import { motion } from 'framer-motion';

export function scorePassword(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (/^(.)\1+$/.test(pw) || /^(password|12345678|qwerty)/i.test(pw)) s = 1;
  return Math.min(5, s);
}

const WORDS = ['Too short', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'];
const TONES = ['', 'is-weak', 'is-weak', 'is-fair', 'is-good', 'is-great'];

export function PasswordStrength({ value }: { value: string }) {
  const score = scorePassword(value);
  if (!value) return null;
  return (
    <div className={`pw-meter ${TONES[score]}`} aria-live="polite">
      <div className="pw-meter__bars" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <motion.span key={i} className="pw-meter__bar" initial={false} animate={{ scaleX: i < score ? 1 : 0.0001 }} transition={{ type: 'spring', stiffness: 420, damping: 30, delay: i * 0.03 }} />
        ))}
      </div>
      <span className="pw-meter__label">{WORDS[score]}</span>
    </div>
  );
}

/** XXXX-XXXX-XXXX from an alphabet without look-alikes, using crypto randomness. */
export function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8).join('')}`;
}
