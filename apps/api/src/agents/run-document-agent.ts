// pnpm agent:docs <sample case>: runs the Document Completeness agent on its own.
import '../config/env.js'; // loads .env
import { loadSampleCases } from '../db/sample-cases.js';
import { createLlmProvider } from '../llm/provider.factory.js';
import { runDocumentAgent } from './doc-completeness/graph.js';

const cases = loadSampleCases();
const sample = cases.find((c) => c.id === process.argv[2]);

if (!sample) {
  console.error(`Usage: pnpm agent:docs <case>\nCases: ${cases.map((c) => c.id).join(', ')}`);
  process.exitCode = 1;
} else {
  const llm = createLlmProvider();
  console.log(`Model: ${llm.name} ${llm.modelName}\n`);
  const started = Date.now();
  const result = await runDocumentAgent(
    { ...sample.data, id: sample.id, createdAt: new Date().toISOString() },
    {
      llm,
      trace: ({ type, message, data }) =>
        console.log(`${type.padEnd(16)} ${message}${data ? ` ${JSON.stringify(data.output)}` : ''}`),
    },
  );
  console.log(`\n${JSON.stringify(result, null, 2)}\nTook ${Date.now() - started} ms`);
}
