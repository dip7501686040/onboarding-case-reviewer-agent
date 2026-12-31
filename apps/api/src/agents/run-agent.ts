// pnpm agent:docs|agent:identity|agent:risk <case>: runs one agent on a sample case.
import type { OnboardingCase } from '@ocr/contracts';
import '../config/env.js'; // loads .env
import { loadSampleCases } from '../db/sample-cases.js';
import { createLlmProvider } from '../llm/provider.factory.js';
import { runDocumentAgent } from './doc-completeness/graph.js';
import { runIdentityAgent } from './identity-consistency/graph.js';
import { runRiskAgent } from './risk-indicator/graph.js';

const AGENTS = { docs: runDocumentAgent, identity: runIdentityAgent, risk: runRiskAgent };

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
    trace: ({ type, message, data }) =>
      console.log(`${type.padEnd(16)} ${message}${data ? ` ${JSON.stringify(data.output)}` : ''}`),
  });
  console.log(`\n${JSON.stringify(result, null, 2)}\nTook ${Date.now() - started} ms`);
}
