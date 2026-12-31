// Decides whether a person must look at a run. It does not act: see actions/decision-gate.ts.
import type {
  AgentResult,
  AutonomyMode,
  OnboardingCase,
  RecommendationResult,
} from '@ocr/contracts';
import { REQUIRED_AGENTS } from '../agents/recommendation/tools.js';

export interface PolicyOutcome {
  humanReview: boolean;
  reason: string;
}

const human = (reason: string): PolicyOutcome => ({ humanReview: true, reason });

export function applyAutonomyPolicy(
  mode: AutonomyMode,
  onboardingCase: OnboardingCase,
  results: AgentResult[],
  recommendation: RecommendationResult,
): PolicyOutcome {
  if (mode === 'APPROVAL_REQUIRED') return human('this mode always needs approval');
  // Checked against the case itself, so it holds even if an agent missed it.
  if (onboardingCase.riskIndicators.sanctionsMatch) return human('sanctions match');
  if (recommendation.decision !== 'APPROVE') {
    return human(`recommendation is ${recommendation.decision}`);
  }
  const allCompleted = REQUIRED_AGENTS.every((agent) =>
    results.some((r) => r.agent === agent && r.status === 'COMPLETED'),
  );
  if (!allCompleted) return human('not every check completed');
  if (recommendation.findings.length > 0) return human('there are findings');
  return { humanReview: false, reason: 'clean approval with no findings' };
}
