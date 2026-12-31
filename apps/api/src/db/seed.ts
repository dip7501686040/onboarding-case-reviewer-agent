// Creates the tables and loads the sample cases. Safe to run repeatedly.
import { readFileSync } from 'node:fs';
import { createPool } from './client.js';
import { AuditRepository } from './repositories/audit.repo.js';
import { CasesRepository } from './repositories/cases.repo.js';
import { loadSampleCases } from './sample-cases.js';

const pool = createPool();
try {
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

  const cases = new CasesRepository(pool);
  const audit = new AuditRepository(pool);
  let added = 0;
  for (const { id, data } of loadSampleCases()) {
    if (await cases.create(id, data)) {
      await audit.record({ actor: 'seed', action: 'CASE_CREATED', caseId: id });
      added += 1;
    }
  }
  console.log(`✔ Database ready: ${added} sample case(s) added`);
} finally {
  await pool.end();
}
