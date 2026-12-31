import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { NewCase } from '@ocr/contracts';
import { API_STORE, type ApiStore } from '../common/api-store.js';
import { logLine } from '../orchestrator/step-logger.js';

@Injectable()
export class CasesService {
  constructor(@Inject(API_STORE) private readonly store: ApiStore) {}

  list() {
    return this.store.listCases();
  }

  async get(id: string) {
    const onboardingCase = await this.store.findCase(id);
    if (!onboardingCase) throw new NotFoundException('Case not found');
    return { ...onboardingCase, runs: await this.store.listRuns(id) };
  }

  // The id is always chosen here, never by the client.
  async create(data: NewCase) {
    const created = await this.store.createCase(randomUUID(), data);
    logLine(`case ${created.id.slice(0, 4)}  created`);
    return created;
  }
}
