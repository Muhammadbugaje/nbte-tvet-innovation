// ============================================================================
// Business rule — validation with plain-English messages (specification D4)
// ============================================================================

import { PROJECT_QUESTIONS, questionByKey } from '../domain/instrument';
import type { QuestionDef } from '../domain/instrument';

export interface ValidationIssue {
  key: string;
  order: number;
  message: string;
}

export function answerList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function noneExclusiveError(values: string[], noneLabel: string): string | null {
  const hasNone = values.includes(noneLabel);
  if (hasNone && values.length > 1) {
    return `“${noneLabel}” cannot be combined with any other choice.`;
  }
  return null;
}

export function isQuestionVisible(
  question: QuestionDef,
  answers: Record<string, unknown>,
): boolean {
  const rule = question.visibleWhen;
  if (!rule) return true;
  const value = String(answers[rule.key] ?? '');
  if (rule.equals !== undefined) return value === rule.equals;
  if (rule.notEquals !== undefined) return value !== rule.notEquals;
  return true;
}

export function validateAnswers(
  answers: Record<string, unknown>,
  declarations: boolean[] = [],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  PROJECT_QUESTIONS.forEach((question) => {
    if (question.type === 'auto' || question.type === 'declaration') return;
    if (!isQuestionVisible(question, answers)) return;

    const raw = answers[question.key];
    const text = Array.isArray(raw) ? raw.join(', ') : String(raw ?? '').trim();

    const photoUploaded = Boolean(String(answers.q29 ?? '').trim());

    const required =
      question.key === 'q30'
        ? photoUploaded
        : question.required;

    if (required && !text) {
      issues.push({
        key: question.key,
        order: question.order,
        message: `Q${question.order} — ${question.label} is required.`,
      });
      return;
    }

    if (question.maxLength && text.length > question.maxLength) {
      issues.push({
        key: question.key,
        order: question.order,
        message: `Q${question.order} must be ${question.maxLength} characters or fewer (currently ${text.length}).`,
      });
    }

    if (question.type === 'multiselect') {
      const values = answerList(raw);
      const noneLabel =
        question.key === 'q16' ? 'None yet' : question.key === 'q21' ? 'None identified' : question.key === 'q26' ? 'None currently' : '';
      if (noneLabel) {
        const error = noneExclusiveError(values, noneLabel);
        if (error) {
          issues.push({ key: question.key, order: question.order, message: `Q${question.order} — ${error}` });
        }
      }
    }
  });

  // Photo clearance must match whether a photo exists.
  const photoUploaded = Boolean(String(answers.q29 ?? '').trim());
  const photoClearance = String(answers.q33 ?? '');
  if (!photoUploaded && photoClearance && photoClearance !== 'No photo') {
    issues.push({
      key: 'q33',
      order: 33,
      message: 'Q33 — With no photograph attached, photo clearance must be “No photo”.',
    });
  }
  if (photoUploaded && photoClearance === 'No photo') {
    issues.push({
      key: 'q33',
      order: 33,
      message: 'Q33 — A photograph is attached, so clearance cannot be “No photo”.',
    });
  }

  if (declarations.length < 3 || declarations.slice(0, 3).some((value) => !value)) {
    issues.push({
      key: 'q38',
      order: 38,
      message: 'Q38 — All three submission declarations must be ticked.',
    });
  }

  const leadContact = String(answers.q12 ?? '').trim();
  if (leadContact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(leadContact) && leadContact.replace(/\D/g, '').length < 7) {
    issues.push({
      key: 'q12',
      order: 12,
      message: 'Q12 — Enter a valid email address or telephone number.',
    });
  }

  return issues.sort((a, b) => a.order - b.order);
}

export interface EnquiryForm {
  partnerName: string;
  organisation: string;
  email: string;
  phone?: string;
  /** Reason category the enquirer selects (partnership, funding, …). */
  reason: string;
  /** Free-text details when reason === 'Other'. */
  reasonOther?: string;
  message: string;
  consent: boolean;
  honeypot?: string;
}

export function validateEnquiry(form: EnquiryForm): string[] {
  const errors: string[] = [];
  if (!form.partnerName.trim()) errors.push('Your name is required.');
  if (!form.organisation.trim()) errors.push('Organisation is required.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
    errors.push('Enter a valid email address.');
  }
  if (!form.reason.trim()) errors.push('Choose a reason for the enquiry.');
  if (form.reason.trim() === 'Other' && (form.reasonOther ?? '').trim().length < 5) {
    errors.push('State your reason in a few words (at least 5 characters).');
  }
  const message = form.message.trim();
  if (message.length < 20) errors.push('Message must be at least 20 characters.');
  if (message.length > 1500) errors.push('Message must be 1,500 characters or fewer.');
  if (!form.consent) errors.push('Consent is required before the enquiry can be sent.');
  if (form.honeypot) errors.push('The enquiry could not be sent.');
  return errors;
}

export function isValidEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());
}

export function questionIssues(issues: ValidationIssue[]) {
  const map = new Map<string, string[]>();
  issues.forEach((issue) => {
    const current = map.get(issue.key) ?? [];
    current.push(issue.message);
    map.set(issue.key, current);
  });
  return map;
}

export { questionByKey };
