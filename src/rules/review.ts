// ============================================================================
// Business rule — review checks, scoring and decisions (specification D6)
// ============================================================================

import { REVIEW_CHECKS, REVIEW_CRITERIA, REVIEW_REASON_CODES } from '../domain/instrument';

export type CheckAnswer = 'yes' | 'no' | 'na';
export type Decision = 'approved' | 'hold' | 'reject';
export type Grade = 'A' | 'B' | 'C' | 'D';

export interface ReviewCheckState {
  answer: CheckAnswer;
  reason?: string;
}

export interface ReviewDraft {
  checks: Record<string, ReviewCheckState>;
  scores: Record<string, number | ''>;
  decision: Decision | '';
  reason_codes: string[];
  note: string;
  action_owner?: string;
  due_at?: string;
  conflict: boolean;
}

export interface ReviewValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  approvable: boolean;
}

export function calculateScore(scores: Record<string, number | ''>): number {
  return REVIEW_CRITERIA.reduce((total, _criterion, index) => {
    const raw = scores[`s${index + 1}`];
    const value = typeof raw === 'number' ? raw : Number(raw || 0);
    if (!Number.isFinite(value)) return total;
    return total + Math.min(10, Math.max(0, Math.round(value)));
  }, 0);
}

export function gradeForTotal(total: number): Grade {
  if (total >= 80) return 'A';
  if (total >= 60) return 'B';
  if (total >= 40) return 'C';
  return 'D';
}

export function gradeMeaning(grade: Grade): string {
  if (grade === 'A') return 'High priority';
  if (grade === 'B') return 'Priority for development or showcasing';
  if (grade === 'C') return 'Further development needed';
  return 'Insufficient merit';
}

export function answeredCount(checks: Record<string, ReviewCheckState>): number {
  return REVIEW_CHECKS.reduce(
    (count, _check, index) => (checks[`c${index + 1}`]?.answer ? count + 1 : count),
    0,
  );
}

export function scoringComplete(scores: Record<string, number | ''>): boolean {
  return REVIEW_CRITERIA.every((_criterion, index) => {
    const value = scores[`s${index + 1}`];
    return value !== '' && value !== undefined && Number.isFinite(Number(value));
  });
}

/** Checks 1–7 must not be “No”. Checks 8–10 may be “No” only with a matching code. */
export function canApproveReview(
  checks: Record<string, ReviewCheckState>,
  reasonCodes: string[] = [],
): boolean {
  for (let index = 1; index <= 7; index += 1) {
    if (checks[`c${index}`]?.answer === 'no') return false;
  }
  const clearanceNo = checks.c8?.answer === 'no';
  const contentNo = checks.c9?.answer === 'no' || checks.c10?.answer === 'no';
  if (clearanceNo && !reasonCodes.includes('Clearance pending')) return false;
  if (contentNo && !reasonCodes.includes('Restricted content')) return false;
  return true;
}

export function validateReview(draft: ReviewDraft): ReviewValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  REVIEW_CHECKS.forEach((_label, index) => {
    const check = draft.checks[`c${index + 1}`];
    if (!check?.answer) {
      errors.push(`Check ${index + 1} must be answered Yes, No or Not applicable.`);
    } else if (check.answer === 'na' && !check.reason?.trim()) {
      errors.push(`Check ${index + 1} is “Not applicable” and needs a reason.`);
    }
  });

  if (!draft.decision) errors.push('Choose a decision: Approved, Hold or Reject.');
  if (!draft.reason_codes.length) errors.push('Select at least one reason code.');
  draft.reason_codes.forEach((code) => {
    if (!REVIEW_REASON_CODES.includes(code)) errors.push(`Unknown reason code: ${code}.`);
  });

  if ((draft.decision === 'hold' || draft.decision === 'reject') && !draft.note.trim()) {
    errors.push('A note is required for a Hold or Reject decision.');
  }
  if (draft.decision === 'hold' && !draft.action_owner?.trim()) {
    errors.push('A Hold needs an action owner.');
  }
  if (draft.decision === 'hold' && !draft.due_at) {
    errors.push('A Hold needs a due date.');
  }
  if (!draft.conflict) {
    errors.push('Confirm that you have no conflict of interest.');
  }

  const approvable = canApproveReview(draft.checks, draft.reason_codes);
  if (draft.decision === 'approved' && !approvable) {
    errors.push('Approved is blocked: a check from 1–7 is “No”, or checks 8–10 need a matching reason code.');
  }

  if (scoringComplete(draft.scores) && Object.keys(draft.scores).length) {
    warnings.push('Optional scoring is complete; the grade has been calculated.');
  }

  return { ok: errors.length === 0, errors, warnings, approvable };
}
