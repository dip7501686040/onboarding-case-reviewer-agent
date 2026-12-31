// Risk rules, as LangChain tools. They are plain rules: no model involved.
import { tool } from '@langchain/core/tools';
import {
  FindingSchema,
  RiskIndicatorsSchema,
  type Finding,
  type Severity,
} from '@ocr/contracts';
import { z } from 'zod';

export const HIGH_RISK_INDUSTRIES = ['money service', 'gambling', 'crypto'];
export const TURNOVER_TO_INCOME_LIMIT = 2;
export const MEDIUM_FINDINGS_FOR_HIGH_RISK = 3;

export const screenIndicators = tool(
  ({ sanctionsMatch, politicallyExposed, adverseMedia }): Finding[] => {
    const findings: Finding[] = [];
    if (sanctionsMatch) {
      findings.push({ code: 'SANCTIONS_MATCH', severity: 'HIGH', message: 'Screening shows a sanctions match.' });
    }
    if (politicallyExposed) {
      findings.push({ code: 'POLITICALLY_EXPOSED', severity: 'MEDIUM', message: 'Applicant is a politically exposed person.' });
    }
    if (adverseMedia) {
      findings.push({ code: 'ADVERSE_MEDIA', severity: 'MEDIUM', message: 'Screening shows adverse media.' });
    }
    return findings;
  },
  {
    name: 'screen_indicators',
    description: 'Findings from the sanctions, PEP and adverse media flags.',
    schema: RiskIndicatorsSchema.pick({
      sanctionsMatch: true,
      politicallyExposed: true,
      adverseMedia: true,
    }),
  },
);

export const checkGeographyAndIndustry = tool(
  ({ highRiskCountry, industry }): Finding[] => {
    const findings: Finding[] = [];
    if (highRiskCountry) {
      findings.push({ code: 'HIGH_RISK_COUNTRY', severity: 'MEDIUM', message: 'Applicant is linked to a high-risk country.' });
    }
    if (industry && HIGH_RISK_INDUSTRIES.some((risky) => industry.toLowerCase().includes(risky))) {
      findings.push({ code: 'HIGH_RISK_INDUSTRY', severity: 'MEDIUM', message: 'The business is in a high-risk industry.', details: [{ label: 'Industry', value: industry }] });
    }
    return findings;
  },
  {
    name: 'check_geography_and_industry',
    description: 'Findings from the country flag and the business industry.',
    schema: z.object({ highRiskCountry: z.boolean(), industry: z.string().optional() }),
  },
);

export const checkTurnover = tool(
  ({ expectedMonthlyTurnover, annualIncome }): Finding[] => {
    const monthlyIncome = annualIncome / 12;
    if (expectedMonthlyTurnover <= monthlyIncome * TURNOVER_TO_INCOME_LIMIT) return [];
    return [
      {
        code: 'TURNOVER_EXCEEDS_INCOME',
        severity: 'MEDIUM',
        message: `Expected monthly turnover is more than ${TURNOVER_TO_INCOME_LIMIT} times monthly income.`,
        details: [
          { label: 'Expected monthly turnover', value: String(expectedMonthlyTurnover) },
          { label: 'Monthly income', value: String(Math.round(monthlyIncome)) },
        ],
      },
    ];
  },
  {
    name: 'check_turnover',
    description: 'Compares expected account turnover with declared income.',
    schema: z.object({ expectedMonthlyTurnover: z.number(), annualIncome: z.number() }),
  },
);

export const rateRisk = tool(
  ({ findings }): Severity => {
    const count = (severity: Severity) => findings.filter((f) => f.severity === severity).length;
    if (count('HIGH') > 0 || count('MEDIUM') >= MEDIUM_FINDINGS_FOR_HIGH_RISK) return 'HIGH';
    return count('MEDIUM') > 0 ? 'MEDIUM' : 'LOW';
  },
  {
    name: 'rate_risk',
    description: 'Overall risk level from the findings.',
    schema: z.object({ findings: z.array(FindingSchema) }),
  },
);
