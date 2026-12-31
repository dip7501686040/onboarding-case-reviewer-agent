import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { caseStatus, NewCaseSchema, type NewCase } from '@ocr/contracts';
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

  /** Corrects a referred case. Risk indicators come from screening, so they stay as they are. */
  async update(id: string, data: NewCase) {
    const { status, riskIndicators, ...current } = await this.get(id);
    if (status !== 'REFERRED') throw new ConflictException('Only a referred case can be edited');
    if (JSON.stringify(data.riskIndicators) !== JSON.stringify(riskIndicators)) {
      throw new ConflictException('Risk indicators cannot be edited');
    }
    const before: Record<string, unknown> = current;
    const changed = Object.keys(NewCaseSchema.shape).filter(
      (key) =>
        key !== 'riskIndicators' &&
        JSON.stringify(data[key as keyof NewCase]) !== JSON.stringify(before[key]),
    );
    const updated = await this.store.updateCase(id, data, changed);
    logLine(`case ${id.slice(0, 4)}  edited`);
    return updated;
  }

  // The id is always chosen here, never by the client.
  async create(data: NewCase) {
    const created = await this.store.createCase(randomUUID(), data);
    logLine(`case ${created.id.slice(0, 4)}  created`);
    return created;
  }
}
