'use client';

import type { OnboardingCase, TraceEvent, WorkflowRun } from '@ocr/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AgentFindingsCards } from '../../../components/AgentFindingsCards';
import { Badge } from '../../../components/Badge';
import { ExecutionTraceView } from '../../../components/ExecutionTraceView';
import { FindingList } from '../../../components/FindingList';
import { HumanReviewPanel } from '../../../components/HumanReviewPanel';
import { nextSteps } from '../../../lib/next-steps';
import { api } from '../../../lib/api-client';

export default function CaseReviewPage() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<WorkflowRun>();
  const [onboardingCase, setOnboardingCase] = useState<OnboardingCase>();
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0); // bumped after a decision to reload

  const running = run?.status === 'RUNNING';

  // The run itself: asked again every second while it is still going.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const load = async () => {
      try {
        const latest = await api.getRun(id);
        if (stopped) return;
        setRun(latest);
        setError('');
        if (latest.status === 'RUNNING') timer = setTimeout(load, 1000);
      } catch (caught) {
        if (!stopped) setError((caught as Error).message);
      }
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, version]);

  // The trace: live while the run is going, replayed from the database afterwards.
  useEffect(() => {
    const source = new EventSource(`/api/runs/${id}/events`);
    source.onmessage = (message) => {
      const event = JSON.parse(message.data as string) as TraceEvent;
      setEvents((all) =>
        all.some((e) => e.sequence === event.sequence)
          ? all
          : [...all, event].sort((a, b) => a.sequence - b.sequence),
      );
    };
    // The server ends the stream when there is no more; do not reconnect.
    source.onerror = () => source.close();
    return () => source.close();
  }, [id, version]);

  useEffect(() => {
    if (run?.caseId) api.getCase(run.caseId).then(setOnboardingCase, () => {});
  }, [run?.caseId]);

  if (!run) return <p className="text-sm text-slate-500">{error || 'Loading…'}</p>;

  const recommendation = run.recommendation;
  const failure = events.find((e) => e.message.startsWith('Run failed'));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">
          Review of{' '}
          {(run.caseSnapshot ?? onboardingCase)?.profile.fullName ?? 'case'}
        </h1>
        <Badge value={run.status} />
        <span className="text-sm text-slate-500">{run.mode.replaceAll('_', ' ')}</span>
        <Link href={`/cases/${run.caseId}`} className="ml-auto text-sm underline">
          Back to case
        </Link>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {run.status === 'FAILED' && (
        <p className="card break-words border-red-300 bg-red-50 text-sm">
          {failure?.message ?? 'This run failed.'} No action was taken. Start a new review from the
          case page.
        </p>
      )}

      {recommendation && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card space-y-2">
            <h2 className="font-semibold">AI recommendation</h2>
            <Badge value={recommendation.decision} />
            <p className="text-sm">
              {recommendation.decision === 'APPROVE'
                ? recommendation.findings.length
                  ? 'The recommendation is to APPROVE. Only minor points were noted:'
                  : 'The recommendation is to APPROVE because all checks passed.'
                : `The recommendation is to ${recommendation.decision} because:`}
            </p>
            {recommendation.decision !== 'APPROVE' &&
              nextSteps(recommendation.findings).map((step) => (
                <p key={step} className="text-sm font-semibold">
                  {step}
                </p>
              ))}
            <FindingList findings={recommendation.findings} />
          </section>
          <section className="card space-y-2">
            <h2 className="font-semibold">Final outcome</h2>
            {run.finalAction ? (
              <>
                <Badge value={run.finalAction.type} />
                <p className="text-sm">
                  By {run.humanDecision?.reviewer ?? 'the autonomy policy'} at{' '}
                  {new Date(run.finalAction.executedAt).toLocaleString()}
                </p>
                {run.humanDecision && (
                  <p className="text-sm text-slate-600">
                    Comment: {run.humanDecision.comment}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">
                No action yet. A recommendation does nothing on its own.
              </p>
            )}
          </section>
        </div>
      )}

      {run.status === 'PENDING_HUMAN_REVIEW' && onboardingCase && (
        <HumanReviewPanel
          runId={run.id}
          recommended={run.recommendation?.decision}
          sanctionsMatch={onboardingCase.riskIndicators.sanctionsMatch}
          onDecided={() => setVersion((v) => v + 1)}
        />
      )}

      <AgentFindingsCards results={run.results} running={running} />
      <ExecutionTraceView events={events} live={running} />
      {run.caseSnapshot && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold">
            Data checked in this review
          </summary>
          <pre className="mt-2 overflow-x-auto text-xs">
            {JSON.stringify(run.caseSnapshot, null, 2)}
          </pre>
        </details>
      )}
    </>
  );
}
