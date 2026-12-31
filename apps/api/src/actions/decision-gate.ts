// The only code that creates an action. A recommendation on its own never does anything.
// Actions are simulated: they are recorded, and no real banking system is called.
import {
  allowedDecisions,
  HumanDecisionSchema,
  type FinalAction,
  type HumanDecision,
  type OnboardingCase,
  type WorkflowRun,
} from '@ocr/contracts';
import type { AuditEntry } from '../db/repositories/audit.repo.js';
import type { PolicyOutcome } from '../orchestrator/autonomy-policy.js';

const action = (
  type: FinalAction['type'],
  executedBy: FinalAction['executedBy'],
): FinalAction => ({ type, executedBy, executedAt: new Date().toISOString() });

/** The only automatic action is onboarding, and only when the policy asks for no human. */
export function automaticAction(outcome: PolicyOutcome): FinalAction {
  if (outcome.humanReview) throw new DecisionError('This run needs a human decision');
  return action('ONBOARD_CUSTOMER', 'AUTONOMY_POLICY');
}

export class DecisionError extends Error {
  constructor(
    message: string,
    readonly kind: 'invalid' | 'not_found' | 'conflict' = 'conflict',
  ) {
    super(message);
  }
}

export interface GateStore {
  findRun(runId: string): Promise<WorkflowRun | null>;
  findCase(caseId: string): Promise<OnboardingCase | null>;
  /** Returns false if the run is no longer waiting, so a run is decided only once. */
  completePendingRun(
    runId: string,
    humanDecision: HumanDecision,
    finalAction: FinalAction,
  ): Promise<boolean>;
  appendTrace(runId: string, type: 'HUMAN_DECIDED' | 'ACTION_EXECUTED', message: string): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
}

export interface DecisionInput {
  runId: string;
  decision: string;
  reviewer: string;
  comment: string;
}

export async function decideByHuman(
  store: GateStore,
  { runId, decision, reviewer, comment }: DecisionInput,
): Promise<FinalAction> {
  const parsed = HumanDecisionSchema.safeParse({
    decision,
    reviewer,
    comment,
    decidedAt: new Date().toISOString(),
  });
  if (!parsed.success) {
    throw new DecisionError(
      'A decision of APPROVE, REFER or REJECT, a reviewer and a comment are required',
      'invalid',
    );
  }
  const human = parsed.data;

  const run = await store.findRun(runId);
  if (!run) throw new DecisionError('Run not found', 'not_found');
  if (run.status !== 'PENDING_HUMAN_REVIEW') {
    throw new DecisionError(`This run is not waiting for a decision (status ${run.status})`);
  }
  const onboardingCase = await store.findCase(run.caseId);
  if (!onboardingCase) throw new DecisionError('Case not found', 'not_found');
  // Read from the case, so it still applies if the risk agent failed.
  if (human.decision === 'APPROVE' && onboardingCase.riskIndicators.sanctionsMatch) {
    throw new DecisionError('A case with a sanctions match cannot be approved');
  }

  const allowed = allowedDecisions(run.recommendation?.decision);
  if (!allowed.includes(human.decision)) {
    throw new DecisionError(`Only ${allowed.join(' or ')} is possible for this recommendation`);
  }

  const actions = {
    APPROVE: 'ONBOARD_CUSTOMER',
    REFER: 'RETURN_FOR_CORRECTION',
    REJECT: 'DECLINE_APPLICATION',
  } as const;
  const finalAction = action(actions[human.decision], 'HUMAN');
  if (!(await store.completePendingRun(runId, human, finalAction))) {
    throw new DecisionError('This run has already been decided');
  }
  // The reviewer's name and comment go to the audit log, not to the trace or terminal.
  await store.appendTrace(runId, 'HUMAN_DECIDED', `Reviewer decided ${human.decision}`);
  await store.appendTrace(runId, 'ACTION_EXECUTED', `Recorded action ${finalAction.type}`);
  await store.audit({
    actor: human.reviewer,
    action: 'ACTION_EXECUTED',
    caseId: run.caseId,
    runId,
    details: {
      decision: human.decision,
      comment: human.comment,
      recommended: run.recommendation?.decision ?? null,
      action: finalAction.type,
    },
  });
  return finalAction;
}
