// The Risk Indicator agent. Goal: how risky is this applicant, and why?
import { END, START, StateGraph } from '@langchain/langgraph';
import {
  RiskResultSchema,
  type FailedResult,
  type OnboardingCase,
  type RiskResult,
} from '@ocr/contracts';
import { runAgent } from '../base-agent.js';
import { riskNodes, RiskState, type RiskAgentDeps } from './nodes.js';

const CHECKS = ['screening', 'geography_and_industry', 'money'] as const;

export function buildRiskGraph(deps: RiskAgentDeps) {
  const nodes = riskNodes(deps);
  return (
    new StateGraph(RiskState)
      .addNode('load_profile', nodes.loadProfile)
      .addNode('screening', nodes.screening)
      .addNode('geography_and_industry', nodes.geographyAndIndustry)
      .addNode('money', nodes.money)
      .addNode('set_risk_level', nodes.setRiskLevel)
      .addNode('write_summary', nodes.writeSummary)
      .addNode('validate_result', nodes.validateResult)
      .addEdge(START, 'load_profile')
      // Fan out: the three checks run in parallel.
      .addEdge('load_profile', 'screening')
      .addEdge('load_profile', 'geography_and_industry')
      .addEdge('load_profile', 'money')
      // Fan in: a list of sources means "wait for all of them".
      .addEdge([...CHECKS], 'set_risk_level')
      .addEdge('set_risk_level', 'write_summary')
      .addEdge('write_summary', 'validate_result')
      .addEdge('validate_result', END)
      .compile()
  );
}

export interface RiskAgentOptions extends RiskAgentDeps {
  retryDelayMs?: number;
}

export function runRiskAgent(
  onboardingCase: OnboardingCase,
  { retryDelayMs, ...deps }: RiskAgentOptions,
): Promise<RiskResult | FailedResult> {
  const graph = buildRiskGraph(deps);
  return runAgent({
    agent: 'RISK_INDICATOR',
    schema: RiskResultSchema,
    trace: deps.trace,
    retryDelayMs,
    attempt: async () => (await graph.invoke({ onboardingCase })).result,
  });
}
