// One function per step of the Document Completeness agent.
import { Annotation } from '@langchain/langgraph';
import {
  DocumentResultSchema,
  type DocumentResult,
  type DocumentType,
  type Finding,
  type OnboardingCase,
} from '@ocr/contracts';
import type { LlmProvider } from '../../llm/provider.factory.js';
import type { Trace } from '../base-agent.js';
import { summariseFindings } from '../summary.js';
import {
  checkProofOfAddressAge,
  findExpiredDocuments,
  findMissingDocuments,
  getRequiredDocuments,
  PROOF_OF_ADDRESS_MAX_AGE_MONTHS,
} from './tools.js';

const AGENT = 'DOCUMENT_COMPLETENESS';

/** What the steps pass to each other. */
export const DocumentState = Annotation.Root({
  onboardingCase: Annotation<OnboardingCase>,
  reviewDate: Annotation<string>,
  required: Annotation<DocumentType[]>,
  missing: Annotation<DocumentType[]>,
  expired: Annotation<DocumentType[]>,
  findings: Annotation<Finding[]>,
  summary: Annotation<string>,
  result: Annotation<DocumentResult>,
});
type State = typeof DocumentState.State;

export interface DocumentAgentDeps {
  llm: LlmProvider;
  trace: Trace;
}

const label = (type: DocumentType) => type.replaceAll('_', ' ').toLowerCase();

export function documentNodes({ llm, trace }: DocumentAgentDeps) {
  const called = (tool: { name: string }, output: unknown) =>
    trace({ type: 'TOOL_CALLED', agent: AGENT, message: tool.name, data: { output } });

  return {
    async loadRequirements({ onboardingCase }: State) {
      const required = await getRequiredDocuments.invoke({
        employmentType: onboardingCase.employment.type,
      });
      called(getRequiredDocuments, required);
      return { required };
    },

    async checkDocuments({ onboardingCase, required, reviewDate }: State) {
      const provided = onboardingCase.documents;
      const missing = await findMissingDocuments.invoke({ required, provided });
      called(findMissingDocuments, missing);
      const expired = await findExpiredDocuments.invoke({
        provided,
        idExpiryDate: onboardingCase.identity.expiryDate,
        reviewDate,
      });
      called(findExpiredDocuments, expired);
      const addressProofRecent = await checkProofOfAddressAge.invoke({ provided, reviewDate });
      called(checkProofOfAddressAge, addressProofRecent);

      const findings: Finding[] = [
        ...missing.map((type): Finding => ({
          code: `MISSING_${type}`,
          severity: type === 'ID_DOCUMENT' ? 'HIGH' : 'MEDIUM',
          message: `Required document is missing: ${label(type)}.`,
        })),
        ...expired.map((type): Finding => {
          const dates = provided.filter((d) => d.type === type).flatMap((d) => d.expiryDate ?? []);
          if (type === 'ID_DOCUMENT') dates.push(onboardingCase.identity.expiryDate);
          return {
            code: `EXPIRED_${type}`,
            severity: 'HIGH',
            message: `Document has expired: ${label(type)}.`,
            details: [{ label: 'Expiry date', value: [...new Set(dates)].join(', ') }],
          };
        }),
      ];
      if (!addressProofRecent) {
        findings.push({
          code: 'OUTDATED_PROOF_OF_ADDRESS',
          severity: 'MEDIUM',
          message: `Proof of address is not dated within ${PROOF_OF_ADDRESS_MAX_AGE_MONTHS} months.`,
          details: provided
            .filter((d) => d.type === 'PROOF_OF_ADDRESS')
            .map((d) => ({ label: 'Issue date', value: d.issueDate ?? 'not given' })),
        });
      }
      return { missing, expired, findings };
    },

    async writeSummary({ findings }: State) {
      return {
        summary: await summariseFindings(llm, 'document_summary', 'document checks', findings),
      };
    },

    async validateResult({ findings, missing, expired, summary }: State) {
      const result = DocumentResultSchema.parse({
        agent: AGENT,
        status: 'COMPLETED',
        summary,
        confidence: 1, // the findings come from rules, not from the model
        findings,
        missingDocuments: missing,
        expiredDocuments: expired,
      });
      return { result };
    },
  };
}
