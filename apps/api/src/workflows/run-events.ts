// Holds the trace of reviews in progress, so a listener gets every event, early or late.
import { Injectable } from '@nestjs/common';
import type { TraceEvent } from '@ocr/contracts';

type Listener = (event: TraceEvent) => void;
interface ActiveRun {
  events: TraceEvent[];
  listeners: Set<Listener>;
}

@Injectable()
export class RunEvents {
  private readonly active = new Map<string, ActiveRun>();

  publish(event: TraceEvent): void {
    let run = this.active.get(event.runId);
    if (!run) {
      run = { events: [], listeners: new Set() };
      this.active.set(event.runId, run);
    }
    run.events.push(event);
    for (const listener of run.listeners) listener(event);
  }

  /** Sends the events so far, then new ones. Returns null if the run is not in progress. */
  subscribe(runId: string, listener: Listener): (() => void) | null {
    const run = this.active.get(runId);
    if (!run) return null;
    for (const event of run.events) listener(event);
    run.listeners.add(listener);
    return () => run.listeners.delete(listener);
  }

  /** Called when a review ends: from then on the saved trace is used. */
  finish(runId: string): void {
    this.active.delete(runId);
  }
}
