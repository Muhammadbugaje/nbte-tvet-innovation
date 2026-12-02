// ============================================================================
// Shared workflow badges
// ============================================================================

import { Badge } from '../ui/Badge';
import type { ProjectStatus } from '../../types';
import type { PhotoClearance, SummaryClearance } from '../../rules/publication';
import type { Grade } from '../../rules/review';
import { STATUS_LABELS } from '../../domain/instrument';

const STATUS_VARIANT: Record<ProjectStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'> = {
  draft: 'neutral',
  submitted: 'info',
  under_review: 'warning',
  hold: 'danger',
  approved: 'success',
  published: 'primary',
  rejected: 'danger',
  withdrawn: 'neutral',
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function ClearanceBadge({ value, kind }: { value: SummaryClearance | PhotoClearance; kind: 'summary' | 'photo' }) {
  const label =
    value === 'yes' ? 'Cleared' : value === 'no' ? 'Not cleared' : value === 'no_photo' ? 'No photo' : 'Pending';
  const variant = value === 'yes' || value === 'no_photo' ? 'success' : value === 'no' ? 'danger' : 'warning';
  return <Badge variant={variant}>{kind === 'photo' && value === 'no_photo' ? 'No photo' : label}</Badge>;
}

export function GradeBadge({ grade }: { grade: Grade | null | undefined }) {
  if (!grade) return <Badge variant="neutral">Not graded</Badge>;
  const variant = grade === 'A' ? 'success' : grade === 'B' ? 'info' : grade === 'C' ? 'warning' : 'danger';
  return <Badge variant={variant}>Grade {grade}</Badge>;
}
