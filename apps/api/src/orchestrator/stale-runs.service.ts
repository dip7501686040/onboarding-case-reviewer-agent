// Runs the cleanup when the API starts and then every minute.
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createPool, withTransaction } from '../db/client.js';
import { failStaleRuns } from './stale-runs.js';

const EVERY_MS = 60_000;

@Injectable()
export class StaleRunsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('StaleRuns');
  private readonly pool = createPool();
  private timer: NodeJS.Timeout | undefined;

  onModuleInit(): void {
    void this.check();
    this.timer = setInterval(() => void this.check(), EVERY_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.pool.end();
  }

  private async check(): Promise<void> {
    try {
      const failed = await withTransaction(this.pool, (db) => failStaleRuns(db));
      if (failed.length) this.logger.warn(`Marked ${failed.length} unfinished run(s) as FAILED`);
    } catch (error) {
      // For example, the database is not up yet. The next check will try again.
      this.logger.warn(`Could not check for unfinished runs: ${(error as Error).message}`);
    }
  }
}
