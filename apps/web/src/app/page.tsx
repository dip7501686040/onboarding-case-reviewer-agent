'use client';

import type { CaseStatus } from '@ocr/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '../components/Badge';
import { CaseSelectorForm } from '../components/CaseSelectorForm';
import { api, type ListedCase } from '../lib/api-client';

const DECIDED: CaseStatus[] = ['APPROVED', 'REFERRED', 'REJECTED'];
const GROUPS = [
  { title: 'To review', has: (s: CaseStatus) => !DECIDED.includes(s) },
  { title: 'Approved', has: (s: CaseStatus) => s === 'APPROVED' },
  { title: 'Referred', has: (s: CaseStatus) => s === 'REFERRED' },
  { title: 'Rejected', has: (s: CaseStatus) => s === 'REJECTED' },
];

export default function CasesPage() {
  const [cases, setCases] = useState<ListedCase[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    api.listCases().then(setCases, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h1 className="font-semibold">Onboarding cases</h1>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!cases && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {cases &&
        GROUPS.map(({ title, has }) => {
          const group = cases.filter((c) => has(c.status));
          return (
            <section key={title} className="card">
              <h2 className="mb-2 text-sm font-semibold">
                {title} ({group.length})
              </h2>
              {group.length === 0 && <p className="text-sm text-slate-500">None.</p>}
              <ul className="divide-y divide-slate-100">
                {group.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/cases/${c.id}`}
                      className="flex items-center justify-between gap-4 py-2 text-sm hover:bg-slate-50"
                    >
                      <span className="font-medium">{c.profile.fullName}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-slate-500">{c.id.slice(0, 30)}</span>
                        <Badge value={c.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      <CaseSelectorForm />
    </>
  );
}
