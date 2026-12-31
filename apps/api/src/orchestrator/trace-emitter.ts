// Collects the trace of one run: numbers each event, saves it in order and tells listeners.
import type { TraceEvent } from '@ocr/contracts';
import type { AgentEvent } from '../agents/base-agent.js';

export type TraceListener = (event: TraceEvent) => void;

export class TraceEmitter {
  private sequence = 0;
  private closed = false;
  private saving: Promise<void> = Promise.resolve();
  private saveError: Error | undefined;

  constructor(
    private readonly runId: string,
    private readonly save: (event: TraceEvent) => Promise<void>,
    private readonly listener?: TraceListener,
  ) {}

  // An arrow function, so it can be passed to agents as their `trace`.
  emit = (event: AgentEvent): void => {
    if (this.closed) return; // ignore work that finishes after the run was closed
    const full: TraceEvent = {
      ...event,
      runId: this.runId,
      sequence: this.sequence++,
      at: new Date().toISOString(),
    };
    // Saves are chained so that rows are written in sequence order.
    this.saving = this.saving
      .then(() => this.save(full))
      .catch((error: Error) => {
        this.saveError ??= error;
      });
    this.listener?.(full);
  };

  /** Waits for every event to be saved, and reports if one could not be. */
  async flush(): Promise<void> {
    await this.saving;
    if (this.saveError) throw new Error(`Trace could not be saved: ${this.saveError.message}`);
  }

  close(): void {
    this.closed = true;
  }
}
