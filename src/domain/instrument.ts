// ============================================================================
// NBTE TVET Research & Innovation Portal — Instrument and constants
// Mirrors Part D of the MVP specification exactly.
// ============================================================================

export type QuestionType =
  | 'locked'
  | 'text'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'file'
  | 'declaration'
  | 'auto';

export type QuestionVisibility = 'public' | 'public_if_cleared' | 'private' | 'internal';

export interface QuestionDef {
  key: string;
  order: number;
  step: 1 | 2 | 3 | 4;
  section: string;
  label: string;
  type: QuestionType;
  required: boolean;
  options?: string[];
  visibility: QuestionVisibility;
  hint?: string;
  maxLength?: number;
  /** Show only when another question has (or has not) a particular answer. */
  visibleWhen?: { key: string; notEquals?: string; equals?: string };
}

export const STEPS = [
  { step: 1 as const, label: 'Institution & contacts', hint: 'Locked details from your institution profile, plus the project team.' },
  { step: 2 as const, label: 'Project stage & evidence', hint: 'What the project is, how far it has gone and what supports the claims.' },
  { step: 3 as const, label: 'Partnership & next steps', hint: 'Industry partners, support needed and the next concrete step.' },
  { step: 4 as const, label: 'Public content & clearance', hint: 'Exactly what may be released, who cleared it and the declarations.' },
];

export const SECTIONS = [
  { step: 1 as const, id: 'institution', label: 'Institution and contacts', range: 'Q1–Q12' },
  { step: 2 as const, id: 'stage', label: 'Project stage and evidence', range: 'Q13–Q21' },
  { step: 3 as const, id: 'partnership', label: 'Partnership and next steps', range: 'Q22–Q27' },
  { step: 4 as const, id: 'clearance', label: 'Public content and clearance', range: 'Q28–Q39' },
];

export const PROJECT_CATEGORIES = [
  'Research output',
  'Innovation or prototype',
  'Research product',
];

export const RESEARCH_STATUS = ['Ongoing', 'Completed', 'Published', 'Not applicable'];

export const DEVELOPMENT_STAGES = [
  'Idea',
  'Design',
  'Prototype built',
  'Workshop or laboratory tested',
  'Field tested',
  'In use',
  'Not applicable',
  'Other',
];

export const EVIDENCE_OPTIONS = [
  'Research report',
  'Publication',
  'Test results',
  'Demonstration record',
  'Photo',
  'None yet',
  'Other',
];

export const FURTHER_WORK_OPTIONS = [
  'More research',
  'Testing',
  'Certification',
  'Product improvement',
  'None identified',
  'Other',
];

export const PARTNERSHIP_OPTIONS = ['None', 'Existing partner', 'Under discussion'];

export const PARTNERSHIP_NATURE = [
  'Funding',
  'Technical support',
  'Testing',
  'Joint development',
  'Production',
  'Marketing',
  'Other',
];

export const SUPPORT_OPTIONS = [
  'Funding',
  'Testing',
  'Industry partner',
  'Equipment',
  'IP guidance',
  'Production support',
  'Buyer or offtaker',
  'None currently',
  'Other',
];

export const SUMMARY_CLEARANCE_OPTIONS = ['Yes', 'No', 'Pending'];
export const PHOTO_CLEARANCE_OPTIONS = ['Yes', 'No', 'Pending', 'No photo'];

export const DECLARATIONS = [
  'The information in this submission is accurate and complete to the best of my knowledge.',
  'The institution has authorised this submission and the clearances recorded here.',
  'I understand that only the four cleared items may be made public, and that private data stays internal.',
];

export const PROJECT_QUESTIONS: QuestionDef[] = [
  // Step 1 — Institution and contacts -----------------------------------------
  { key: 'q1', order: 1, step: 1, section: 'institution', label: 'Institution name', type: 'locked', required: true, visibility: 'public' },
  { key: 'q2', order: 2, step: 1, section: 'institution', label: 'State', type: 'locked', required: true, visibility: 'internal' },
  { key: 'q3', order: 3, step: 1, section: 'institution', label: 'Geopolitical zone', type: 'locked', required: true, visibility: 'internal' },
  { key: 'q4', order: 4, step: 1, section: 'institution', label: 'Desk officer name', type: 'locked', required: true, visibility: 'private' },
  { key: 'q5', order: 5, step: 1, section: 'institution', label: 'Desk officer designation', type: 'locked', required: true, visibility: 'private' },
  { key: 'q6', order: 6, step: 1, section: 'institution', label: 'Desk officer email', type: 'locked', required: true, visibility: 'private' },
  { key: 'q7', order: 7, step: 1, section: 'institution', label: 'Desk officer telephone', type: 'locked', required: true, visibility: 'private' },
  { key: 'q8', order: 8, step: 1, section: 'institution', label: 'Project title', type: 'text', required: true, visibility: 'public', hint: 'Keep it short and specific — this is one of the four public items.', maxLength: 140 },
  { key: 'q9', order: 9, step: 1, section: 'institution', label: 'Host department or school', type: 'text', required: true, visibility: 'internal' },
  { key: 'q10', order: 10, step: 1, section: 'institution', label: 'Project year or period', type: 'text', required: true, visibility: 'internal', hint: 'For example: 2025–2026' },
  { key: 'q11', order: 11, step: 1, section: 'institution', label: 'Project lead and team names', type: 'text', required: true, visibility: 'internal' },
  { key: 'q12', order: 12, step: 1, section: 'institution', label: 'Project lead contact', type: 'text', required: true, visibility: 'private', hint: 'Email address or telephone number' },

  // Step 2 — Project stage and evidence --------------------------------------
  { key: 'q13', order: 13, step: 2, section: 'stage', label: 'Project category', type: 'select', required: true, options: PROJECT_CATEGORIES, visibility: 'internal' },
  { key: 'q14', order: 14, step: 2, section: 'stage', label: 'Research status', type: 'select', required: true, options: RESEARCH_STATUS, visibility: 'internal' },
  { key: 'q15', order: 15, step: 2, section: 'stage', label: 'Development stage', type: 'select', required: true, options: DEVELOPMENT_STAGES, visibility: 'internal' },
  { key: 'q16', order: 16, step: 2, section: 'stage', label: 'Evidence supplied', type: 'multiselect', required: true, options: EVIDENCE_OPTIONS, visibility: 'internal', hint: '“None yet” cannot be combined with any other choice.' },
  { key: 'q17', order: 17, step: 2, section: 'stage', label: 'Problem and intended users', type: 'textarea', required: true, visibility: 'internal', hint: 'Who has the problem, and who will use the solution?' },
  { key: 'q18', order: 18, step: 2, section: 'stage', label: 'Main finding or innovative feature', type: 'textarea', required: true, visibility: 'internal' },
  { key: 'q19', order: 19, step: 2, section: 'stage', label: 'Method or test, and key result', type: 'textarea', required: true, visibility: 'internal' },
  { key: 'q20', order: 20, step: 2, section: 'stage', label: 'Key limitation or unverified claim', type: 'textarea', required: true, visibility: 'internal', hint: 'Write “None identified” if there are genuinely no limitations.' },
  { key: 'q21', order: 21, step: 2, section: 'stage', label: 'Further work needed', type: 'multiselect', required: true, options: FURTHER_WORK_OPTIONS, visibility: 'internal', hint: '“None identified” cannot be combined with any other choice.' },

  // Step 3 — Partnership and next steps --------------------------------------
  { key: 'q22', order: 22, step: 3, section: 'partnership', label: 'Industry partnership status', type: 'select', required: true, options: PARTNERSHIP_OPTIONS, visibility: 'internal' },
  { key: 'q23', order: 23, step: 3, section: 'partnership', label: 'Industry partner name', type: 'text', required: true, visibility: 'internal', visibleWhen: { key: 'q22', notEquals: 'None' } },
  { key: 'q24', order: 24, step: 3, section: 'partnership', label: 'Nature of the partnership', type: 'multiselect', required: true, options: PARTNERSHIP_NATURE, visibility: 'internal', visibleWhen: { key: 'q22', notEquals: 'None' } },
  { key: 'q25', order: 25, step: 3, section: 'partnership', label: 'Potential application or commercialisation', type: 'textarea', required: true, visibility: 'internal' },
  { key: 'q26', order: 26, step: 3, section: 'partnership', label: 'Support needed', type: 'multiselect', required: true, options: SUPPORT_OPTIONS, visibility: 'internal', hint: '“None currently” cannot be combined with any other choice.' },
  { key: 'q27', order: 27, step: 3, section: 'partnership', label: 'Next step', type: 'text', required: true, visibility: 'internal', hint: 'The single most useful next action.' },

  // Step 4 — Public content and clearance ------------------------------------
  { key: 'q28', order: 28, step: 4, section: 'clearance', label: 'Proposed public summary', type: 'textarea', required: true, visibility: 'public_if_cleared', hint: 'Two or three sentences. This text is published exactly as cleared.', maxLength: 600 },
  { key: 'q29', order: 29, step: 4, section: 'clearance', label: 'Project photograph', type: 'file', required: false, visibility: 'public_if_cleared', hint: 'JPG or PNG, up to 5 MB.' },
  { key: 'q30', order: 30, step: 4, section: 'clearance', label: 'Photo caption', type: 'text', required: false, visibility: 'public_if_cleared', visibleWhen: { key: 'q29', notEquals: '' } },
  { key: 'q31', order: 31, step: 4, section: 'clearance', label: 'Supporting documents', type: 'file', required: false, visibility: 'internal', hint: 'Up to 3 PDF or Word files, 5 MB each.' },
  { key: 'q32', order: 32, step: 4, section: 'clearance', label: 'Summary cleared for public release', type: 'select', required: true, options: SUMMARY_CLEARANCE_OPTIONS, visibility: 'internal' },
  { key: 'q33', order: 33, step: 4, section: 'clearance', label: 'Photo cleared for public release', type: 'select', required: true, options: PHOTO_CLEARANCE_OPTIONS, visibility: 'internal', hint: 'Automatically “No photo” and locked when no photograph is added.' },
  { key: 'q34', order: 34, step: 4, section: 'clearance', label: 'Restrictions on public release', type: 'textarea', required: true, visibility: 'internal', hint: 'Write “None” if there are no restrictions.' },
  { key: 'q35', order: 35, step: 4, section: 'clearance', label: 'Clearance reference (letter or file number)', type: 'text', required: true, visibility: 'internal' },
  { key: 'q36', order: 36, step: 4, section: 'clearance', label: 'Authorising officer name', type: 'text', required: true, visibility: 'internal' },
  { key: 'q37', order: 37, step: 4, section: 'clearance', label: 'Authorising officer designation', type: 'text', required: true, visibility: 'internal' },
  { key: 'q38', order: 38, step: 4, section: 'clearance', label: 'Submission declaration', type: 'declaration', required: true, visibility: 'internal' },
  { key: 'q39', order: 39, step: 4, section: 'clearance', label: 'Submission date', type: 'auto', required: false, visibility: 'internal' },
];

export const QUESTIONS_BY_STEP = (step: number) => PROJECT_QUESTIONS.filter((q) => q.step === step);
export const questionByKey = (key: string) => PROJECT_QUESTIONS.find((q) => q.key === key);
export const questionNumber = (key: string) => Number(key.replace('q', ''));

// ---------------------------------------------------------------------------
// Review instrument
// ---------------------------------------------------------------------------

export const REVIEW_CHECKS = [
  'Institution, desk officer and project team are identified',
  'Problem and intended users are clearly described',
  'Research finding or innovative contribution is explained',
  'Evidence supports the stated project stage and claims',
  'Potential benefits and demonstrated results are distinguished',
  'Public summary is clear and accurate',
  'Responsible contact and next step are identified',
  'Institution has cleared the exact summary for publication',
  'Photograph is cleared for publication, where used',
  'Public content excludes restricted details and states relevant limitations',
];

export const REVIEW_CRITERIA = [
  { label: 'Problem and intended users', source: 'Q17' },
  { label: 'Research contribution or innovative feature', source: 'Q13, Q18' },
  { label: 'Methods and approach', source: 'Q19, Q31' },
  { label: 'Evidence and results', source: 'Q16, Q19, Q29, Q31' },
  { label: 'Accuracy of claims', source: 'Q14, Q15, Q19, Q20' },
  { label: 'Potential benefit', source: 'Q17, Q25, Q28' },
  { label: 'Pathway to uptake', source: 'Q22–Q25, Q27' },
  { label: 'Further work needs', source: 'Q20, Q21, Q26, Q27' },
  { label: 'Team and responsibility', source: 'Q9–Q12, Q22–Q24, Q27' },
  { label: 'Summary quality', source: 'Q18–Q20, Q25, Q28' },
];

export const REVIEW_REASON_CODES = [
  'Checks satisfactory',
  'Missing information',
  'Evidence insufficient',
  'Clearance pending',
  'Claims need correction',
  'Restricted content',
  'Outside scope',
  'Other',
];

export const CLOSE_OUTCOMES = [
  'Partnership started',
  'Partner withdrew',
  'Institution declined',
  'Spam or invalid',
  'Other',
];

export const STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  hold: 'Hold',
  approved: 'Approved',
  published: 'Published',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
} as const;
