// ============================================================================
// Rule tests — run with `npm run test:rules`
// Asserts the specification's reference, gate, transition, review, validation
// and enquiry rules. No test framework: plain Node assertions via tsx.
// ============================================================================

import assert from 'node:assert/strict';
import {
  makeProjectRef,
  nextSerial,
  nextProjectRef,
  parseProjectRef,
  validateRefParts,
} from '../src/rules/projectRef';
import {
  approvedVersionCurrent,
  evaluateGate,
  getPublicProject,
  publicContentChanged,
} from '../src/rules/publication';
import type { GateProject } from '../src/rules/publication';
import { canTransition, isEditableByInstitution, nextStatusForDecision } from '../src/rules/transitions';
import {
  calculateScore,
  canApproveReview,
  gradeForTotal,
  scoringComplete,
  validateReview,
} from '../src/rules/review';
import { noneExclusiveError, validateAnswers, validateEnquiry } from '../src/rules/validation';
import { canRouteEnquiry, daysOverdue, needsFollowUp } from '../src/rules/enquiry';

let passed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures.push(name);
    console.error(`  ✗ ${name}`);
    console.error(`    ${error instanceof Error ? error.message : String(error)}`);
  }
}

function gateProject(overrides: Partial<GateProject> = {}): GateProject {
  return {
    status: 'approved',
    summary_clearance: 'yes',
    photo_clearance: 'yes',
    has_photo: true,
    photo_url: 'data:image/jpeg;base64,abc',
    photo_caption: 'A field demonstration',
    summary: 'A cleared public summary.',
    restrictions: 'None',
    declarations: [true, true, true],
    summary_version: 2,
    photo_version: 2,
    caption_version: 2,
    restrictions_version: 1,
    approved_snapshot: {
      summary_version: 2,
      photo_version: 2,
      caption_version: 2,
      restrictions_version: 1,
      photo_present: true,
    },
    ...overrides,
  };
}

console.log('\nProject references');
test('formats NBTE/CODE/YEAR/NNNN', () => {
  assert.equal(makeProjectRef('fpb', 2026, 7), 'NBTE/FPB/2026/0007');
});
test('round-trips a valid reference', () => {
  assert.deepEqual(
    { code: parseProjectRef('NBTE/FPB/2026/0007')?.code, serial: parseProjectRef('NBTE/FPB/2026/0007')?.serial },
    { code: 'FPB', serial: 7 },
  );
});
test('rejects malformed references', () => {
  assert.equal(parseProjectRef('FPB/2026/1'), null);
  assert.equal(parseProjectRef('NBTE/TOOLONGCODE/2026/1'), null);
});
test('validates parts', () => {
  assert.deepEqual(validateRefParts({ code: 'FPB', year: 2026, serial: 1 }), []);
  assert.ok(validateRefParts({ code: '', year: 1999, serial: 0 }).length >= 3);
});
test('next serial is numeric max + 1, not text order', () => {
  const rows = [
    { project_ref: 'NBTE/FPB/2026/0002' },
    { project_ref: 'NBTE/FPB/2026/0010' },
    { project_ref: 'NBTE/FPB/2026/0009' },
  ];
  assert.equal(nextSerial(rows, 'FPB', 2026), 11);
});
test('serials keep growing past 9999', () => {
  assert.equal(nextProjectRef([{ project_ref: 'NBTE/FPB/2026/9999' }], 'FPB', 2026), 'NBTE/FPB/2026/10000');
});
test('drafts do not consume a serial and withdrawn projects do', () => {
  const rows = [
    { project_ref: '', status: 'draft' },
    { project_ref: 'NBTE/FPB/2026/0004', status: 'withdrawn' },
  ];
  assert.equal(nextSerial(rows, 'FPB', 2026), 5);
});
test('institution codes are isolated and case-insensitive', () => {
  const rows = [
    { project_ref: 'NBTE/FPB/2026/0008' },
    { project_ref: 'NBTE/FPTK/2026/0002' },
  ];
  assert.equal(nextSerial(rows, 'fptk', 2026), 3);
  assert.equal(nextSerial(rows, 'FPB', 2026), 9);
});

console.log('\nSix-point publication gate');
test('passes when all six checks pass', () => {
  const result = evaluateGate(gateProject());
  assert.equal(result.ok, true);
  assert.equal(result.reasons.length, 0);
  assert.equal(result.checks.length, 6);
});
test('returns every failed check, not only the first', () => {
  const result = evaluateGate(
    gateProject({ status: 'submitted', summary_clearance: 'pending', restrictions: '' }),
  );
  assert.equal(result.ok, false);
  assert.equal(result.checks.filter((check) => !check.passed).length, 3);
  assert.equal(result.reasons.length, 3);
});
test('blocks photo clearance Pending when a photo exists', () => {
  const result = evaluateGate(gateProject({ photo_clearance: 'pending' }));
  assert.equal(result.ok, false);
  assert.ok(result.reasons.some((reason) => reason.includes('Photo clearance must be Yes')));
});
test('accepts no photo only when clearance is No photo', () => {
  const noPhoto = gateProject({
    has_photo: false,
    photo_url: '',
    photo_clearance: 'no_photo',
    photo_version: 1,
    caption_version: 1,
    approved_snapshot: {
      summary_version: 2,
      photo_version: 1,
      caption_version: 1,
      restrictions_version: 1,
      photo_present: false,
    },
  });
  assert.equal(evaluateGate(noPhoto).ok, true);
  assert.equal(evaluateGate({ ...noPhoto, photo_clearance: 'yes' }).ok, false);
});
test('blocks missing declarations', () => {
  assert.equal(evaluateGate(gateProject({ declarations: [true, false, true] })).ok, false);
  assert.equal(evaluateGate(gateProject({ declarations: undefined })).ok, false);
});
test('blocks a stale approved version', () => {
  assert.equal(evaluateGate(gateProject({ summary_version: 3 })).ok, false);
  assert.equal(approvedVersionCurrent(gateProject({ summary_version: 3 })), false);
});
test('detects content changes after approval', () => {
  const before = {
    ...gateProject(),
    summary: 'Before',
    photo_url: 'a',
    photo_caption: 'Before caption',
    restrictions: 'None',
    has_photo: true,
  };
  assert.equal(publicContentChanged(before, { ...before }), false);
  assert.equal(publicContentChanged(before, { ...before, summary: 'After' }), true);
  assert.equal(publicContentChanged(before, { ...before, photo_url: 'b' }), true);
  assert.equal(publicContentChanged(before, { ...before, restrictions: 'Water only' }), true);
});

console.log('\nPublic projection');
test('publishes exactly four items and no internal reference', () => {
  const view = getPublicProject({
    ...gateProject({ status: 'published' }),
    id: 'proj-1',
    institution_name: 'Federal Polytechnic Bauchi',
    title: 'Solar water purifier',
    public_slug: 'cleared-innovation',
    category: 'Innovation or prototype',
    project_ref: 'NBTE/FPB/2026/0001',
    assigned_reviewer_name: 'Dr Secret Reviewer',
    scores: { total: 87 },
  } as never);
  assert.ok(view);
  // Four public items (institution, title, summary, photo) plus the public link
  // slug and a non-sensitive category tag used by the public filter chips.
  assert.deepEqual(Object.keys(view).sort(), ['category', 'id', 'institution', 'photo', 'slug', 'summary', 'title']);
  assert.equal(view.title, 'Solar water purifier');
  assert.equal(view.category, 'Innovation or prototype');
  // No internal reference, reviewer or score ever leaks into the projection.
  const serialised = JSON.stringify(view);
  assert.equal(serialised.includes('NBTE/FPB'), false);
  assert.equal(serialised.includes('Secret'), false);
  assert.equal(serialised.includes('87'), false);
});
test('returns null unless the project is published and cleared', () => {
  const base = {
    ...gateProject(),
    id: 'proj-1',
    institution_name: 'FPB',
    title: 'T',
  };
  assert.equal(getPublicProject(base), null);
  assert.equal(getPublicProject({ ...base, status: 'published' as const, summary_clearance: 'pending' as const }), null);
  assert.equal(getPublicProject({ ...base, status: 'published' as const, photo_clearance: 'pending' as const }), null);
});

console.log('\nStatus transitions');
test('follows the specification happy path', () => {
  assert.equal(canTransition('draft', 'submitted', { role: 'institution_desk_officer', institutionApproved: true }).allowed, true);
  assert.equal(canTransition('submitted', 'under_review', { role: 'nbte_desk_officer' }).allowed, true);
  assert.equal(canTransition('under_review', 'approved', { role: 'review_committee', checksApprovable: true }).allowed, true);
  assert.equal(canTransition('approved', 'published', { role: 'ict_publisher', gatePasses: true }).allowed, true);
});
test('refuses illegal jumps and wrong roles', () => {
  assert.equal(canTransition('draft', 'published', { role: 'superadmin', gatePasses: true }).allowed, false);
  assert.equal(canTransition('submitted', 'under_review', { role: 'review_committee' }).allowed, false);
  assert.equal(canTransition('approved', 'published', { role: 'nbte_desk_officer', gatePasses: true }).allowed, false);
  assert.equal(canTransition('under_review', 'approved', { role: 'review_committee', checksApprovable: false }).allowed, false);
});
test('requires a gate pass, a reason and approved institution', () => {
  assert.equal(canTransition('approved', 'published', { role: 'ict_publisher', gatePasses: false }).allowed, false);
  assert.equal(canTransition('published', 'approved', { role: 'ict_publisher', reasonGiven: false }).allowed, false);
  assert.equal(canTransition('draft', 'submitted', { role: 'institution_desk_officer', institutionApproved: false }).allowed, false);
  assert.equal(canTransition('under_review', 'hold', { role: 'review_committee', reasonGiven: false }).allowed, false);
});
test('maps decisions and editability', () => {
  assert.equal(nextStatusForDecision('approved'), 'approved');
  assert.equal(nextStatusForDecision('hold'), 'hold');
  assert.equal(nextStatusForDecision('reject'), 'rejected');
  assert.equal(isEditableByInstitution('draft'), true);
  assert.equal(isEditableByInstitution('hold'), true);
  assert.equal(isEditableByInstitution('published'), false);
});

console.log('\nReview instrument');
test('calculates optional 10-criteria score and grade', () => {
  const scores = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`s${i + 1}`, 8]));
  assert.equal(calculateScore(scores), 80);
  assert.equal(gradeForTotal(80), 'A');
  assert.equal(gradeForTotal(79), 'B');
  assert.equal(gradeForTotal(59), 'C');
  assert.equal(gradeForTotal(0), 'D');
  assert.equal(scoringComplete(scores), true);
  assert.equal(scoringComplete({ s1: 5 }), false);
});
test('blocks approval when checks 1–7 are No', () => {
  const checks = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { answer: 'yes' as const }]));
  assert.equal(canApproveReview(checks), true);
  assert.equal(canApproveReview({ ...checks, c7: { answer: 'no' } }), false);
  assert.equal(canApproveReview({ ...checks, c8: { answer: 'no' } }), false);
  assert.equal(canApproveReview({ ...checks, c8: { answer: 'no' } }, ['Clearance pending']), true);
  assert.equal(canApproveReview({ ...checks, c10: { answer: 'no' } }, ['Restricted content']), true);
});
test('requires a reason for Not applicable and a full decision', () => {
  const checks = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { answer: 'yes' as const }]));
  const base = {
    checks,
    scores: {},
    decision: 'approved' as const,
    reason_codes: ['Checks satisfactory'],
    note: '',
    conflict: true,
  };
  assert.equal(validateReview(base).ok, true);
  const na = validateReview({ ...base, checks: { ...checks, c9: { answer: 'na' } } });
  assert.equal(na.ok, false);
  assert.ok(na.errors.some((error) => error.includes('needs a reason')));
  assert.equal(validateReview({ ...base, checks: { ...checks, c9: { answer: 'na', reason: 'No photo' } } }).ok, true);
});
test('Hold needs a note, owner and due date', () => {
  const checks = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { answer: 'yes' as const }]));
  const result = validateReview({
    checks,
    scores: {},
    decision: 'hold',
    reason_codes: ['Clarification needed'],
    note: '',
    conflict: true,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('action owner')));
  assert.ok(result.errors.some((error) => error.includes('due date')));
});
test('refuses approval when a blocking check is No', () => {
  const checks = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { answer: 'yes' as const }]));
  const result = validateReview({
    checks: { ...checks, c4: { answer: 'no' } },
    scores: {},
    decision: 'approved',
    reason_codes: ['Checks satisfactory'],
    note: '',
    conflict: true,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('Approved is blocked')));
});

console.log('\nAnswer validation');
test('None choices stand alone', () => {
  assert.ok(noneExclusiveError(['None identified', 'Certification'], 'None identified'));
  assert.equal(noneExclusiveError(['None identified'], 'None identified'), null);
  assert.equal(noneExclusiveError(['Certification', 'Testing'], 'None identified'), null);
});
test('photo clearance must match the upload', () => {
  assert.ok(validateAnswers({ q29: '', q33: 'Yes' }, [true, true, true]).some((i) => i.key === 'q33'));
  assert.ok(validateAnswers({ q29: 'data:image/jpeg;base64,x', q33: 'No photo' }, [true, true, true]).some((i) => i.key === 'q33'));
});
test('Q30 caption is required only when a photo exists', () => {
  const withoutPhoto = validateAnswers({ q29: '', q30: '' }, [true, true, true]);
  assert.equal(withoutPhoto.some((i) => i.key === 'q30'), false);
  const withPhoto = validateAnswers({ q29: 'x', q30: '' }, [true, true, true]);
  assert.equal(withPhoto.some((i) => i.key === 'q30'), true);
});
test('all three declarations are required', () => {
  assert.ok(validateAnswers({}, [true, true, false]).some((i) => i.key === 'q38'));
  assert.equal(validateAnswers({}, [true, true, true]).some((i) => i.key === 'q38'), false);
});

console.log('\nEnquiries');
test('enquiry consent is mandatory and validated', () => {
  const valid = {
    partnerName: 'Ada Obi',
    organisation: 'AgroVet',
    email: 'ada@agrovet.ng',
    reason: 'Partnership',
    message: 'We would like to discuss a pilot in Bauchi State.',
    consent: true,
  };
  assert.deepEqual(validateEnquiry(valid), []);
  assert.ok(validateEnquiry({ ...valid, consent: false }).some((error) => error.includes('Consent')));
  assert.ok(validateEnquiry({ ...valid, email: 'nope' }).some((error) => error.includes('email')));
  assert.ok(validateEnquiry({ ...valid, honeypot: 'bot' }).length > 0);
  assert.ok(validateEnquiry({ ...valid, reason: '' }).some((error) => error.includes('reason')));
  assert.ok(
    validateEnquiry({ ...valid, reason: 'Other', reasonOther: '' }).some((error) => error.includes('State your reason')),
  );
  assert.deepEqual(validateEnquiry({ ...valid, reason: 'Other', reasonOther: 'Pilot scaling' }), []);
});
test('routing needs consent, a published project and an unrouted enquiry', () => {
  const enquiry = { consent: true, status: 'new' };
  assert.equal(canRouteEnquiry(enquiry, { status: 'published' }).allowed, true);
  assert.equal(canRouteEnquiry({ ...enquiry, consent: false }, { status: 'published' }).allowed, false);
  assert.equal(canRouteEnquiry(enquiry, { status: 'approved' }).allowed, false);
  assert.equal(canRouteEnquiry({ ...enquiry, status: 'routed' }, { status: 'published' }).allowed, false);
  assert.equal(canRouteEnquiry({ ...enquiry, status: 'closed' }, { status: 'published' }).allowed, false);
  assert.equal(canRouteEnquiry(enquiry, null).allowed, false);
});
test('follow-up starts three days after routing', () => {
  const now = new Date('2026-05-20T12:00:00Z');
  assert.equal(needsFollowUp({ status: 'routed', routed_at: '2026-05-18T12:00:00Z' }, now), false);
  assert.equal(needsFollowUp({ status: 'routed', routed_at: '2026-05-17T12:00:00Z' }, now), true);
  assert.equal(daysOverdue('2026-05-15T12:00:00Z', now), 5);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error(`Failed: ${failures.join(', ')}`);
  process.exit(1);
}
