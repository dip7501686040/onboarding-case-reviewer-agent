import { describe, expect, it } from 'vitest';
import { loadSampleCases } from '../src/db/sample-cases.js';

describe('synthetic sample cases', () => {
  // Loading validates every file against the case contract.
  const cases = loadSampleCases();

  it('covers approve, refer and reject', () => {
    expect(cases.map((c) => c.id)).toEqual([
      'approve-low-risk',
      'approve-name-variation',
      'refer-address-mismatch',
      'refer-missing-document',
      'reject-high-risk',
    ]);
  });

  it('uses only reserved email domains, which cannot reach anyone', () => {
    for (const { data } of cases) expect(data.profile.email).toMatch(/(@example\.com|\.example)$/);
  });
});
