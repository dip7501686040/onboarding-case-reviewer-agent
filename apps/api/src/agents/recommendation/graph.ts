// The Recommendation agent. Goal: one explained recommendation from the other agents' results.
import { END, START, StateGraph } from '@langchain/langgraph';
import {
  RecommendationResultSchema,
  type AgentResult,
  type FailedResult,
  type RecommendationResult,
} from '@ocr/contracts';
import { runAgent } from '../base-agent.js';
import {
  recommendationNodes,
  RecommendationState,
  type RecommendationAgentDeps,
} from './nodes.js';

export function buildRecommendationGraph(deps: RecommendationAgentDeps) {
  const nodes = recommendationNodes(deps);
  return new StateGraph(RecommendationState)
    .addNode('collect_results', nodes.collectResults)
    .addNode('apply_rules', nodes.decide)
    .addNode('write_rationale', nodes.writeRationale)
    .addNode('validate_result', nodes.validateResult)
    .addEdge(START, 'collect_results')
    .addEdge('collect_results', 'apply_rules')
    .addEdge('apply_rules', 'write_rationale')
    .addEdge('write_rationale', 'validate_result')
    .addEdge('validate_result', END)
    .compile();
}

export interface RecommendationAgentOptions extends RecommendationAgentDeps {
  retryDelayMs?: number;
}

export function runRecommendationAgent(
  results: AgentResult[],
  { retryDelayMs, ...deps }: RecommendationAgentOptions,
): Promise<RecommendationResult | FailedResult> {
  const graph = buildRecommendationGraph(deps);
  return runAgent({
    agent: 'RECOMMENDATION',
    schema: RecommendationResultSchema,
    trace: deps.trace,
    retryDelayMs,
    attempt: async () => (await graph.invoke({ results })).result,
  });
}
