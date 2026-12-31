// Behaviour shared by every agent: validate the output, retry, trace, and fail explicitly.
import type { AgentName, FailedResult, TraceEvent } from '@ocr/contracts';
import type { z } from 'zod';
import { LlmError } from '../llm/structured-output.js';

/** A trace event before the run id, sequence number and time are added. */
export type AgentEvent = Pick<TraceEvent, 'type' | 'agent' | 'message' | 'data'>;
export type Trace = (event: AgentEvent) => void;

export interface AgentRun<T> {
  agent: AgentName;
  schema: z.ZodType<T>;
  attempt: () => Promise<unknown>;
  trace: Trace;
  maxAttempts?: number;
  retryDelayMs?: number;
}

/** Never throws: after the last attempt it returns a FAILED result. */
export async function runAgent<T>({
  agent,
  schema,
  attempt,
  trace,
  maxAttempts = 3,
  retryDelayMs = 500,
}: AgentRun<T>): Promise<T | FailedResult> {
  trace({ type: 'AGENT_STARTED', agent, message: 'Started' });
  let error = '';
  let reason = ''; // a short code that is safe to print in logs

  for (let n = 1; n <= maxAttempts; n += 1) {
    try {
      const result = schema.parse(await attempt());
      trace({ type: 'AGENT_COMPLETED', agent, message: `Completed on attempt ${n}` });
      return result;
    } catch (caught) {
      error = (caught as Error).message;
      reason = caught instanceof LlmError ? caught.reason : 'internal_error';
      if (n < maxAttempts) {
        trace({
          type: 'AGENT_RETRIED',
          agent,
          message: `Attempt ${n} failed: ${error}`,
          data: { reason },
        });
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * n));
      }
    }
  }

  trace({
    type: 'AGENT_FAILED',
    agent,
    message: `Failed after ${maxAttempts} attempts: ${error}`,
    data: { reason },
  });
  return { status: 'FAILED', agent, error, attempts: maxAttempts };
}
