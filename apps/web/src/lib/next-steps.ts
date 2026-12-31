import type { Finding } from '@ocr/contracts';

// What the reviewer should do about each kind of finding. The first match wins.
const STEPS: [RegExp, string][] = [
  [/^SANCTIONS_MATCH$/, 'Do not onboard. Screening found a sanctions match.'],
  [/ADDRESS/, 'Ask the customer for a correct proof of address.'],
  [/^MISSING_/, 'Ask the customer for the missing document.'],
  [/^EXPIRED_/, 'Ask the customer for a document that is still valid.'],
  [/NAME|DATE_OF_BIRTH/, 'Ask the customer to confirm their identity details.'],
  [/^AGENT_/, 'Run the review again, or check this part by hand.'],
  [/./, 'Ask the customer for more information about the risk points below.'],
];

export const nextSteps = (findings: Finding[]) => [
  ...new Set(findings.map(({ code }) => STEPS.find(([pattern]) => pattern.test(code))![1])),
];
