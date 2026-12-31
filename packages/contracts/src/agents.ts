// What each agent returns. Agent output is validated against these before it is used.
import { z } from 'zod';
import { DocumentTypeSchema } from './case.js';

export const AgentNameSchema = z.enum([
  'DOCUMENT_COMPLETENESS',
  'IDENTITY_CONSISTENCY',
  'RISK_INDICATOR',
  'RECOMMENDATION',
]);

export const SeveritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);

export const DecisionSchema = z.enum(['APPROVE', 'REJECT', 'REFER']);

/** A value that supports a finding, such as { label: 'Document address', value: '...' }. */
export const DetailSchema = z.object({ label: z.string(), value: z.string() });

/** One thing an agent noticed, with the values it compared. */
export const FindingSchema = z.object({
  code: z.string().min(1), // stable identifier, e.g. ID_EXPIRED
  severity: SeveritySchema,
  message: z.string().min(1),
  details: z.array(DetailSchema).optional(),
  raisedBy: AgentNameSchema.optional(), // set when findings are combined
});

// Fields every successful agent result has.
const completed = {
  status: z.literal('COMPLETED'),
  summary: z.string().min(1),
  confidence: z.number().min(0).max(1),
  findings: z.array(FindingSchema),
};

export const DocumentResultSchema = z.object({
  ...completed,
  agent: z.literal('DOCUMENT_COMPLETENESS'),
  missingDocuments: z.array(DocumentTypeSchema),
  expiredDocuments: z.array(DocumentTypeSchema),
});

export const IdentityResultSchema = z.object({
  ...completed,
  agent: z.literal('IDENTITY_CONSISTENCY'),
  nameMatches: z.boolean(),
  dateOfBirthMatches: z.boolean(),
  addressMatches: z.boolean(),
});

export const RiskResultSchema = z.object({
  ...completed,
  agent: z.literal('RISK_INDICATOR'),
  riskLevel: SeveritySchema,
});

export const RecommendationResultSchema = z.object({
  ...completed,
  agent: z.literal('RECOMMENDATION'),
  decision: DecisionSchema,
  rationale: z.string().min(1),
});

/** An agent that still failed after all retries. */
export const FailedResultSchema = z.object({
  status: z.literal('FAILED'),
  agent: AgentNameSchema,
  error: z.string().min(1),
  attempts: z.number().int().positive(),
});

export const AgentResultSchema = z.union([
  DocumentResultSchema,
  IdentityResultSchema,
  RiskResultSchema,
  RecommendationResultSchema,
  FailedResultSchema,
]);

export type AgentName = z.infer<typeof AgentNameSchema>;
export type Severity = z.infer<typeof SeveritySchema>;
export type Decision = z.infer<typeof DecisionSchema>;
export type Finding = z.infer<typeof FindingSchema>;
export type Detail = z.infer<typeof DetailSchema>;
export type DocumentResult = z.infer<typeof DocumentResultSchema>;
export type IdentityResult = z.infer<typeof IdentityResultSchema>;
export type RiskResult = z.infer<typeof RiskResultSchema>;
export type RecommendationResult = z.infer<typeof RecommendationResultSchema>;
export type FailedResult = z.infer<typeof FailedResultSchema>;
export type AgentResult = z.infer<typeof AgentResultSchema>;
