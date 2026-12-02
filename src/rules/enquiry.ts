// ============================================================================
// Business rule — enquiry routing (specification D10 / F13)
// ============================================================================

// ----------------------------------------------------------------------------
// Enquiry reason categories — shared by every enquiry form in the portal
// ----------------------------------------------------------------------------

export interface EnquiryReason {
  value: string;
  label: string;
}

/** The reason an enquirer picks before writing their message. */
export const ENQUIRY_REASONS: EnquiryReason[] = [
  { value: 'Partnership', label: 'Partnership' },
  { value: 'Improvement', label: 'Product improvement' },
  { value: 'Funding', label: 'Funding or investment' },
  { value: 'Buying', label: 'Buying / procurement' },
  { value: 'Research', label: 'Research' },
  { value: 'Collaboration', label: 'Collaboration' },
  { value: 'Other', label: 'Other (state below)' },
];

/** Value used when an internal form does not ask the user to choose. */
export const DEFAULT_ENQUIRY_REASON = 'Partnership';

export interface RouteableEnquiry {
  consent: boolean;
  status: string;
  routed_at?: string;
}

export interface RouteableProject {
  status: string;
}

export interface RouteResult {
  allowed: boolean;
  message: string;
}

export function canRouteEnquiry(
  enquiry: RouteableEnquiry,
  project: RouteableProject | null | undefined,
): RouteResult {
  if (!project) return { allowed: false, message: 'The linked project could not be found.' };
  if (project.status !== 'published') {
    return { allowed: false, message: 'The project is not currently published.' };
  }
  if (!enquiry.consent) {
    return { allowed: false, message: 'The partner did not consent to their details being shared.' };
  }
  if (enquiry.status === 'routed' || enquiry.status === 'responded' || enquiry.routed_at) {
    return { allowed: false, message: 'This enquiry has already been routed.' };
  }
  if (enquiry.status === 'closed') {
    return { allowed: false, message: 'A closed enquiry cannot be routed.' };
  }
  return { allowed: true, message: 'Ready to route.' };
}

export function dueDateInDays(days: number, from = new Date()): string {
  return new Date(from.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(isoDate: string, from = new Date()): number {
  const then = new Date(isoDate).getTime();
  if (!Number.isFinite(then)) return 0;
  return Math.floor((from.getTime() - then) / 86_400_000);
}

export function daysOverdue(isoDate: string, from = new Date()): number {
  const due = new Date(isoDate).getTime();
  if (!Number.isFinite(due)) return 0;
  return Math.max(0, Math.floor((from.getTime() - due) / 86_400_000));
}

/** Enquiries need a follow-up when routed and unanswered for three days. */
export function needsFollowUp(
  enquiry: { status: string; routed_at?: string },
  from = new Date(),
): boolean {
  if (enquiry.status !== 'routed' || !enquiry.routed_at) return false;
  return daysBetween(enquiry.routed_at, from) >= 3;
}
