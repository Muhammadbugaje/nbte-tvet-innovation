// ============================================================================
// Business rule — the six-point publication gate (specification D7/D8)
// Returns every failed check, never only the first.
// ============================================================================

import type { ProjectStatus } from '../types';

export type SummaryClearance = 'yes' | 'no' | 'pending';
export type PhotoClearance = 'yes' | 'no' | 'pending' | 'no_photo';

export interface VersionSnapshot {
  summary_version: number;
  photo_version: number;
  caption_version: number;
  restrictions_version: number;
  photo_present: boolean;
}

export interface GateProject {
  status: ProjectStatus;
  summary_clearance: SummaryClearance;
  photo_clearance: PhotoClearance;
  has_photo?: boolean;
  photo_url?: string;
  photo_caption?: string;
  summary?: string;
  restrictions?: string;
  declarations?: boolean[] | { accurate?: boolean; clearance?: boolean; permission?: boolean };
  summary_version: number;
  photo_version: number;
  caption_version: number;
  restrictions_version: number;
  approved_snapshot?: VersionSnapshot | null;
}

export type CheckState = 'pass' | 'fail' | 'warn';

export interface GateCheck {
  key: string;
  label: string;
  detail: string;
  state: CheckState;
  passed: boolean;
}

export interface GateResult {
  ok: boolean;
  reasons: string[];
  checks: GateCheck[];
}

function declarationsComplete(project: GateProject): boolean {
  const value = project.declarations;
  if (!value) return false;
  if (Array.isArray(value)) return value.length >= 3 && value.slice(0, 3).every(Boolean);
  return Boolean(value.accurate && value.clearance && value.permission);
}

export function approvedVersionCurrent(project: GateProject): boolean {
  const snapshot = project.approved_snapshot;
  if (!snapshot) return false;
  const photoPresent = Boolean(project.has_photo);
  return (
    snapshot.summary_version === project.summary_version &&
    snapshot.photo_version === project.photo_version &&
    snapshot.caption_version === project.caption_version &&
    snapshot.restrictions_version === project.restrictions_version &&
    snapshot.photo_present === photoPresent
  );
}

export function evaluateGate(project: GateProject): GateResult {
  const checks: GateCheck[] = [];
  const reasons: string[] = [];

  const statusOk = project.status === 'approved' || project.status === 'published';
  checks.push({
    key: 'status',
    label: 'Project status is Approved',
    detail: statusOk
      ? project.status === 'published'
        ? 'Approved and currently published.'
        : 'Approved by the committee.'
      : `Status is currently “${project.status.replace(/_/g, ' ')}”.`,
    state: statusOk ? 'pass' : 'fail',
    passed: statusOk,
  });
  if (!statusOk) reasons.push('Status must be Approved before publication.');

  const summaryOk = project.summary_clearance === 'yes';
  checks.push({
    key: 'summary',
    label: 'Summary clearance is Yes',
    detail: summaryOk
      ? 'The institution cleared the exact public summary.'
      : `Summary clearance is “${project.summary_clearance}”.`,
    state: summaryOk ? 'pass' : 'fail',
    passed: summaryOk,
  });
  if (!summaryOk) reasons.push('Summary clearance must be Yes.');

  const hasPhoto = Boolean(project.has_photo);
  let photoOk = false;
  let photoDetail = '';
  if (hasPhoto) {
    photoOk = project.photo_clearance === 'yes';
    photoDetail = photoOk
      ? 'The uploaded photograph is cleared.'
      : `Photograph is uploaded but clearance is “${project.photo_clearance}”.`;
  } else {
    photoOk = project.photo_clearance === 'no_photo';
    photoDetail = photoOk
      ? 'No photograph is attached, and clearance is “No photo”.'
      : `No photograph exists, but clearance says “${project.photo_clearance}”.`;
  }
  checks.push({
    key: 'photo',
    label: 'Photograph clearance matches the upload',
    detail: photoDetail,
    state: photoOk ? 'pass' : 'fail',
    passed: photoOk,
  });
  if (!photoOk) {
    reasons.push(
      hasPhoto
        ? 'Photo clearance must be Yes when a photo is uploaded.'
        : 'Clearance must be “No photo” when no photo exists.',
    );
  }

  const restrictionsOk = Boolean(project.restrictions && project.restrictions.trim());
  checks.push({
    key: 'restrictions',
    label: 'Restrictions box is filled in',
    detail: restrictionsOk
      ? 'Restrictions have been stated (or “None” recorded).'
      : 'The restrictions box is empty.',
    state: restrictionsOk ? 'pass' : 'fail',
    passed: restrictionsOk,
  });
  if (!restrictionsOk) reasons.push('Restrictions must be filled in — write “None” if there are none.');

  const declarationsOk = declarationsComplete(project);
  checks.push({
    key: 'declarations',
    label: 'All 3 declarations ticked',
    detail: declarationsOk ? 'All three declarations are recorded.' : 'One or more declarations are missing.',
    state: declarationsOk ? 'pass' : 'fail',
    passed: declarationsOk,
  });
  if (!declarationsOk) reasons.push('All three declarations are required.');

  const versionOk = approvedVersionCurrent(project);
  checks.push({
    key: 'version',
    label: 'Approved version is still current',
    detail: versionOk
      ? 'The summary, photo, caption and restrictions are unchanged since review.'
      : 'Public content changed after the review, or no approved version is recorded.',
    state: versionOk ? 'pass' : 'fail',
    passed: versionOk,
  });
  if (!versionOk) reasons.push('The approved version is no longer current — re-review is required.');

  return { ok: reasons.length === 0, reasons, checks };
}

export function canPublish(project: GateProject): boolean {
  return evaluateGate(project).ok;
}

export function getPublicationBlockers(project: GateProject): string[] {
  return evaluateGate(project).reasons;
}

// ---------------------------------------------------------------------------
// Public projection — exactly four items, nothing else, ever.
// ---------------------------------------------------------------------------

export interface PublicProject {
  /** Internal link only — never displayed. */
  id: string;
  institution: string;
  title: string;
  summary: string;
  photo: { url: string; caption: string } | null;
  /** Random public link slug; never the internal reference number. */
  slug?: string;
  /** Project category, e.g. 'Research product' or 'Innovation or prototype'. */
  category: string;
}

export function getPublicProject(
  project: GateProject & {
    id: string;
    institution_name: string;
    title: string;
    public_slug?: string;
    category: string;
  },
): PublicProject | null {
  if (project.status !== 'published') return null;
  if (!project.summary || !project.summary.trim()) return null;
  if (project.summary_clearance !== 'yes') return null;
  const hasPhoto = Boolean(project.has_photo);
  if (hasPhoto && project.photo_clearance !== 'yes') return null;
  if (!hasPhoto && project.photo_clearance !== 'no_photo') return null;
  return {
    id: project.id,
    institution: project.institution_name,
    title: project.title,
    summary: project.summary,
    photo:
      hasPhoto && project.photo_url
        ? { url: project.photo_url, caption: project.photo_caption ?? '' }
        : null,
    slug: project.public_slug,
    category: project.category,
  };
}

// ---------------------------------------------------------------------------
// Content change detection (specification D8)
// ---------------------------------------------------------------------------

export interface ContentSnapshot {
  summary: string;
  photo_url: string;
  photo_caption: string;
  restrictions: string;
  has_photo: boolean;
}

export function publicContentChanged(
  before: GateProject & ContentSnapshot,
  after: ContentSnapshot,
): boolean {
  return (
    before.summary !== after.summary ||
    Boolean(before.has_photo) !== after.has_photo ||
    (before.has_photo && before.photo_url !== after.photo_url) ||
    before.photo_caption !== after.photo_caption ||
    before.restrictions !== after.restrictions
  );
}
