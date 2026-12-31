'use client';

import type { OnboardingCase } from '@ocr/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CaseSelectorForm } from '../components/CaseSelectorForm';
import { api } from '../lib/api-client';

export default function CasesPage() {
  const [cases, setCases] = useState<OnboardingCase[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    api.listCases().then(setCases, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <section className="card">
        <h1 className="mb-2 font-semibold">Onboarding cases</h1>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!cases && !error && <p className="text-sm text-slate-500">Loading…</p>}
        <ul className="divide-y divide-slate-100">
          {cases?.map((c) => (
            <li key={c.id}>
              <Link
                href={`/cases/${c.id}`}
                className="flex justify-between gap-4 py-2 text-sm hover:bg-slate-50"
              >
                <span className="font-medium">{c.profile.fullName}</span>
                <span className="text-slate-500">{c.id.slice(0, 30)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CaseSelectorForm />
    </>
  );
}
