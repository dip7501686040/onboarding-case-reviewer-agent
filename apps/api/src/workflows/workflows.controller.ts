import { Body, Controller, Get, HttpCode, Inject, Param, Post, Sse } from '@nestjs/common';
import { AutonomyModeSchema } from '@ocr/contracts';
import { z } from 'zod';
import { validate } from '../common/validate.js';
import { WorkflowsService } from './workflows.service.js';

const StartRunSchema = z.object({ mode: AutonomyModeSchema });

@Controller()
export class WorkflowsController {
  constructor(@Inject(WorkflowsService) private readonly workflows: WorkflowsService) {}

  @Post('cases/:id/runs')
  @HttpCode(202) // accepted: the review is still going on
  start(@Param('id') caseId: string, @Body() body: unknown) {
    return this.workflows.start(caseId, validate(StartRunSchema, body).mode);
  }

  @Get('runs/:id')
  get(@Param('id') runId: string) {
    return this.workflows.get(runId);
  }

  @Sse('runs/:id/events')
  events(@Param('id') runId: string) {
    return this.workflows.stream(runId);
  }
}
