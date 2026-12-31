import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { HealthController } from './health.controller.js';
import { StaleRunsService } from './orchestrator/stale-runs.service.js';

@Module({
  controllers: [AppController, HealthController],
  providers: [StaleRunsService],
})
export class AppModule {}
