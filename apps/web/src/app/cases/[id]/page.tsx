'use client';

import type { AutonomyMode } from '@ocr/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AutonomyToggle } from '../../../components/AutonomyToggle';
import { BackLink } from '../../../components/BackLink';
import { Badge } from '../../../components/Badge';
import { CaseDetails } from '../../../components/CaseDetails';
import { CaseEditor } from '../../../components/CaseEditor';
import { api, type ListedCase, type RunSummary } from '../../../lib/api-client';

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<ListedCase & { runs: RunSummary[] }>();
  const [mode, setMode] = useState<AutonomyMode>('APPROVAL_REQUIRED');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [version, setVersion] = useState(0); // bumped after an edit to reload

  useEffect(() => {
    api.getCase(id).then(setData, (e: Error) => setError(e.message));
  }, [id, version]);

  async function start() {
    setError('');
    setStarting(true);
    try {
      const { runId } = await api.startRun(id, mode);
      router.push(`/runs/${runId}`);
    } catch (caught) {
      setError((caught as Error).message);
      setStarting(false);
    }
  }

  const back = <BackLink href="/" label="Back to cases" />;
  if (!data) {
    return (
      <>
        <div>{back}</div>
        <p className="text-sm text-slate-500">{error || 'Loading…'}</p>
      </>
    );
  }

  // What the API accepts back: the case without the fields it controls.
  const { id: _id, createdAt: _createdAt, status: _status, runs: _runs, ...editable } = data;

  return (
    <>
      <div>{back}</div>
      <h1 className="flex items-center gap-3 text-xl font-semibold">
        {data.profile.fullName} <Badge value={data.status} />
      </h1>

      {['NEW', 'REFERRED', 'REVIEW_FAILED'].includes(data.status) && (
        <section className="card space-y-3">
          <AutonomyToggle mode={mode} onChange={setMode} />
          <button className="button" onClick={start} disabled={starting}>
            {starting ? 'Starting…' : 'Start review'}
          </button>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </section>
      )}

      {data.status === 'REFERRED' && (
        <CaseEditor caseId={id} data={editable} onSaved={() => setVersion((v) => v + 1)} />
      )}

      {data.runs.length > 0 && (
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold">Past reviews</h2>
          <ul className="divide-y divide-slate-200 text-sm">
            {data.runs.map((run) => (
              <li key={run.id} className="py-2">
                <Link href={`/runs/${run.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 hover:underline">
                  <span>{new Date(run.startedAt).toLocaleString()}</span>
                  <Badge value={run.status} />
                  {run.decision && (
                    <span>
                      Recommended <Badge value={run.decision} />
                    </span>
                  )}
                  <span>
                    Final outcome{' '}
                    {run.finalAction ? (
                      <>
                        <Badge value={run.finalAction.type} />{' '}
                        by {run.reviewer ?? 'the autonomy policy'}
                      </>
                    ) : (
                      <span className="text-slate-500">no action yet</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CaseDetails data={data} />
    </>
  );
}
