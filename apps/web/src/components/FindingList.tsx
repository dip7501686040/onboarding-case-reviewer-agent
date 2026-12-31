import type { AgentName, Finding } from '@ocr/contracts';

export const AGENT_TITLES: Record<AgentName, string> = {
  DOCUMENT_COMPLETENESS: 'Document Completeness',
  IDENTITY_CONSISTENCY: 'Identity Consistency',
  RISK_INDICATOR: 'Risk Indicator',
  RECOMMENDATION: 'Recommendation',
};

/** Each finding once, followed by the values that were compared. */
export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className="space-y-3 text-sm">
      {findings.map((finding, i) => (
        <li key={`${finding.code}-${i}`} className="space-y-1">
          <p className="font-medium">{finding.message}</p>
          {finding.raisedBy && (
            <p className="text-xs text-slate-500">({AGENT_TITLES[finding.raisedBy]})</p>
          )}
          {finding.details?.map((detail, j) => (
            <div key={j} className="text-xs">
              <p className="text-slate-500">{detail.label}:</p>
              <p className="whitespace-pre-line break-words">{detail.value}</p>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}
