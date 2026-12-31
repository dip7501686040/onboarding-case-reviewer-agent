import type { AgentResult, Finding } from '@ocr/contracts';
import { Badge } from './Badge';

const AGENTS = [
  { name: 'DOCUMENT_COMPLETENESS', title: 'Document Completeness' },
  { name: 'IDENTITY_CONSISTENCY', title: 'Identity Consistency' },
  { name: 'RISK_INDICATOR', title: 'Risk Indicator' },
] as const;

export function FindingList({ findings }: { findings: Finding[] }) {
  if (findings.length === 0) return <p className="text-sm text-slate-500">No findings.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {findings.map((finding, i) => (
        <li key={`${finding.code}-${i}`}>
          <Badge value={finding.severity} /> {finding.message}
          {finding.raisedBy && (
            <span className="text-slate-400"> ({finding.raisedBy.replaceAll('_', ' ')})</span>
          )}
          {finding.evidence && (
            <span className="block break-words text-xs text-slate-500">{finding.evidence}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AgentFindingsCards({
  results,
  running,
}: {
  results: AgentResult[];
  running: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {AGENTS.map(({ name, title }) => {
        const result = results.find((r) => r.agent === name);
        return (
          <section
            key={name}
            className={`card space-y-2 ${result?.status === 'FAILED' ? 'border-red-300 bg-red-50' : ''}`}
          >
            <h3 className="text-sm font-semibold">{title} agent</h3>
            {!result && (
              <p className="text-sm text-slate-500">{running ? 'Working…' : 'No result.'}</p>
            )}
            {result?.status === 'FAILED' && (
              <>
                <Badge value="FAILED" />
                <p className="break-words text-sm">
                  Could not complete after {result.attempts} attempts.
                </p>
                <p className="break-words text-xs text-slate-500">{result.error}</p>
              </>
            )}
            {result?.status === 'COMPLETED' && (
              <>
                {result.agent === 'RISK_INDICATOR' && (
                  <p className="text-sm">
                    Risk level <Badge value={result.riskLevel} />
                  </p>
                )}
                <p className="text-sm">{result.summary}</p>
                <FindingList findings={result.findings} />
                <p className="text-xs text-slate-400">Confidence {result.confidence}</p>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
