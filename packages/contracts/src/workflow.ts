// A review run: its mode, state, trace, and the decision and action that follow.
import { z } from 'zod';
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
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewer: z.string().trim().min(1),
  comment: z.string().trim().min(1),
  decidedAt: z.iso.datetime(),
});

/**
 * Something that actually happens. It is a separate type from the AI
 * recommendation: only the autonomy policy or a human can create one.
 */
export const FinalActionSchema = z.object({
  type: z.enum(['ONBOARD_CUSTOMER', 'DECLINE_APPLICATION']),
  executedBy: z.enum(['AUTONOMY_POLICY', 'HUMAN']),
  executedAt: z.iso.datetime(),
});

export const WorkflowRunSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  mode: AutonomyModeSchema,
  status: RunStatusSchema,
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
