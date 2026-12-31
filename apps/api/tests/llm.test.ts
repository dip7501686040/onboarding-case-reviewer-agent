import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MockChatModel, type MockBehaviour } from '../src/llm/mock.provider.js';
import { createLlmProvider, type LlmProvider } from '../src/llm/provider.factory.js';
import { generateStructured } from '../src/llm/structured-output.js';

const mock = (behaviour: MockBehaviour): LlmProvider => ({
  name: 'mock',
  modelName: 'mock',
  model: new MockChatModel({ behaviour }),
  timeoutMs: 50,
});

const ask = (llm: LlmProvider) =>
  generateStructured(llm, {
    name: 'connection_check',
    schema: z.object({ status: z.literal('ok'), message: z.string() }),
    system: 'test',
    user: 'test',
  });

describe('provider selection', () => {
  it.each([
    [{ LLM_PROVIDER: 'ollama' }, 'ChatOllama'],
    [{ LLM_PROVIDER: 'anthropic', ANTHROPIC_MODEL: 'm', ANTHROPIC_API_KEY: 'k' }, 'ChatAnthropic'],
    [{ LLM_PROVIDER: 'openai', OPENAI_MODEL: 'm', OPENAI_API_KEY: 'k' }, 'ChatOpenAI'],
    [{ LLM_PROVIDER: 'gemini', GEMINI_MODEL: 'm', GOOGLE_API_KEY: 'k' }, 'ChatGoogle'],
    [{ LLM_PROVIDER: 'mock' }, 'MockChatModel'],
  ])('creates the model for %o', (env, className) => {
    expect(createLlmProvider(env).model.constructor.name).toBe(className);
  });

  it('names the missing setting', () => {
    expect(() => createLlmProvider({ LLM_PROVIDER: 'openai', OPENAI_MODEL: 'm' })).toThrow(
      'OPENAI_API_KEY',
    );
  });

  it('rejects an unknown provider', () => {
    expect(() => createLlmProvider({ LLM_PROVIDER: 'other' })).toThrow();
  });
});

describe('structured output', () => {
  it('returns a checked reply', async () => {
    await expect(ask(mock('ok'))).resolves.toMatchObject({ status: 'ok' });
  });

  it.each([
    ['error', 'provider_error'],
    ['invalid', 'invalid_output'],
    ['slow', 'timeout'],
  ] as const)('reports a model that is "%s" as %s', async (behaviour, reason) => {
    await expect(ask(mock(behaviour))).rejects.toMatchObject({ reason });
  });
});

describe('MOCK_LLM_FAIL', () => {
  it('makes only the named request fail', async () => {
    const llm = createLlmProvider({ LLM_PROVIDER: 'mock', MOCK_LLM_FAIL: 'risk_summary' });
    const request = (name: string) =>
      generateStructured(llm, { name, schema: z.object({}), system: 't', user: 't' });
    await expect(request('risk_summary')).rejects.toMatchObject({ reason: 'provider_error' });
    await expect(request('document_summary')).resolves.toBeDefined();
  });
});

describe('llm:check script', () => {
  // Runs in its own process: inside the test runner, Node never runs out of work.
  it('reports a timeout instead of exiting silently', () => {
    const run = spawnSync(process.execPath, ['--import', 'tsx', 'src/llm/check.ts'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        LLM_PROVIDER: 'mock',
        MOCK_LLM_BEHAVIOUR: 'slow',
        LLM_TIMEOUT_MS: '200',
      },
    });
    expect(run.stderr).toContain('No reply within 200 ms');
    expect(run.status).toBe(1);
  }, 20_000);
});
