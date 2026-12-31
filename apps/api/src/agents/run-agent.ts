// pnpm agent:docs|agent:identity|agent:risk|agent:recommend <case>: runs agents on a sample case.
import type { OnboardingCase } from '@ocr/contracts';
import '../config/env.js'; // loads .env
import { loadSampleCases } from '../db/sample-cases.js';
import { createLlmProvider, type LlmProvider } from '../llm/provider.factory.js';
import type { Trace } from './base-agent.js';
import { runDocumentAgent } from './doc-completeness/graph.js';
import { runIdentityAgent } from './identity-consistency/graph.js';
import { runRecommendationAgent } from './recommendation/graph.js';
import { runRiskAgent } from './risk-indicator/graph.js';

type Deps = { llm: LlmProvider; trace: Trace };

const AGENTS = {
  docs: runDocumentAgent,
  identity: runIdentityAgent,
  risk: runRiskAgent,
  // Temporary wiring until the supervisor exists: three agents in parallel, then the fourth.
  recommend: async (onboardingCase: OnboardingCase, deps: Deps) =>
    runRecommendationAgent(
      await Promise.all([
        runDocumentAgent(onboardingCase, deps),
        runIdentityAgent(onboardingCase, deps),
        runRiskAgent(onboardingCase, deps),
      ]),
      deps,
    ),
};

const [agentName, caseId] = process.argv.slice(2);
const runner = AGENTS[agentName as keyof typeof AGENTS];
const cases = loadSampleCases();
const sample = cases.find((c) => c.id === caseId);

if (!runner || !sample) {
  console.error(`Usage: pnpm agent:<name> <case>\nCases: ${cases.map((c) => c.id).join(', ')}`);
  process.exitCode = 1;
} else {
  const llm = createLlmProvider();
  console.log(`Model: ${llm.name} ${llm.modelName}\n`);
  const onboardingCase: OnboardingCase = {
    ...sample.data,
    id: sample.id,
    createdAt: new Date().toISOString(),
  };
  const started = Date.now();
  const result = await runner(onboardingCase, {
    llm,
    trace: ({ type, agent, message, data }) =>
      console.log(
        `${(agent ?? '').padEnd(22)} ${type.padEnd(16)} ${message}${data ? ` ${JSON.stringify(data.output)}` : ''}`,
      ),
  });
  console.log(`\n${JSON.stringify(result, null, 2)}\nTook ${Date.now() - started} ms`);
}
