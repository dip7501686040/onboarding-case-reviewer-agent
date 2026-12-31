// One function per step of the Recommendation agent.
import { Annotation } from '@langchain/langgraph';
import {
  RecommendationResultSchema,
  type AgentResult,
  type Finding,
  type RecommendationResult,
} from '@ocr/contracts';
import { z } from 'zod';
import type { LlmProvider } from '../../llm/provider.factory.js';
import { generateStructured } from '../../llm/structured-output.js';
import type { Trace } from '../base-agent.js';
import { applyDecisionRules, collectFindings, type Verdict } from './tools.js';

const AGENT = 'RECOMMENDATION';

/** What the steps pass to each other. It never sees the case, only the agents' results. */
export const RecommendationState = Annotation.Root({
  results: Annotation<AgentResult[]>,
  findings: Annotation<Finding[]>,
  verdict: Annotation<Verdict>,
  rationale: Annotation<string>,
  result: Annotation<RecommendationResult>,
});
type State = typeof RecommendationState.State;

export interface RecommendationAgentDeps {
  llm: LlmProvider;
  trace: Trace;
}

export function recommendationNodes({ llm, trace }: RecommendationAgentDeps) {
  const called = (name: string, output: unknown) =>
    trace({ type: 'TOOL_CALLED', agent: AGENT, message: name, data: { output } });

  return {
    async collectResults({ results }: State) {
      const findings = await collectFindings.invoke({ results });
      called(collectFindings.name, findings.map((f) => f.code));
      return { findings };
    },

    async decide({ findings }: State) {
      const verdict = await applyDecisionRules.invoke({ findings });
      called(applyDecisionRules.name, verdict.decision);
      return { verdict };
    },

    // The decision is already made. The model only explains it.
    async writeRationale({ findings, verdict }: State) {
      const { rationale } = await generateStructured(llm, {
        name: 'recommendation_rationale',
        schema: z.object({ rationale: z.string().min(1) }),
        system:
          'You explain a bank onboarding recommendation to a human reviewer. ' +
          'The recommendation is final: do not change or question it. ' +
          'Use at most three sentences and only the facts you are given.',
        user: [
          `Recommendation: ${verdict.decision}`,
          `Reason: ${verdict.rule}`,
          findings.length
            ? `Findings:\n${findings.map((f) => `- ${f.severity}: ${f.message} (${f.raisedBy})`).join('\n')}`
            : 'Findings: none. All checks passed.',
        ].join('\n'),
      });
      return { rationale };
    },

    validateResult({ results, findings, verdict, rationale }: State) {
      // Only as confident as the least confident agent; zero if one did not complete.
      const confidences = results.map((r) => (r.status === 'COMPLETED' ? r.confidence : 0));
      const complete = !findings.some((f) => f.code === 'AGENT_MISSING');
      const result = RecommendationResultSchema.parse({
        agent: AGENT,
        status: 'COMPLETED',
        decision: verdict.decision,
        summary: verdict.rule,
        rationale,
        confidence: complete && confidences.length ? Math.min(...confidences) : 0,
        findings,
      });
      return { result };
    },
  };
}
