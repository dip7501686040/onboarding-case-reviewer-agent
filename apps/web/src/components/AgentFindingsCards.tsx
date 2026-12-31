import type { AgentResult } from '@ocr/contracts';
import { Badge } from './Badge';
import { AGENT_TITLES, FindingList } from './FindingList';

const AGENTS = [
  {
    name: 'DOCUMENT_COMPLETENESS',
    purpose: 'Checks that all required documents are provided and still valid.',
  },
  {
    name: 'IDENTITY_CONSISTENCY',
    purpose: 'Checks that the profile, ID and documents show the same person and address.',
  },
  {
    name: 'RISK_INDICATOR',
    purpose: 'Checks sanctions, political exposure, media, country, industry and turnover.',
  },
] as const;

export function AgentFindingsCards({
  results,
  running,
}: {
  results: AgentResult[];
  running: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {AGENTS.map(({ name, purpose }) => {
        const result = results.find((r) => r.agent === name);
        return (
          <section
            key={name}
            className={`card space-y-3 ${result?.status === 'FAILED' ? 'border-red-300 bg-red-50' : ''}`}
          >
            <h3 className="text-sm font-semibold">{AGENT_TITLES[name]} agent</h3>
            <p className="text-sm text-slate-500">{purpose}</p>
            {!result && <p className="text-sm">{running ? 'Working…' : 'No result.'}</p>}
            {result?.status === 'FAILED' && (
              <>
                <Badge value="FAILED" />
                <p className="text-sm">Could not complete after {result.attempts} attempts.</p>
              </>
            )}
            {result?.status === 'COMPLETED' && (
              <>
                {result.agent === 'RISK_INDICATOR' && (
                  <p className="text-sm">
                    Risk level <Badge value={result.riskLevel} />
                  </p>
                )}
                {result.findings.length ? (
                  <FindingList findings={result.findings} />
                ) : (
                  <p className="text-sm">No problems found.</p>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
