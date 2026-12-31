// The summary step shared by the agents: the model only words what the rules found.
import type { Finding } from '@ocr/contracts';
import { z } from 'zod';
import type { LlmProvider } from '../llm/provider.factory.js';
import { generateStructured } from '../llm/structured-output.js';

/** Only finding messages are sent to the model, never the finding evidence. */
export async function summariseFindings(
  llm: LlmProvider,
  name: string,
  subject: string, // e.g. "document checks"
  findings: Finding[],
): Promise<string> {
  const { summary } = await generateStructured(llm, {
    name,
    schema: z.object({ summary: z.string().min(1) }),
    system:
      `You summarise ${subject} for a bank onboarding reviewer. ` +
      'Use at most two sentences. State only what you are told. ' +
      'Do not recommend approval or rejection.',
    user: findings.length
      ? `All ${subject} ran. Problems found:\n${findings.map((f) => `- ${f.message}`).join('\n')}\nEvery other check passed.`
      : `All ${subject} ran and passed. No problems were found.`,
  });
  return summary;
}
