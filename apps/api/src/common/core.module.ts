// The database store and the model provider, shared by all feature modules.
import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import type pg from 'pg';
import { createPool } from '../db/client.js';
import { createLlmProvider, type LlmProvider } from '../llm/provider.factory.js';
import { logModelCall } from '../orchestrator/step-logger.js';
import { API_STORE, databaseApiStore } from './api-store.js';

export const LLM = Symbol('LLM');
const POOL = Symbol('POOL');

@Global()
@Module({
  providers: [
    { provide: POOL, useFactory: createPool },
    { provide: API_STORE, useFactory: databaseApiStore, inject: [POOL] },
    {
      provide: LLM,
      useFactory: (): LlmProvider => ({ ...createLlmProvider(), onCall: logModelCall }),
    },
  ],
  exports: [API_STORE, LLM],
})
export class CoreModule implements OnModuleDestroy {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
