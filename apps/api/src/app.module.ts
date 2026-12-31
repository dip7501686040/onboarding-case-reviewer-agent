import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { CasesModule } from './cases/cases.module.js';
import { CoreModule } from './common/core.module.js';
import { RequestLogger } from './common/request-logger.js';
import { HealthController } from './health.controller.js';
import { StaleRunsService } from './orchestrator/stale-runs.service.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';

@Module({
  imports: [CoreModule, CasesModule, WorkflowsModule, ReviewsModule],
  controllers: [AppController, HealthController],
  providers: [StaleRunsService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLogger).forRoutes('{*path}'); // every request
  }
}
