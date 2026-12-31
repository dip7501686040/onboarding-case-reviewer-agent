import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { caseStatus, type NewCase } from '@ocr/contracts';
import { API_STORE, type ApiStore } from '../common/api-store.js';
import { logLine } from '../orchestrator/step-logger.js';

@Injectable()
export class CasesService {
  constructor(@Inject(API_STORE) private readonly store: ApiStore) {}

  async list() {
    const cases = await this.store.listCases();
    return Promise.all(
      cases.map(async (c) => ({ ...c, status: caseStatus(await this.store.listRuns(c.id)) })),
    );
  }

  async get(id: string) {
    const onboardingCase = await this.store.findCase(id);
    if (!onboardingCase) throw new NotFoundException('Case not found');
    const runs = await this.store.listRuns(id);
    return { ...onboardingCase, status: caseStatus(runs), runs };
  }

  // The id is always chosen here, never by the client.
  async create(data: NewCase) {
    const created = await this.store.createCase(randomUUID(), data);
    logLine(`case ${created.id.slice(0, 4)}  created`);
    return created;
  }
}
