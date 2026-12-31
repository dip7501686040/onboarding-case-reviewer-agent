import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DecisionError, type DecisionInput } from '../actions/decision-gate.js';
import { API_STORE, type ApiStore } from '../common/api-store.js';
import { logLine } from '../orchestrator/step-logger.js';

@Injectable()
export class ReviewsService {
  constructor(@Inject(API_STORE) private readonly store: ApiStore) {}

  // All the rules live in the decision gate; this only turns refusals into HTTP errors.
  async decide(input: DecisionInput) {
    // Only a UUID-like prefix of the id is logged; never the name or the comment.
    const run = `run ${input.runId.slice(0, 4)}`;
    logLine(`${run}  decision received: ${input.decision}`);
    try {
      const action = await this.store.decide(input);
      logLine(`${run}  decision recorded, action ${action.type}`);
      return action;
    } catch (error) {
      if (!(error instanceof DecisionError)) {
        logLine(`${run}  ✖ decision could not be saved`);
        throw error;
      }
      logLine(`${run}  decision refused: ${error.message}`);
      if (error.kind === 'not_found') throw new NotFoundException(error.message);
      if (error.kind === 'invalid') throw new BadRequestException(error.message);
      throw new ConflictException(error.message);
    }
  }
}
