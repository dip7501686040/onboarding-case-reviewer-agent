import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type MessageEvent,
} from '@nestjs/common';
import { caseStatus, type AutonomyMode, type TraceEvent } from '@ocr/contracts';
import { Observable } from 'rxjs';
import { API_STORE, type ApiStore } from '../common/api-store.js';
import { LLM } from '../common/core.module.js';
import type { LlmProvider } from '../llm/provider.factory.js';
import { createStepLogger } from '../orchestrator/step-logger.js';
import { runReview } from '../orchestrator/supervisor.js';
import { RunEvents } from './run-events.js';

@Injectable()
export class WorkflowsService {
  private readonly logger = new Logger('Workflows');
  private readonly logStep = createStepLogger();
  private readonly busyCases = new Set<string>();

  constructor(
    @Inject(API_STORE) private readonly store: ApiStore,
    @Inject(LLM) private readonly llm: LlmProvider,
    @Inject(RunEvents) private readonly events: RunEvents,
  ) {}

  /** Starts a review and returns its id at once. The review carries on by itself. */
  async start(caseId: string, mode: AutonomyMode): Promise<{ runId: string }> {
    const onboardingCase = await this.store.findCase(caseId);
    if (!onboardingCase) throw new NotFoundException('Case not found');

    const conflict = new ConflictException('A review of this case is already running');
    // Reserved before the next await, so two quick requests cannot both get through.
    if (this.busyCases.has(caseId)) throw conflict;
    this.busyCases.add(caseId);

    const runId = randomUUID();
    try {
      // Also covers a run started elsewhere, for example by `pnpm review`.
      const runs = await this.store.listRuns(caseId);
      if (runs.some((run) => run.status === 'RUNNING')) throw conflict;
      const status = caseStatus(runs);
      if (status === 'APPROVED' || status === 'REJECTED') {
        throw new ConflictException(`This case is already ${status.toLowerCase()}`);
      }
      if (status === 'AWAITING_DECISION') {
        throw new ConflictException('This case is waiting for a decision');
      }

      await new Promise<void>((started, failed) => {
        runReview(onboardingCase, mode, {
          runId,
          onStarted: started,
          llm: this.llm,
          store: this.store.reviewStore,
          onTrace: (event) => {
            this.logStep(event);
            this.events.publish(event);
          },
        })
          .catch((error: Error) => {
            this.logger.error(`Run ${runId.slice(0, 4)} could not be completed or saved`);
            failed(error); // only has an effect if the run never started
          })
          .finally(() => {
            this.busyCases.delete(caseId);
            this.events.finish(runId);
          });
      });
    } catch (error) {
      this.busyCases.delete(caseId);
      throw error;
    }
    return { runId };
  }

  async get(runId: string) {
    const run = await this.store.findRun(runId);
    if (!run) throw new NotFoundException('Run not found');
    return run;
  }

  /** The trace as Server-Sent Events: live while running, from the database afterwards. */
  async stream(runId: string): Promise<Observable<MessageEvent>> {
    await this.get(runId);
    return new Observable<MessageEvent>((subscriber) => {
      const send = (event: TraceEvent) => {
        subscriber.next({ id: String(event.sequence), data: event });
        if (event.type === 'RUN_COMPLETED') subscriber.complete();
      };
      const unsubscribe = this.events.subscribe(runId, send);
      if (unsubscribe) return unsubscribe;

      this.store.listTrace(runId).then(
        (trace) => {
          // Not `send`: a decided run has more events after RUN_COMPLETED.
          for (const event of trace) subscriber.next({ id: String(event.sequence), data: event });
          subscriber.complete();
        },
        (error: Error) => subscriber.error(error),
      );
      return undefined;
    });
  }
}
