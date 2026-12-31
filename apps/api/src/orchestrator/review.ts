// pnpm review <case> [mode]: runs a full review and saves it to the database.
import { AutonomyModeSchema } from '@ocr/contracts';
import '../config/env.js'; // loads .env
import { createPool } from '../db/client.js';
import { CasesRepository } from '../db/repositories/cases.repo.js';
import { RunsRepository } from '../db/repositories/runs.repo.js';
import { createLlmProvider } from '../llm/provider.factory.js';
import { databaseStore } from './review-store.js';
import { runReview } from './supervisor.js';

const [caseId, modeName = 'APPROVAL_REQUIRED'] = process.argv.slice(2);
const pool = createPool();

try {
  const cases = new CasesRepository(pool);
  const onboardingCase = caseId ? await cases.findById(caseId) : null;
  if (!onboardingCase) {
    const ids = (await cases.list()).map((c) => c.id).join(', ');
    throw new Error(`Usage: pnpm review <case> [mode]\nCases: ${ids || 'none, run pnpm db:seed'}`);
  }
  const llm = createLlmProvider();
  console.log(`Model: ${llm.name} ${llm.modelName}\n`);
  const started = Date.now();
  const { runId } = await runReview(onboardingCase, AutonomyModeSchema.parse(modeName), {
    llm,
    store: databaseStore(pool),
    onTrace: ({ sequence, agent, type, message }) =>
      console.log(
        `${String(sequence).padStart(2)}  ${(agent ?? 'SUPERVISOR').padEnd(22)} ${type.padEnd(16)} ${message}`,
      ),
  });

  // Read it back, to show what was saved.
  const run = (await new RunsRepository(pool).findById(runId))!;
  console.log(`\nRun ${run.id}`);
  console.log(`Status:         ${run.status}`);
  console.log(`Recommendation: ${run.recommendation?.decision ?? 'none'}`);
  if (run.recommendation) console.log(`Rule:           ${run.recommendation.summary}`);
  console.log(`Took ${Date.now() - started} ms`);
} catch (error) {
  console.error(`✖ ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
