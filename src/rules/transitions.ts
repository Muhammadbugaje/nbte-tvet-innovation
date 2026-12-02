// ============================================================================
// Business rule — allowed project status changes (specification D2)
// ============================================================================

import type { ProjectStatus } from '../types';

export type Role =
  | 'superadmin'
  | 'nbte_desk_officer'
  | 'ir_officer'
  | 'review_committee'
  | 'ict_publisher'
  | 'institution_desk_officer';

export interface TransitionContext {
  role: Role;
  institutionApproved?: boolean;
  gatePasses?: boolean;
  reasonGiven?: boolean;
  checksApprovable?: boolean;
}

export interface TransitionResult {
  allowed: boolean;
  message: string;
}

const ALLOWED: Record<ProjectStatus, ProjectStatus[]> = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['under_review', 'withdrawn'],
  under_review: ['approved', 'hold', 'rejected', 'withdrawn'],
  hold: ['under_review', 'withdrawn'],
  approved: ['published', 'submitted', 'withdrawn'],
  published: ['approved'],
  rejected: [],
  withdrawn: [],
};

export function canTransition(
  from: ProjectStatus,
  to: ProjectStatus,
  ctx: TransitionContext,
): TransitionResult {
  if (from === to) return { allowed: false, message: 'The project is already in that state.' };
  if (!ALLOWED[from]?.includes(to)) {
    return {
      allowed: false,
      message: `A project cannot move from “${from.replace(/_/g, ' ')}” to “${to.replace(/_/g, ' ')}”.`,
    };
  }

  if (to === 'submitted' && from === 'draft') {
    if (ctx.role !== 'institution_desk_officer' && ctx.role !== 'superadmin') {
      return { allowed: false, message: 'Only the institution can submit its own draft.' };
    }
    if (ctx.institutionApproved === false) {
      return { allowed: false, message: 'The institution is not approved for submission.' };
    }
  }

  if (to === 'under_review' && from === 'submitted') {
    if (!['nbte_desk_officer', 'superadmin'].includes(ctx.role)) {
      return { allowed: false, message: 'Only the NBTE desk can assign a reviewer.' };
    }
  }

  if (from === 'under_review') {
    if (!['review_committee', 'superadmin'].includes(ctx.role)) {
      return { allowed: false, message: 'Only the assigned reviewer can record a decision.' };
    }
    if (to === 'approved' && ctx.checksApprovable === false) {
      return {
        allowed: false,
        message: 'Checks 1–7 must not be “No” before a project can be approved.',
      };
    }
    if (['hold', 'rejected'].includes(to) && ctx.reasonGiven === false) {
      return { allowed: false, message: 'A note is required for a Hold or Reject decision.' };
    }
  }

  if (to === 'published') {
    if (!['ict_publisher', 'superadmin'].includes(ctx.role)) {
      return { allowed: false, message: 'Only the ICT publisher can publish.' };
    }
    if (ctx.gatePasses === false) {
      return { allowed: false, message: 'The six-point publication gate has not passed.' };
    }
  }

  if (to === 'approved' && from === 'published') {
    if (!['ict_publisher', 'superadmin'].includes(ctx.role)) {
      return { allowed: false, message: 'Only the ICT publisher can unpublish.' };
    }
    if (ctx.reasonGiven === false) {
      return { allowed: false, message: 'A reason is required to unpublish.' };
    }
  }

  if (to === 'withdrawn') {
    if (!['institution_desk_officer', 'superadmin'].includes(ctx.role)) {
      return { allowed: false, message: 'Only the institution can withdraw its project.' };
    }
  }

  return { allowed: true, message: 'Allowed.' };
}

export function nextStatusForDecision(decision: 'approved' | 'hold' | 'reject'): ProjectStatus {
  if (decision === 'approved') return 'approved';
  if (decision === 'hold') return 'hold';
  return 'rejected';
}

/** Statuses that may still be edited by the institution. */
export function isEditableByInstitution(status: ProjectStatus): boolean {
  return status === 'draft' || status === 'hold';
}

/** Published projects are locked; changes require unpublishing first. */
export function isLocked(status: ProjectStatus): boolean {
  return status === 'published';
}
