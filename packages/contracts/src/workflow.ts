// A review run: its mode, state, trace, and the decision and action that follow.
import { z } from 'zod';
import { OnboardingCaseSchema } from './case.js';
import { AgentNameSchema, AgentResultSchema, RecommendationResultSchema } from './agents.js';

export const AutonomyModeSchema = z.enum(['APPROVAL_REQUIRED', 'REVIEW_ON_EXCEPTION']);

export const RunStatusSchema = z.enum([
  'RUNNING',
  'PENDING_HUMAN_REVIEW',
  'COMPLETED',
  'FAILED',
]);

/** One line of the execution trace and audit log. */
export const TraceEventSchema = z.object({
  runId: z.string(),
  sequence: z.number().int().nonnegative(),
  at: z.iso.datetime(),
  type: z.enum([
    'RUN_STARTED',
    'AGENT_STARTED',
    'TOOL_CALLED',
    'AGENT_RETRIED',
    'AGENT_COMPLETED',
    'AGENT_FAILED',
    'POLICY_APPLIED',
    'HUMAN_DECIDED',
    'ACTION_EXECUTED',
    'RUN_COMPLETED',
  ]),
  agent: AgentNameSchema.optional(),
  message: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const HumanDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REFER', 'REJECT']),
  reviewer: z.string().trim().min(1),
  comment: z.string().trim().min(1),
  decidedAt: z.iso.datetime(),
});

/**
 * Something that actually happens. It is a separate type from the AI
 * recommendation: only the autonomy policy or a human can create one.
 */
export const FinalActionSchema = z.object({
  type: z.enum(['ONBOARD_CUSTOMER', 'RETURN_FOR_CORRECTION', 'DECLINE_APPLICATION']),
  executedBy: z.enum(['AUTONOMY_POLICY', 'HUMAN']),
  executedAt: z.iso.datetime(),
});

export const WorkflowRunSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  mode: AutonomyModeSchema,
  status: RunStatusSchema,
  // The case as this run checked it. Cases can be corrected later; runs saved earlier have none.
  caseSnapshot: OnboardingCaseSchema.nullish(),
  results: z.array(AgentResultSchema),
  recommendation: RecommendationResultSchema.nullable(),
  humanDecision: HumanDecisionSchema.nullable(),
  finalAction: FinalActionSchema.nullable(),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
});

export type AutonomyMode = z.infer<typeof AutonomyModeSchema>;
export type RunStatus = z.infer<typeof RunStatusSchema>;
export type TraceEvent = z.infer<typeof TraceEventSchema>;
export type HumanDecision = z.infer<typeof HumanDecisionSchema>;
export type FinalAction = z.infer<typeof FinalActionSchema>;
export type WorkflowRun = z.infer<typeof WorkflowRunSchema>;

/** The choices a reviewer gets. Refer and reject are always possible; approve only if recommended. */
export function allowedDecisions(recommended: string | null | undefined): HumanDecision['decision'][] {
  return recommended === 'APPROVE' ? ['APPROVE', 'REFER', 'REJECT'] : ['REFER', 'REJECT'];
}

export type CaseStatus =
  | 'NEW'
  | 'RUNNING'
  | 'AWAITING_DECISION'
  | 'REVIEW_FAILED'
  | 'APPROVED'
  | 'REFERRED'
  | 'REJECTED';

/** Where a case stands, from its runs (newest first). Approved and rejected are final. */
export function caseStatus(
  runs: { status: RunStatus; finalAction: FinalAction | null }[],
): CaseStatus {
  for (const { finalAction } of runs) {
    if (finalAction?.type === 'ONBOARD_CUSTOMER') return 'APPROVED';
    if (finalAction?.type === 'DECLINE_APPLICATION') return 'REJECTED';
  }
  const latest = runs[0];
  if (latest?.status === 'RUNNING') return 'RUNNING';
  if (latest?.status === 'PENDING_HUMAN_REVIEW') return 'AWAITING_DECISION';
  if (latest?.status === 'FAILED') return 'REVIEW_FAILED';
  return latest?.finalAction ? 'REFERRED' : 'NEW';
}
