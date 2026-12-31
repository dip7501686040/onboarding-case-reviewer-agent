// One readable terminal line per step. No customer data, prompts or model replies:
// error messages are never printed, only a short reason code.
import type { TraceEvent } from '@ocr/contracts';

export type Write = (line: string) => void;

const time = () => new Date().toTimeString().slice(0, 8);

/** A log line that is not a trace event. Never pass it customer data. */
export const logLine = (text: string): void => console.log(`${time()}  ${text}`);

export function createStepLogger(write: Write = console.log) {
  const startedAt = new Map<string, number>();

  return (event: TraceEvent): void => {
    const { runId, agent, type, message, data } = event;
    const key = `${runId}:${agent}`;
    const who = (agent ?? 'SUPERVISOR').padEnd(22);
    const took = () => `${((Date.now() - (startedAt.get(key) ?? Date.now())) / 1000).toFixed(1)}s`;
    const reason = (data?.reason as string | undefined) ?? 'error';

    let text: string;
    switch (type) {
      case 'AGENT_STARTED':
        startedAt.set(key, Date.now());
        text = 'started';
        break;
      case 'TOOL_CALLED':
        text = `tool ${message} → ${JSON.stringify(data?.output)}`;
        break;
      case 'AGENT_COMPLETED':
        text = `completed in ${took()}`;
        break;
      case 'AGENT_RETRIED':
        text = `⚠ attempt failed (${reason}), retrying`;
        break;
      case 'AGENT_FAILED':
        text = `✖ failed after all attempts (${reason})`;
        break;
      case 'RUN_COMPLETED':
        text = message.startsWith('Run failed') ? '✖ run failed' : message;
        break;
      default:
        text = message;
    }
    write(`${time()}  run ${runId.slice(0, 4)}  ${who} ${text}`);
  };
}

export const logModelCall = (name: string, ms: number, outcome: string): void =>
  console.log(`${time()}  model call ${name}: ${outcome} in ${(ms / 1000).toFixed(1)}s`);
