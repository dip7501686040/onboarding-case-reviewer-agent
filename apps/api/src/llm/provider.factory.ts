// The only place that knows which AI provider is in use.
import { ChatAnthropic } from '@langchain/anthropic';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatGoogle } from '@langchain/google';
import { ChatOllama } from '@langchain/ollama';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { MockChatModel } from './mock.provider.js';

const ProviderSchema = z.enum(['ollama', 'anthropic', 'openai', 'gemini', 'mock']);
export type ProviderName = z.infer<typeof ProviderSchema>;

export interface LlmProvider {
  name: ProviderName;
  modelName: string;
  model: BaseChatModel;
  timeoutMs: number;
  /** Told about each model call, for logging. */
  onCall?: (name: string, ms: number, outcome: string) => void;
}

type Env = Record<string, string | undefined>;

function required(env: Env, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new Error(`${key} is not set. Add it to .env to use this provider.`);
  return value;
}

export function createLlmProvider(env: Env = process.env): LlmProvider {
  const name = ProviderSchema.parse(env.LLM_PROVIDER || 'ollama');
  const timeoutMs = Number(env.LLM_TIMEOUT_MS) || 60_000;
  const provider = (modelName: string, model: BaseChatModel): LlmProvider => ({
    name,
    modelName,
    model,
    timeoutMs,
  });

  // maxRetries: 0 because retries are handled, and traced, by the agents.
  switch (name) {
    case 'ollama': {
      const model = env.OLLAMA_MODEL || 'qwen3:8b';
      return provider(
        model,
        new ChatOllama({
          model,
          baseUrl: env.OLLAMA_BASE_URL || 'http://localhost:11434',
          temperature: 0,
          think: false,
          maxRetries: 0,
        }),
      );
    }
    case 'anthropic': {
      const model = required(env, 'ANTHROPIC_MODEL');
      const apiKey = required(env, 'ANTHROPIC_API_KEY');
      return provider(model, new ChatAnthropic({ model, apiKey, maxRetries: 0 }));
    }
    case 'openai': {
      const model = required(env, 'OPENAI_MODEL');
      const apiKey = required(env, 'OPENAI_API_KEY');
      return provider(model, new ChatOpenAI({ model, apiKey, maxRetries: 0 }));
    }
    case 'gemini': {
      const model = required(env, 'GEMINI_MODEL');
      const apiKey = required(env, 'GOOGLE_API_KEY');
      return provider(model, new ChatGoogle({ model, apiKey, maxRetries: 0 }));
    }
    case 'mock': {
      const behaviour = z
        .enum(['ok', 'error', 'invalid', 'slow'])
        .parse(env.MOCK_LLM_BEHAVIOUR || 'ok');
      const failOnly = env.MOCK_LLM_FAIL?.trim() || undefined;
      return provider('mock', new MockChatModel({ behaviour, failOnly }));
    }
  }
}
