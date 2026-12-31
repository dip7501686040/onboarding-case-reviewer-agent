// Calls to the API, through the web app's /api rewrite.
import type {
  AutonomyMode,
  CaseStatus,
  FinalAction,
  HumanDecision,
  OnboardingCase,
  WorkflowRun,
} from '@ocr/contracts';

export interface RunSummary {
  id: string;
  mode: AutonomyMode;
  status: WorkflowRun['status'];
  startedAt: string;
  decision: string | null;
  finalAction: FinalAction | null;
  reviewer: string | null;
}

export type ListedCase = OnboardingCase & { status: CaseStatus };

interface ApiError {
  message?: string;
  errors?: { field: string; message: string }[];
}

async function request<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = (await response.json().catch(() => null)) as (T & ApiError) | null;
  if (!response.ok || !data) {
    const fields = data?.errors?.map((e) => `${e.field}: ${e.message}`).join('\n');
    throw new Error(
      [data?.message ?? `The API is not available (${response.status})`, fields]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return data;
}

export const api = {
  listCases: () => request<ListedCase[]>('/cases'),
  getCase: (id: string) => request<ListedCase & { runs: RunSummary[] }>(`/cases/${id}`),
  createCase: (data: unknown) => request<OnboardingCase>('/cases', data),
  updateCase: (id: string, data: unknown) => request<OnboardingCase>(`/cases/${id}`, data, 'PUT'),
  startRun: (caseId: string, mode: AutonomyMode) =>
    request<{ runId: string }>(`/cases/${caseId}/runs`, { mode }),
  getRun: (id: string) => request<WorkflowRun>(`/runs/${id}`),
  decide: (runId: string, decision: HumanDecision['decision'], reviewer: string, comment: string) =>
    request<FinalAction>(`/runs/${runId}/decision`, { decision, reviewer, comment }),
};
