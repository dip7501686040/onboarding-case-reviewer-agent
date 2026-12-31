// The Document Completeness agent. Goal: are all required documents there and valid?
import { END, START, StateGraph } from '@langchain/langgraph';
import { DocumentResultSchema, type DocumentResult, type FailedResult, type OnboardingCase } from '@ocr/contracts';
import { runAgent } from '../base-agent.js';
import { DocumentState, documentNodes, type DocumentAgentDeps } from './nodes.js';

export function buildDocumentGraph(deps: DocumentAgentDeps) {
  const nodes = documentNodes(deps);
  return new StateGraph(DocumentState)
    .addNode('load_requirements', nodes.loadRequirements)
    .addNode('check_documents', nodes.checkDocuments)
    .addNode('write_summary', nodes.writeSummary)
    .addNode('validate_result', nodes.validateResult)
    .addEdge(START, 'load_requirements')
    .addEdge('load_requirements', 'check_documents')
    .addEdge('check_documents', 'write_summary')
    .addEdge('write_summary', 'validate_result')
    .addEdge('validate_result', END)
    .compile();
}

export interface DocumentAgentOptions extends DocumentAgentDeps {
  reviewDate?: string; // YYYY-MM-DD, defaults to today
  retryDelayMs?: number;
}

export function runDocumentAgent(
  onboardingCase: OnboardingCase,
  { reviewDate = new Date().toISOString().slice(0, 10), retryDelayMs, ...deps }: DocumentAgentOptions,
): Promise<DocumentResult | FailedResult> {
  const graph = buildDocumentGraph(deps);
  return runAgent({
    agent: 'DOCUMENT_COMPLETENESS',
    schema: DocumentResultSchema,
    trace: deps.trace,
    retryDelayMs,
    attempt: async () => (await graph.invoke({ onboardingCase, reviewDate })).result,
  });
}
