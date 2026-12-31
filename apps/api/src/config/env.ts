import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// The single .env file lives at the repo root; the API runs from apps/api.
const envFile = resolve(process.cwd(), '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const env = {
  apiPort: Number(process.env.API_PORT ?? 4000),
  llmProvider: process.env.LLM_PROVIDER ?? 'ollama',
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgresql://ocr:ocr_local_only@localhost:5432/onboarding',
};
