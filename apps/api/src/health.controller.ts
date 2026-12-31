import { Controller, Get } from '@nestjs/common';
import { env } from './config/env.js';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', llmProvider: env.llmProvider };
  }
}
