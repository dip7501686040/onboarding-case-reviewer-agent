'use client';

import type { AutonomyMode, OnboardingCase } from '@ocr/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AutonomyToggle } from '../../../components/AutonomyToggle';
import { Badge } from '../../../components/Badge';
import { api, type RunSummary } from '../../../lib/api-client';

function Details({ title, values }: { title: string; values: object }) {
  return (
    <section className="card">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {Object.entries(values).map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-slate-500">{key}</dt>
            <dd className="break-words">{String(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<OnboardingCase & { runs: RunSummary[] }>();
  const [mode, setMode] = useState<AutonomyMode>('APPROVAL_REQUIRED');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    api.getCase(id).then(setData, (e: Error) => setError(e.message));
  }, [id]);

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

  if (!data) return <p className="text-sm text-slate-500">{error || 'Loading…'}</p>;

  return (
    <>
      <h1 className="text-xl font-semibold">{data.profile.fullName}</h1>

      <section className="card space-y-3">
        <AutonomyToggle mode={mode} onChange={setMode} />
        <button className="button" onClick={start} disabled={starting}>
          {starting ? 'Starting…' : 'Start review'}
        </button>
        {error && <p className="text-sm text-red-700">{error}</p>}
      </section>

      {data.runs.length > 0 && (
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold">Past reviews</h2>
          <ul className="space-y-1 text-sm">
            {data.runs.map((run) => (
              <li key={run.id}>
                <Link href={`/runs/${run.id}`} className="flex flex-wrap gap-2 hover:underline">
                  <span>{new Date(run.startedAt).toLocaleString()}</span>
                  <Badge value={run.status} />
                  {run.decision && <Badge value={run.decision} />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Details title="Customer profile" values={data.profile} />
        <Details title="Identity" values={data.identity} />
        <Details title="Address" values={data.address} />
        <Details title="Employment or company" values={data.employment} />
        <Details title="Risk indicators" values={data.riskIndicators} />
        <section className="card">
          <h2 className="mb-2 text-sm font-semibold">Supporting documents</h2>
          <ul className="space-y-1 text-sm">
            {data.documents.map((d, i) => (
              <li key={i}>
                <span className="font-medium">{d.type.replaceAll('_', ' ')}</span>{' '}
                <span className="text-slate-500">
                  {d.fileName}
                  {d.issueDate && `, issued ${d.issueDate}`}
                  {d.expiryDate && `, expires ${d.expiryDate}`}
                </span>
              </li>
            ))}
            {data.documents.length === 0 && <li className="text-slate-500">None provided.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
