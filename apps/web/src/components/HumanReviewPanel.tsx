'use client';

import { useState } from 'react';
import { api } from '../lib/api-client';

export function HumanReviewPanel({
  runId,
  sanctionsMatch,
  onDecided,
}: {
  runId: string;
  sanctionsMatch: boolean;
  onDecided: () => void;
}) {
  const [reviewer, setReviewer] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const incomplete = !reviewer.trim() || !comment.trim() || saving;

  async function decide(decision: 'APPROVE' | 'REJECT') {
    setError('');
    setSaving(true);
    try {
      await api.decide(runId, decision, reviewer, comment);
      onDecided();
    } catch (caught) {
      setError((caught as Error).message);
    }
    setSaving(false);
  }

  return (
    <section className="card space-y-3 border-amber-300">
      <h2 className="font-semibold">Human review</h2>
      <input
        className="field"
        placeholder="Your name"
        aria-label="Your name"
        value={reviewer}
        onChange={(e) => setReviewer(e.target.value)}
      />
      <textarea
        className="field"
        placeholder="Why are you deciding this way?"
        aria-label="Comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <div className="flex gap-3">
        <button
          className="button"
          disabled={incomplete || sanctionsMatch}
          onClick={() => decide('APPROVE')}
        >
          Approve
        </button>
        <button className="button" disabled={incomplete} onClick={() => decide('REJECT')}>
          Reject
        </button>
      </div>
      {sanctionsMatch && (
        <p className="text-sm text-red-700">
          This case has a sanctions match, so it cannot be approved.
        </p>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
