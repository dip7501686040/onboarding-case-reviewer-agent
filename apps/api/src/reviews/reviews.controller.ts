import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { HumanDecisionSchema } from '@ocr/contracts';
import { validate } from '../common/validate.js';
import { ReviewsService } from './reviews.service.js';

const DecisionBodySchema = HumanDecisionSchema.omit({ decidedAt: true });

@Controller('runs/:id/decision')
export class ReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviews: ReviewsService) {}

  @Post()
  @HttpCode(200)
  decide(@Param('id') runId: string, @Body() body: unknown) {
    return this.reviews.decide({ runId, ...validate(DecisionBodySchema, body) });
  }
}
