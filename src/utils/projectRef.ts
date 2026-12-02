// ============================================================================
// NBTE TVET Innovation — Project Reference Generator
// Format: NBTE/{CODE}/{YYYY}/{NNNN}
// ============================================================================

export function makeProjectRef(institutionCode: string, year: number, sequence: number): string {
  const paddedSeq = sequence.toString().padStart(4, '0');
  return `NBTE/${institutionCode}/${year}/${paddedSeq}`;
}

export function parseProjectRef(ref: string): { institutionCode: string; year: number; sequence: number } | null {
  const match = ref.match(/^NBTE\/([A-Z0-9]+)\/(\d{4})\/(\d{4})$/);
  if (!match) return null;
  return {
    institutionCode: match[1],
    year: parseInt(match[2], 10),
    sequence: parseInt(match[3], 10),
  };
}
