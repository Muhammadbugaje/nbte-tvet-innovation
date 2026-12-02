// ============================================================================
// Business rule — project reference numbers
// Format NBTE/CODE/YEAR/NNNN. Serials are compared as numbers, never text.
// ============================================================================

export interface RefParts {
  code: string;
  year: number;
  serial: number;
}

export interface ProjectRefLike {
  project_ref?: string;
  status?: string;
}

export const REF_PREFIX = 'NBTE';
export const MIN_YEAR = 2020;
export const MAX_YEAR = 2100;

export function normaliseCode(code: string): string {
  return code.trim().toUpperCase();
}

export function validateRefParts(parts: Partial<RefParts>): string[] {
  const errors: string[] = [];
  const code = parts.code ? normaliseCode(parts.code) : '';
  if (!code) errors.push('Institution code is required.');
  else if (!/^[A-Z0-9]{2,8}$/.test(code)) {
    errors.push('Institution code must be 2–8 letters or digits.');
  }

  if (parts.year === undefined || !Number.isInteger(parts.year)) {
    errors.push('Year must be a whole number.');
  } else if (parts.year < MIN_YEAR || parts.year > MAX_YEAR) {
    errors.push(`Year must be between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }

  if (parts.serial === undefined || !Number.isInteger(parts.serial) || parts.serial < 1) {
    errors.push('Serial must be a whole number of at least 1.');
  }

  return errors;
}

export function makeProjectRef(code: string, year: number, serial: number): string {
  const errors = validateRefParts({ code, year, serial });
  if (errors.length) throw new Error(errors.join(' '));
  return `${REF_PREFIX}/${normaliseCode(code)}/${year}/${String(serial).padStart(4, '0')}`;
}

interface ParsedRef extends RefParts {
  raw: string;
}

export function parseProjectRef(ref: string): ParsedRef | null {
  const match = /^NBTE\/([A-Za-z0-9]{2,8})\/(\d{4})\/(\d{1,})$/i.exec(ref.trim());
  if (!match) return null;
  return {
    raw: ref.trim(),
    code: normaliseCode(match[1]),
    year: Number(match[2]),
    serial: Number(match[3]),
  };
}

/**
 * Highest existing serial for this institution and year, plus one.
 * Drafts have no reference, so they never affect the serial. Withdrawn
 * projects still count because their reference is never reused.
 */
export function nextSerial(
  projects: ProjectRefLike[],
  code: string,
  year: number,
): number {
  const wanted = normaliseCode(code);
  let highest = 0;
  projects.forEach((project) => {
    if (!project.project_ref) return;
    const parsed = parseProjectRef(project.project_ref);
    if (!parsed) return;
    if (parsed.code === wanted && parsed.year === year && parsed.serial > highest) {
      highest = parsed.serial;
    }
  });
  return highest + 1;
}

export function nextProjectRef(
  projects: ProjectRefLike[],
  code: string,
  year = new Date().getFullYear(),
): string {
  return makeProjectRef(code, year, nextSerial(projects, code, year));
}
