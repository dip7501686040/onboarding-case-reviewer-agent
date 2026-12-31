'use client';

import type { TraceEvent } from '@ocr/contracts';
import { useEffect, useRef } from 'react';

export function ExecutionTraceView({ events, live }: { events: TraceEvent[]; live: boolean }) {
  const list = useRef<HTMLOListElement>(null);

  // While the review is running, keep the newest line in view.
  useEffect(() => {
    if (live) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [events.length, live]);

  return (
    <section className="card">
      <h2 className="mb-2 font-semibold">
        Execution trace {live && <span className="text-sm text-amber-700">● live</span>}
      </h2>
      <ol ref={list} className="max-h-80 space-y-1 overflow-auto font-mono text-xs">
        {events.map((event) => (
          <li key={event.sequence} className="grid grid-cols-[5rem_13rem_1fr] gap-2">
            <span className="text-slate-400">{new Date(event.at).toLocaleTimeString()}</span>
            <span className="text-slate-600">{event.agent ?? 'SUPERVISOR'}</span>
            <span className={event.type.match(/FAILED|RETRIED/) ? 'text-red-700' : ''}>
              {event.type === 'TOOL_CALLED'
                ? `tool ${event.message} → ${JSON.stringify(event.data?.output)}`
                : event.message}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
