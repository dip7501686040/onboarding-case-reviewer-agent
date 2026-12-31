// pnpm decide <runId> approve|refer|reject "<name>" "<comment>"
import '../config/env.js'; // loads .env
import { createPool, withTransaction } from '../db/client.js';
import { decideByHuman } from './decision-gate.js';
import { databaseGateStore } from './gate-store.js';

const [runId = '', decision = '', reviewer = '', comment = ''] = process.argv.slice(2);
const pool = createPool();

try {
  if (!comment) throw new Error('Usage: pnpm decide <runId> approve|refer|reject "<name>" "<comment>"');
  const action = await withTransaction(pool, (db) =>
    decideByHuman(databaseGateStore(db), {
      runId,
      decision: decision.toUpperCase(),
      reviewer,
      comment,
    }),
  );
  console.log(`✔ Recorded ${action.type} (decided by a human)`);
} catch (error) {
  console.error(`✖ ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
