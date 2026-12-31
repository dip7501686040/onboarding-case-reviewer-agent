import { readdirSync, readFileSync } from 'node:fs';
import { NewCaseSchema } from '@ocr/contracts';
import { describe, expect, it } from 'vitest';
import { createLlmProvider } from '../src/llm/provider.factory.js';
import type { ReviewStore } from '../src/orchestrator/review-store.js';
import { runReview } from '../src/orchestrator/supervisor.js';

// The files a user can upload from the web app. The file name starts with the expected result.
const folder = new URL('../../../data/upload-samples/', import.meta.url);
const store: ReviewStore = {
  createRun: async () => {},
  updateRun: async () => {},
  saveAgentResult: async () => {},
  addTraceEvent: async () => {},
  audit: async () => {},
};

describe('upload samples', () => {
  it.each(readdirSync(folder))('%s gets the expected recommendation', async (file) => {
    const text = readFileSync(new URL(file, folder), 'utf8').replace(/@days-ago:(\d+)/g, (_, days) =>
      new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10),
    );
    const data = NewCaseSchema.parse(JSON.parse(text));
    const { recommendation } = await runReview(
      { ...data, id: file, createdAt: new Date().toISOString() },
      'APPROVAL_REQUIRED',
      { llm: createLlmProvider({ LLM_PROVIDER: 'mock' }), store },
    );
    expect(recommendation?.decision).toBe(file.split('-')[0]!.toUpperCase());
  });
});
