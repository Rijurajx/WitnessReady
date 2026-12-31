// Fully fictional cases. Every word an employer can say is written in these files.
//
// `source` labels where an employer line comes from. The provenance guard refuses to speak any line without a valid label.
// Each answer has two keyword tests: `instant` is strict and skips the AI; `loose` is the backup when the AI is unavailable.

import { hoursCase } from './hours.js';
import { latenessCase } from './lateness.js';
import { phoneRuleCase } from './phone-rule.js';

export { hoursCase, latenessCase, phoneRuleCase };
export const CASES = [latenessCase, hoursCase, phoneRuleCase];
export const caseById = (id) => CASES.find((c) => c.id === id) ?? null;
