// One function per step of the Risk Indicator agent.
import { Annotation } from '@langchain/langgraph';
import {
  RiskResultSchema,
  type Finding,
  type OnboardingCase,
  type RiskResult,
  type Severity,
} from '@ocr/contracts';
import type { LlmProvider } from '../../llm/provider.factory.js';
import type { Trace } from '../base-agent.js';
import { summariseFindings } from '../summary.js';
import { checkGeographyAndIndustry, checkTurnover, rateRisk, screenIndicators } from './tools.js';

const AGENT = 'RISK_INDICATOR';

/** What the steps pass to each other. */
export const RiskState = Annotation.Root({
  onboardingCase: Annotation<OnboardingCase>,
  industry: Annotation<string | undefined>,
  annualIncome: Annotation<number>,
  // Three parallel steps write findings, so LangGraph needs to know how to combine them.
  findings: Annotation<Finding[]>({
    reducer: (all, added) => all.concat(added),
    default: () => [],
  }),
  riskLevel: Annotation<Severity>,
  summary: Annotation<string>,
  result: Annotation<RiskResult>,
});
type State = typeof RiskState.State;

export interface RiskAgentDeps {
  llm: LlmProvider;
  trace: Trace;
}

export function riskNodes({ llm, trace }: RiskAgentDeps) {
  const called = (name: string, output: unknown) =>
    trace({ type: 'TOOL_CALLED', agent: AGENT, message: name, data: { output } });
  const codes = (findings: Finding[]) => findings.map((f) => f.code);

  return {
    loadProfile({ onboardingCase }: State) {
      const { employment } = onboardingCase;
      return {
        industry: employment.type === 'BUSINESS_OWNER' ? employment.industry : undefined,
        annualIncome: employment.annualIncome,
      };
    },

    async screening({ onboardingCase }: State) {
      const { sanctionsMatch, politicallyExposed, adverseMedia } = onboardingCase.riskIndicators;
      const findings = await screenIndicators.invoke({
        sanctionsMatch,
        politicallyExposed,
        adverseMedia,
      });
      called(screenIndicators.name, codes(findings));
      return { findings };
    },

    async geographyAndIndustry({ onboardingCase, industry }: State) {
      const findings = await checkGeographyAndIndustry.invoke({
        highRiskCountry: onboardingCase.riskIndicators.highRiskCountry,
        industry,
      });
      called(checkGeographyAndIndustry.name, codes(findings));
      return { findings };
    },

    async money({ onboardingCase, annualIncome }: State) {
      const findings = await checkTurnover.invoke({
        expectedMonthlyTurnover: onboardingCase.riskIndicators.expectedMonthlyTurnover,
        annualIncome,
      });
      called(checkTurnover.name, codes(findings));
      return { findings };
    },

    async setRiskLevel({ findings }: State) {
      const riskLevel = await rateRisk.invoke({ findings });
      called(rateRisk.name, riskLevel);
      return { riskLevel };
    },

    async writeSummary({ findings }: State) {
      return { summary: await summariseFindings(llm, 'risk_summary', 'risk checks', findings) };
    },

    validateResult({ findings, riskLevel, summary }: State) {
      const result = RiskResultSchema.parse({
        agent: AGENT,
        status: 'COMPLETED',
        summary,
        confidence: 1, // the findings and level come from rules, not from the model
        findings,
        riskLevel,
      });
      return { result };
    },
  };
}
