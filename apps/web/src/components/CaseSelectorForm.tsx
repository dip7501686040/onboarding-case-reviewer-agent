'use client';

// Create a case: edit the template, or load a .json file into the editor first.
import { useRouter } from 'next/navigation';
import { useState, type ChangeEvent } from 'react';
import { api } from '../lib/api-client';
import { caseTemplate, fillDates } from '../lib/case-template';

export function CaseSelectorForm() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    setFileName(file.name);
    setText(fillDates(await file.text()));
    setError('');
  }

  async function create() {
    setError('');
    setSaving(true);
    try {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error('This is not valid JSON');
      }
      const created = await api.createCase(data);
      router.push(`/cases/${created.id}`);
    } catch (caught) {
      setError((caught as Error).message);
      setSaving(false);
    }
  }

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">New case</h2>
      <p className="text-sm text-slate-500">Use synthetic data only.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="button"
          onClick={() => {
            setText(caseTemplate());
            setFileName('');
          }}
        >
          Start from template
        </button>
        <span className="text-sm text-slate-500">or</span>
        <label className="button-secondary">
          Choose JSON file
          <input
            type="file"
            className="sr-only"
            accept=".json,application/json"
            onChange={upload}
          />
        </label>
        <span className="text-sm text-slate-500">{fileName || 'No file chosen'}</span>
      </div>
      {text && (
        <>
          <textarea
            className="field h-80 font-mono text-xs"
            aria-label="Case JSON"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="button" onClick={create} disabled={saving}>
            {saving ? 'Creating…' : 'Create case'}
          </button>
        </>
      )}
      {error && <p className="whitespace-pre-line text-sm text-red-700">{error}</p>}
    </section>
  );
}
