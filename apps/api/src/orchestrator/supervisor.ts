// The supervisor runs one review: three agents in parallel, then the recommendation.
// Its route is fixed on purpose: every case needs every check, and it must be auditable.
import { randomUUID } from 'node:crypto';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AgentResult,
  AutonomyMode,
  FinalAction,
  OnboardingCase,
  RecommendationResult,
  RunStatus,
} from '@ocr/contracts';
import { automaticAction } from '../actions/decision-gate.js';
import type { Trace } from '../agents/base-agent.js';
import { runDocumentAgent } from '../agents/doc-completeness/graph.js';
import { runIdentityAgent } from '../agents/identity-consistency/graph.js';
import { runRecommendationAgent } from '../agents/recommendation/graph.js';
import { runRiskAgent } from '../agents/risk-indicator/graph.js';
import type { LlmProvider } from '../llm/provider.factory.js';
import { applyAutonomyPolicy } from './autonomy-policy.js';
import type { ReviewStore } from './review-store.js';
import { TraceEmitter, type TraceListener } from './trace-emitter.js';

export const RUN_TIMEOUT_MS = 5 * 60_000;

const SupervisorState = Annotation.Root({
  onboardingCase: Annotation<OnboardingCase>,
  // Three agents add results in parallel, so the lists are combined.
  results: Annotation<AgentResult[]>({
    reducer: (all, added) => all.concat(added),
    default: () => [],
  }),
  recommendation: Annotation<AgentResult>,
});
type State = typeof SupervisorState.State;

interface GraphDeps {
  llm: LlmProvider;
  trace: Trace;
  save: (result: AgentResult) => Promise<void>;
  retryDelayMs?: number;
}

export function buildSupervisorGraph({ save, ...deps }: GraphDeps) {
  type CaseAgent = (c: OnboardingCase, options: typeof deps) => Promise<AgentResult>;

  // Each node calls one agent's own graph, saves the result and hands it on.
  const agentNode =
    (run: CaseAgent) =>
    async ({ onboardingCase }: State) => {
      const result = await run(onboardingCase, deps);
      await save(result);
      return { results: [result] };
    };

  return new StateGraph(SupervisorState)
    .addNode('document_agent', agentNode(runDocumentAgent))
    .addNode('identity_agent', agentNode(runIdentityAgent))
    .addNode('risk_agent', agentNode(runRiskAgent))
    .addNode('recommendation_agent', async ({ results }: State) => {
      const recommendation = await runRecommendationAgent(results, deps);
      await save(recommendation);
      return { recommendation };
    })
    .addEdge(START, 'document_agent')
    .addEdge(START, 'identity_agent')
    .addEdge(START, 'risk_agent')
    // The hand-off: the recommendation starts only when all three have finished.
    .addEdge(['document_agent', 'identity_agent', 'risk_agent'], 'recommendation_agent')
    .addEdge('recommendation_agent', END)
    .compile();
}

export interface ReviewOptions {
  llm: LlmProvider;
  store: ReviewStore;
  onTrace?: TraceListener;
  runTimeoutMs?: number;
  retryDelayMs?: number;
  runId?: string;
  /** Called once the run is saved, so a caller can hand out its id. */
  onStarted?: () => void;
}

export interface ReviewOutcome {
  runId: string;
  status: RunStatus;
  recommendation: RecommendationResult | null;
  finalAction: FinalAction | null;
  failureReason?: string;
}

export async function runReview(
  onboardingCase: OnboardingCase,
  mode: AutonomyMode,
  {
    llm,
    store,
    onTrace,
    runTimeoutMs = RUN_TIMEOUT_MS,
    retryDelayMs,
    runId = randomUUID(),
    onStarted,
  }: ReviewOptions,
): Promise<ReviewOutcome> {
  const caseId = onboardingCase.id;
  await store.createRun(runId, caseId, mode, onboardingCase);
  onStarted?.();

  const emitter = new TraceEmitter(runId, (event) => store.addTraceEvent(event), onTrace);
  emitter.emit({ type: 'RUN_STARTED', message: `Review started in mode ${mode}` });
  await store.audit({ actor: 'supervisor', action: 'RUN_STARTED', caseId, runId, details: { mode } });

  let closed = false;
  const graph = buildSupervisorGraph({
    llm,
    retryDelayMs,
    trace: emitter.emit,
    save: async (result) => {
      if (!closed) await store.saveAgentResult(runId, result);
    },
  });

  let recommendation: RecommendationResult | null = null;
  let failureReason: string | undefined;
  let results: AgentResult[] = [];
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`The run exceeded its time limit of ${runTimeoutMs} ms`));
      }, runTimeoutMs);
    });
    const state = await Promise.race([
      graph.invoke({ onboardingCase }, { signal: controller.signal }),
      timedOut,
    ]);
    results = state.results;
    const final = state.recommendation;
    if (final.status === 'COMPLETED' && final.agent === 'RECOMMENDATION') recommendation = final;
    else failureReason = final.status === 'FAILED' ? final.error : 'No recommendation was produced';
    await emitter.flush();
  } catch (error) {
    recommendation = null;
    failureReason = (error as Error).message;
  } finally {
    clearTimeout(timer);
    closed = true;
  }

  // The recommendation is advice. The policy decides whether a human must act on it.
  const policy = recommendation
    ? applyAutonomyPolicy(mode, onboardingCase, results, recommendation)
    : null;
  if (policy) {
    emitter.emit({
      type: 'POLICY_APPLIED',
      message: policy.humanReview
        ? `Human review needed: ${policy.reason}`
        : `No human review needed: ${policy.reason}`,
    });
  }
  const finalAction = policy && !policy.humanReview ? automaticAction(policy) : null;

  const status: RunStatus = failureReason
    ? 'FAILED'
    : finalAction
      ? 'COMPLETED'
      : 'PENDING_HUMAN_REVIEW';
  await store.updateRun(runId, {
    status,
    recommendation,
    finalAction,
    finishedAt: status === 'PENDING_HUMAN_REVIEW' ? null : new Date().toISOString(),
  });
  if (finalAction) {
    emitter.emit({ type: 'ACTION_EXECUTED', message: `Recorded action ${finalAction.type}` });
  }
  emitter.emit({
    type: 'RUN_COMPLETED',
    message: failureReason
      ? `Run failed: ${failureReason}`
      : finalAction
        ? 'Completed automatically'
        : 'Waiting for human review',
  });
  emitter.close();
  // The outcome is already saved, so a trace problem here must not hide it.
  await emitter.flush().catch((error: Error) => console.error(error.message));
  await store.audit({
    actor: 'supervisor',
    action: failureReason ? 'RUN_FAILED' : 'RECOMMENDATION_MADE',
    caseId,
    runId,
    details: failureReason ? { reason: failureReason } : { decision: recommendation?.decision },
  });
  if (finalAction) {
    await store.audit({
      actor: finalAction.executedBy,
      action: 'ACTION_EXECUTED',
      caseId,
      runId,
      details: { action: finalAction.type },
    });
  }

  return { runId, status, recommendation, finalAction, failureReason };
}
