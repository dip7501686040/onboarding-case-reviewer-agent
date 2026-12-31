'use client';

import { useState } from 'react';
import { api } from '../lib/api-client';

/** Corrects a referred case as JSON. The API validates it before saving. */
export function CaseEditor({
  caseId,
  data,
  onSaved,
}: {
  caseId: string;
  data: object;
  onSaved: () => void;
}) {
  const [text, setText] = useState<string>(); // undefined while not editing
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    setError('');
    setSaving(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text!);
      } catch {
        throw new Error('This is not valid JSON. Check the commas and quotes.');
      }
      await api.updateCase(caseId, parsed);
      setText(undefined);
      setMessage('Saved. Start a new review to check the corrected data.');
      onSaved();
    } catch (caught) {
      setError((caught as Error).message);
    }
    setSaving(false);
  }

  if (text === undefined) {
    return (
      <section className="card space-y-2">
        <p className="text-sm">This case was referred back. Correct the data, then review it again.</p>
        <button
          className="button"
          onClick={() => {
            setMessage('');
            setError('');
            setText(JSON.stringify(data, null, 2));
          }}
        >
          Edit JSON
        </button>
        {message && <p className="text-sm text-green-700">{message}</p>}
      </section>
    );
  }

  return (
    <section className="card space-y-3">
      <p className="text-sm text-slate-500">Risk indicators cannot be changed.</p>
      <textarea
        className="field h-96 font-mono text-xs"
        aria-label="Case data as JSON"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex gap-3">
        <button className="button" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button className="button" onClick={() => setText(undefined)} disabled={saving}>
          Cancel
        </button>
      </div>
      {error && <p className="whitespace-pre-line text-sm text-red-700">{error}</p>}
    </section>
  );
}
