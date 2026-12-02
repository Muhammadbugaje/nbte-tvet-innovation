// ============================================================================
// NBTE TVET Innovation — Utility Functions
// ============================================================================

// --- Project Reference Generator ---
// Format: NBTE/{CODE}/{YYYY}/{NNNN}

export function makeProjectRef(
  institutionCode: string,
  year: number,
  sequence: number
): string {
  const paddedSeq = sequence.toString().padStart(4, '0');
  return `NBTE/${institutionCode}/${year}/${paddedSeq}`;
}

export function parseProjectRef(
  ref: string
): { institutionCode: string; year: number; sequence: number } | null {
  const match = ref.match(/^NBTE\/([A-Z0-9]+)\/(\d{4})\/(\d{4})$/);
  if (!match) return null;
  return {
    institutionCode: match[1],
    year: parseInt(match[2], 10),
    sequence: parseInt(match[3], 10),
  };
}

// --- Publication Gate ---
export type ProjectClearance = 'pending' | 'cleared' | 'returned';

export interface ProjectForPublish {
  status: string;
  summary_clearance: ProjectClearance;
  photo_clearance: ProjectClearance;
}

export function canPublish(project: ProjectForPublish): boolean {
  return (
    project.status === 'submitted' &&
    project.summary_clearance === 'cleared' &&
    project.photo_clearance === 'cleared'
  );
}

export function getPublicationBlockers(project: ProjectForPublish): string[] {
  const blockers: string[] = [];
  if (project.status !== 'submitted') {
    blockers.push(
      `Project must be submitted (currently: ${project.status})`
    );
  }
  if (project.summary_clearance !== 'cleared') {
    blockers.push('Summary clearance not yet cleared');
  }
  if (project.photo_clearance !== 'cleared') {
    blockers.push('Photo clearance not yet cleared');
  }
  return blockers;
}

// --- Date Formatting ---
export function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(dateString: string): string {
  return new Date(dateString).toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// --- Currency Formatting (NGN) ---
export function formatNGN(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
  }).format(amount);
}

// --- Status Label Formatting ---
export function formatStatus(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// --- File Size Formatting ---
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// --- Debounce ---
export function debounce<T extends (...args: any[]) => void>(
  func: T,
  wait: number
): T {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return ((...args: any[]) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  }) as T;
}

// --- Copy to Clipboard ---
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
