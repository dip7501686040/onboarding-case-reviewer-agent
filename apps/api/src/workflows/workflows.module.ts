import { Module } from '@nestjs/common';
import { RunEvents } from './run-events.js';
import { WorkflowsController } from './workflows.controller.js';
import { WorkflowsService } from './workflows.service.js';

@Module({
  controllers: [WorkflowsController],
  providers: [WorkflowsService, RunEvents],
})
export class WorkflowsModule {}
