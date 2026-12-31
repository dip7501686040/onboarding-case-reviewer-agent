// pnpm llm:check: sends one test prompt to the selected model.
import { z } from 'zod';
import '../config/env.js'; // loads .env
import { createLlmProvider } from './provider.factory.js';
import { generateStructured } from './structured-output.js';

try {
  const llm = createLlmProvider();
  console.log(`Provider: ${llm.name}, model: ${llm.modelName}`);
  const started = Date.now();
  const reply = await generateStructured(llm, {
    name: 'connection_check',
    schema: z.object({ status: z.literal('ok'), message: z.string() }),
    system: 'You answer connection checks.',
    user: 'Reply with status "ok" and a one-sentence message.',
  });
  console.log(`✔ Reply in ${Date.now() - started} ms:`, reply);
} catch (error) {
  console.error(`✖ ${(error as Error).message}`);
  process.exitCode = 1;
}
