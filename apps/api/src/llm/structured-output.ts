// Asks the model for data in a given shape, and never trusts the reply unchecked.
import type { z } from 'zod';
import type { LlmProvider } from './provider.factory.js';

export class LlmError extends Error {
  constructor(
    readonly reason: 'timeout' | 'invalid_output' | 'provider_error',
    message: string,
  ) {
    super(message);
  }
}

export interface StructuredRequest<T extends z.ZodObject> {
  name: string; // identifies the request, e.g. connection_check
  schema: T;
  system: string;
  user: string;
}

export async function generateStructured<T extends z.ZodObject>(
  llm: LlmProvider,
  { name, schema, system, user }: StructuredRequest<T>,
): Promise<z.infer<T>> {
  const timeout = new LlmError('timeout', `No reply within ${llm.timeoutMs} ms`);
  const controller = new AbortController();
  const { signal } = controller;
  // A normal timer keeps Node running until it fires. AbortSignal.timeout() does not,
  // so a script waiting on a silent model could exit before the time limit.
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(timeout);
    }, llm.timeoutMs);
  });

  const started = Date.now();
  const report = (outcome: string) => llm.onCall?.(name, Date.now() - started, outcome);
  let reply: unknown;
  try {
    const structured = llm.model.withStructuredOutput(schema, {
      name,
      // Ollama can constrain its output to the schema, which small models need.
      ...(llm.name === 'ollama' ? { method: 'jsonSchema' as const } : {}),
    });
    const call = structured.invoke(
      [
        ['system', system],
        ['human', user],
      ],
      { signal },
    );
    reply = await Promise.race([call, timedOut]);
  } catch (error) {
    report(error === timeout || signal.aborted ? 'timeout' : 'provider_error');
    if (error instanceof LlmError) throw error;
    if (signal.aborted) throw timeout;
    throw new LlmError('provider_error', (error as Error).message);
  } finally {
    clearTimeout(timer);
  }

  const parsed = schema.safeParse(reply);
  report(parsed.success ? 'ok' : 'invalid_output');
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.') || '(root)').join(', ');
    throw new LlmError('invalid_output', `Reply did not match the schema: ${fields}`);
  }
  return parsed.data;
}
