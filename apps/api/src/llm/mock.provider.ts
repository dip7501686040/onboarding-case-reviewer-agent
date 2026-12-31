// A fake model with fixed replies, used by tests and to demonstrate failure handling.
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import { RunnableLambda } from '@langchain/core/runnables';

export type MockBehaviour = 'ok' | 'error' | 'invalid' | 'slow';

export interface MockOptions {
  behaviour?: MockBehaviour;
  /** Reply for each structured-output name, e.g. { connection_check: {...} }. */
  replies?: Record<string, unknown>;
}

const DEFAULT_REPLIES: Record<string, unknown> = {
  connection_check: { status: 'ok', message: 'Mock model is ready' },
};

export class MockChatModel extends BaseChatModel {
  private readonly behaviour: MockBehaviour;
  private readonly replies: Record<string, unknown>;

  constructor(options: MockOptions = {}) {
    super({});
    this.behaviour = options.behaviour ?? 'ok';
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
      if (this.behaviour === 'error') throw new Error('Mock model failure');
      if (this.behaviour === 'invalid') return { unexpected: true };
      if (this.behaviour === 'slow') await new Promise((r) => setTimeout(r, 60_000).unref());
      if (!(name in this.replies)) throw new Error(`No mock reply for "${name}"`);
      return structuredClone(this.replies[name]);
    });
  }
}
