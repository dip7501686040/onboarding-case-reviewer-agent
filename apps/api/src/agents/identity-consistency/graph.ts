// The Identity Consistency agent. Goal: same person and same address across all records?
import { END, START, StateGraph } from '@langchain/langgraph';
import {
  IdentityResultSchema,
  type FailedResult,
  type IdentityResult,
  type OnboardingCase,
} from '@ocr/contracts';
import { runAgent } from '../base-agent.js';
import { identityNodes, IdentityState, type IdentityAgentDeps } from './nodes.js';

export function buildIdentityGraph(deps: IdentityAgentDeps) {
  const nodes = identityNodes(deps);
  return (
    new StateGraph(IdentityState)
      .addNode('load_records', nodes.loadRecords)
      .addNode('compare_fields', nodes.compareFields)
      .addNode('judge_names', nodes.judgeNames)
      .addNode('write_summary', nodes.writeSummary)
      .addNode('validate_result', nodes.validateResult)
      .addEdge(START, 'load_records')
      .addEdge('load_records', 'compare_fields')
      // The branch: ask the model only when the rules cannot settle the names.
      .addConditionalEdges(
        'compare_fields',
        (state) => (state.idNameMatches ? 'write_summary' : 'judge_names'),
        ['judge_names', 'write_summary'],
      )
      .addEdge('judge_names', 'write_summary')
      .addEdge('write_summary', 'validate_result')
      .addEdge('validate_result', END)
      .compile()
  );
}

export interface IdentityAgentOptions extends IdentityAgentDeps {
  retryDelayMs?: number;
}

export function runIdentityAgent(
  onboardingCase: OnboardingCase,
  { retryDelayMs, ...deps }: IdentityAgentOptions,
): Promise<IdentityResult | FailedResult> {
  const graph = buildIdentityGraph(deps);
  return runAgent({
    agent: 'IDENTITY_CONSISTENCY',
    schema: IdentityResultSchema,
    trace: deps.trace,
    retryDelayMs,
    attempt: async () => (await graph.invoke({ onboardingCase })).result,
  });
}
