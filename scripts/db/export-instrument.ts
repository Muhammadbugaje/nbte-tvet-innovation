// Writes the 39-question instrument + review instrument to the backend so the
// server validates against the exact same definitions as the UI.
//   npm run instrument:export
import { writeFileSync } from 'node:fs';
import * as instrument from '../../src/domain/instrument';

const out = {
  PROJECT_QUESTIONS: instrument.PROJECT_QUESTIONS,
  REVIEW_CHECKS: instrument.REVIEW_CHECKS,
  REVIEW_CRITERIA: instrument.REVIEW_CRITERIA,
  REVIEW_REASON_CODES: instrument.REVIEW_REASON_CODES,
  CLOSE_OUTCOMES: instrument.CLOSE_OUTCOMES,
};
writeFileSync('backend/portal/rules/instrument.json', JSON.stringify(out, null, 2) + '\n');
console.log(`instrument.json: ${out.PROJECT_QUESTIONS.length} questions, ${out.REVIEW_CHECKS.length} checks`);
