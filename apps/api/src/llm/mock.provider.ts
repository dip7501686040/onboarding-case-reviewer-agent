// A fake model with fixed replies, used by tests and to demonstrate failure handling.
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import { RunnableLambda } from '@langchain/core/runnables';

export type MockBehaviour = 'ok' | 'error' | 'invalid' | 'slow';

export interface MockOptions {
  behaviour?: MockBehaviour;
  /** Misbehave only for this many calls, then reply normally. Default: every call. */
  failures?: number;
  /** Only this request fails, such as risk_summary; all others reply normally. */
  failOnly?: string;
  /** Reply for each structured-output name, e.g. { connection_check: {...} }. */
  replies?: Record<string, unknown>;
}

const DEFAULT_REPLIES: Record<string, unknown> = {
  connection_check: { status: 'ok', message: 'Mock model is ready' },
  document_summary: { summary: 'Mock summary of the document checks.' },
  identity_summary: { summary: 'Mock summary of the identity checks.' },
  risk_summary: { summary: 'Mock summary of the risk checks.' },
  recommendation_rationale: { rationale: 'Mock explanation of the recommendation.' },
  // Cautious by default: the mock never clears a name difference on its own.
  name_judgement: { verdict: 'DIFFERENT_OR_UNSURE', reason: 'Mock judgement' },
};

export class MockChatModel extends BaseChatModel {
  private readonly behaviour: MockBehaviour;
  private readonly replies: Record<string, unknown>;
  private readonly failOnly: string | undefined;
  private failuresLeft: number;

  constructor(options: MockOptions = {}) {
    super({});
    this.behaviour = options.behaviour ?? 'ok';
    this.failOnly = options.failOnly;
    this.failuresLeft = options.failures ?? Infinity;
    this.replies = { ...DEFAULT_REPLIES, ...options.replies };
  }

  _llmType(): string {
    return 'mock';
  }

  async _generate(): Promise<ChatResult> {
    const text = 'Mock reply';
    return { generations: [{ text, message: new AIMessage(text) }] };
  }

  // Returns the fixed reply for `name`, or misbehaves as configured.
  override withStructuredOutput(_schema: unknown, config?: { name?: string }): any {
    const name = config?.name ?? '';
    return RunnableLambda.from(async () => {
      let behaviour = this.failuresLeft > 0 ? this.behaviour : 'ok';
      this.failuresLeft -= 1;
      if (this.failOnly) {
        const target = this.behaviour === 'ok' ? 'error' : this.behaviour;
        behaviour = name === this.failOnly ? target : 'ok';
      }
      if (behaviour === 'error') throw new Error('Mock model failure');
      if (behaviour === 'invalid') return { unexpected: true };
      if (behaviour === 'slow') await new Promise((r) => setTimeout(r, 60_000).unref());
      if (!(name in this.replies)) throw new Error(`No mock reply for "${name}"`);
      return structuredClone(this.replies[name]);
    });
  }
}
