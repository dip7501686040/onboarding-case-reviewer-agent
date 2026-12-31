// The decision rules, as LangChain tools. Code makes the decision, never the model.
import { tool } from '@langchain/core/tools';
import {
  AgentResultSchema,
  FindingSchema,
  type AgentName,
  type AgentResult,
  type Decision,
  type Finding,
} from '@ocr/contracts';
import { z } from 'zod';

/** The agents whose results a recommendation needs. */
export const REQUIRED_AGENTS: AgentName[] = [
  'DOCUMENT_COMPLETENESS',
  'IDENTITY_CONSISTENCY',
  'RISK_INDICATOR',
];

export const collectFindings = tool(
  ({ results }): Finding[] =>
    REQUIRED_AGENTS.flatMap((agent): Finding[] => {
      const result = (results as AgentResult[]).find((r) => r.agent === agent);
      if (!result) {
        return [{ code: 'AGENT_MISSING', severity: 'HIGH', message: 'No result was received.', raisedBy: agent }];
      }
      if (result.status === 'FAILED') {
        return [{ code: 'AGENT_FAILED', severity: 'HIGH', message: 'The checks could not be completed.', evidence: result.error, raisedBy: agent }];
      }
      return result.findings.map((finding) => ({ ...finding, raisedBy: agent }));
    }),
  {
    name: 'collect_findings',
    description: 'All findings from the required agents, including failed or missing agents.',
    schema: z.object({ results: z.array(AgentResultSchema) }),
  },
);

export interface Verdict {
  decision: Decision;
  rule: string; // which rule applied, shown to the reviewer
}

export const applyDecisionRules = tool(
  ({ findings }): Verdict => {
    // Checked in this order: the first rule that matches wins.
    if (findings.some((f) => f.code === 'AGENT_FAILED' || f.code === 'AGENT_MISSING')) {
      return { decision: 'REFER', rule: 'Rule 1: a check did not complete, so no decision can be made.' };
    }
    if (findings.some((f) => f.code === 'SANCTIONS_MATCH')) {
      return { decision: 'REJECT', rule: 'Rule 2: a sanctions match is a hard stop.' };
    }
    if (findings.some((f) => f.severity !== 'LOW')) {
      return { decision: 'REFER', rule: 'Rule 3: a HIGH or MEDIUM finding needs a person to look.' };
    }
    return { decision: 'APPROVE', rule: 'Rule 4: there are no HIGH or MEDIUM findings.' };
  },
  {
    name: 'apply_decision_rules',
    description: 'The recommendation that follows from the findings.',
    schema: z.object({ findings: z.array(FindingSchema) }),
  },
);
