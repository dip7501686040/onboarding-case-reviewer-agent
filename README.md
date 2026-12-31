# Multi-Agent Onboarding Case Reviewer

Specialised AI agents review a synthetic banking onboarding case and recommend
Approve, Reject or Refer for manual review.

## Overview

| Layer | Technology |
|---|---|
| Web app | Next.js (React), TypeScript |
| API | NestJS, TypeScript |
| Agent orchestration | LangGraph |
| Model and tool calls | LangChain |
| Models | Ollama (local, default); Claude, OpenAI or Gemini by API key; mock for tests |
| Database | PostgreSQL (Docker Compose) |
| Shared contracts | Zod schemas and TypeScript types |
| Package manager | pnpm workspaces |

A supervisor graph coordinates four agents. Each agent is its own LangGraph subgraph with
its own nodes and tool calls:

```
Web app ──> API ──> Supervisor graph
                      ├─ Document Completeness agent ─┐
                      ├─ Identity Consistency agent ──┼─> Recommendation agent ─> Autonomy policy
                      └─ Risk Indicator agent ────────┘                             ├─ automatic action
                                                                                    └─ human review
```

An agent only recommends. The autonomy policy, or a person, decides whether anything happens.

![Architecture diagram](architecture-diagram.png)

## Folder structure

This is the target layout. Items marked `(planned)` do not exist yet, and everything
inside a planned folder is planned too.

```
.
├── .env.example
├── docker-compose.yml              # Local PostgreSQL and pgAdmin
├── docker/pgadmin/servers.json     # Registers the database in pgAdmin
├── pnpm-workspace.yaml
├── package.json                    # Root scripts: dev-with-ollama, build, test, db:up, db:down, db:drop, db:seed
├── scripts/
│   └── dev-with-ollama.mjs         # Startup checks, then API and web in watch mode
├── packages/
│   └── contracts/                  # Shared by API and web
│       ├── src/
│       │   ├── case.ts             # Onboarding case
│       │   ├── agents.ts           # Agent outputs
│       │   ├── workflow.ts         # Run state, trace, autonomy modes
│       │   └── index.ts
│       └── tests/                  # Contract validation tests
├── apps/
│   ├── api/                        # NestJS
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── health.controller.ts
│   │   │   ├── config/env.ts
│   │   │   ├── common/                        # Shared store, model provider, validation
│   │   │   ├── cases/                         # List, read and create cases
│   │   │   ├── workflows/                     # Start a run, read it, stream its trace
│   │   │   ├── reviews/                       # Human approve, refer or reject
│   │   │   ├── orchestrator/
│   │   │   │   ├── supervisor.ts          # Supervisor graph: hand-offs and termination
│   │   │   │   ├── autonomy-policy.ts     # Whether a human must look
│   │   │   │   ├── trace-emitter.ts       # Numbers, saves and publishes trace events
│   │   │   │   ├── review-store.ts        # What the supervisor saves
│   │   │   │   ├── step-logger.ts         # One terminal line per step
│   │   │   │   └── stale-runs.ts          # Fails runs left unfinished by a crash
│   │   │   ├── agents/
│   │   │   │   ├── base-agent.ts          # Output validation, timeout and retry
│   │   │   │   ├── doc-completeness/      # graph.ts, nodes.ts, tools.ts
│   │   │   │   ├── identity-consistency/  # graph.ts, nodes.ts, tools.ts
│   │   │   │   ├── risk-indicator/        # graph.ts, nodes.ts, tools.ts
│   │   │   │   └── recommendation/        # graph.ts, nodes.ts, tools.ts
│   │   │   ├── llm/                           # Provider selection, checked output, mock model
│   │   │   ├── db/                            # schema.sql, client, seed, repositories
│   │   │   └── actions/                       # decision-gate.ts: the only code that creates an action
│   │   └── tests/                         # Sample data and model provider checks
│   └── web/                        # Next.js
│       └── src/
│           ├── app/                # Pages: cases, one case, one review
│           ├── components/         # Case form, trace, findings, review panel
│           └── lib/                # API client, case template
└── data/
    └── synthetic-cases/                       # Five sample cases, no real data
```

## Run locally with Ollama

Needs Node.js 22.13+, [pnpm](https://pnpm.io/installation), Docker and [Ollama](https://ollama.com/download) with a model
(for example `ollama pull qwen3:8b`).

```bash
pnpm install
pnpm dev-with-ollama
```

This starts PostgreSQL if needed, checks Ollama and the model, then runs the API
(<http://localhost:4000/health>) and web app (<http://localhost:3000>) in watch mode.
Press Ctrl+C to stop both. `pnpm db:down` stops the database.

Run the tests with `pnpm test`.

## Agents

### Document Completeness agent

**Goal:** check that all required documents are present and still valid.

`load requirements → check documents → write summary → validate result`

- **Rules decide, the model explains.** Findings come from code. The model only words the
  summary, and receives the findings, not the customer details.
- **Rules (assumptions):** ID, proof of address and proof of income are required; business
  owners also need company registration; expired documents are not valid; proof of address
  must be dated within 3 months.
- **Failure handling:** up to 3 attempts, then an explicit `FAILED` result.

```bash
pnpm agent:docs refer-missing-document
```

### Identity Consistency agent

**Goal:** check that the profile, ID and documents describe the same person and address.

`load records → compare fields → (names differ) judge names → write summary → validate result`

- Date of birth, names and address are compared by rules (ignoring capitals, accents and spacing).
- The model is asked only when the profile and ID names differ. It can lower the concern
  to `LOW` but cannot remove the finding.
- **Privacy:** that question sends the two names to the model.

```bash
pnpm agent:identity approve-name-variation
```

### Risk Indicator agent

**Goal:** rate how risky the applicant is, and say why.

`load profile → three checks in parallel → set risk level → write summary → validate result`

| Indicator | Severity |
|---|---|
| Sanctions match | `HIGH` |
| Politically exposed person, adverse media, high-risk country | `MEDIUM` each |
| High-risk industry (money services, gambling, crypto) | `MEDIUM` |
| Expected monthly turnover above 2 times monthly income | `MEDIUM` |

Risk is `HIGH` with any `HIGH` finding or three or more `MEDIUM` ones, `MEDIUM` with one or
two `MEDIUM` findings, and otherwise `LOW`. These thresholds are assumptions.

**Limitation:** sanctions, PEP and media flags are values in the synthetic case. No real
screening list is searched.

```bash
pnpm agent:risk reject-high-risk
```

### Recommendation agent

**Goal:** one explained recommendation from the other three agents' results. It never reads
the case itself.

`collect results → apply decision rules → write rationale → validate result`

The first rule that matches wins:

| # | If | Recommendation |
|---|---|---|
| 1 | An agent failed or its result is missing | `REFER` |
| 2 | Sanctions match | `REJECT` |
| 3 | Any `HIGH` or `MEDIUM` finding | `REFER` |
| 4 | Only `LOW` findings, or none | `APPROVE` |

Code makes the decision and the model only explains it. The result names the rule, lists
the findings with the agent that raised each, and takes the lowest agent confidence.
It is a recommendation only: it does not act on anything.

```bash
pnpm agent:recommend reject-high-risk
```

## Workflow

The supervisor graph runs the Document, Identity and Risk agents in parallel, hands their
typed results to the Recommendation agent, and closes the run. The route is fixed: every
case needs every check, and the path must be auditable. No model chooses the next agent.

| How a review ends | Run status |
|---|---|
| A recommendation was produced, even if a checking agent failed | `PENDING_HUMAN_REVIEW`, or `COMPLETED` if the policy needs no human |
| The Recommendation agent failed, or saving broke | `FAILED` |
| The run took more than 5 minutes | `FAILED` |

The graphs have no loops; the only repeats are each agent's 3 attempts. Every step is
saved as a numbered trace event, and the start and outcome go to the audit log.

```bash
pnpm review reject-high-risk   # needs the database: pnpm db:up && pnpm db:seed
```

**Limitations:** after a time-out, model calls already in progress run to their own limit,
and their output is ignored. A run left `RUNNING` by a crash is marked `FAILED` by the API, which checks at startup
and every minute for runs older than 6 minutes. This timer runs only while the API does;
with several API instances it should become a single scheduled job.

## Autonomy and actions

| Mode | What happens |
|---|---|
| `APPROVAL_REQUIRED` | Every run waits for a human |
| `REVIEW_ON_EXCEPTION` | Onboarded automatically only for `APPROVE` with every check completed, no findings and no sanctions match. Everything else waits |

A recommendation never acts by itself: only the decision gate creates an action. A human
decision needs a name and a comment, can be made once, and always offers Refer and Reject. Approve is
offered only for an `APPROVE` recommendation, so a `REFER` or `REJECT` can
never be approved. A referred case can be edited as JSON and reviewed again; an approved or
rejected one is closed. Risk indicators cannot be edited, and each run keeps a copy of the
data it checked. Actions are simulated and recorded in the audit log.

```bash
pnpm review approve-low-risk REVIEW_ON_EXCEPTION
pnpm decide <runId> approve|refer|reject "<name>" "<comment>"
```

Terminal logs show every API request, each agent step and each decision, without customer
details, reviewer names, comments, prompts or model replies.

**Limitation:** there is no sign-in yet, so the reviewer name is not verified.

## Using the app

Open <http://localhost:3000>.

1. Select a case, upload a case `.json` file (examples in `data/upload-samples`), or
   start from the template.
2. Choose the autonomy mode and start a review.
3. Watch the trace, read each agent's findings and the recommendation.
4. If the review is waiting, approve, refer or reject with your name and a comment.
   The case list groups cases into To review, Approved, Referred and Rejected.

To show failure handling, run with the mock model and make one agent fail. The case then
goes to a human:

```bash
LLM_PROVIDER=mock MOCK_LLM_FAIL=risk_summary pnpm dev
```

## API

| Endpoint | What it does |
|---|---|
| `GET /cases` | List the cases |
| `GET /cases/:id` | One case with its past runs |
| `POST /cases` | Create a case from JSON (same shape as the sample files, with real dates) |
| `PUT /cases/:id` | Correct a referred case (same shape; risk indicators cannot change) |
| `POST /cases/:id/runs` | Start a review, `{ "mode": "APPROVAL_REQUIRED" }`. Returns `202` and the run id |
| `GET /runs/:id` | Status, agent results, recommendation and action |
| `GET /runs/:id/events` | The trace as Server-Sent Events, live while the run is going |
| `POST /runs/:id/decision` | `{ "decision": "APPROVE", "reviewer": "...", "comment": "..." }` |

Invalid input returns `400` naming the fields; an unknown id `404`; a second running review
of a case, or a decision the gate refuses, `409`. Live events are held in memory, so they
need a single API instance.

## Choosing a model

Set `LLM_PROVIDER` in `.env` to `ollama`, `anthropic`, `openai`, `gemini` or `mock`.
Cloud providers also need their API key and model name (see `.env.example`).

```bash
pnpm llm:check   # send one test prompt to the selected model
pnpm dev         # start the apps with the provider from .env
```

`pnpm dev-with-ollama` always uses Ollama. A cloud provider receives the case data
sent to it, which is acceptable here only because all data is synthetic.

## Database and sample data

The startup script creates any missing tables and loads the sample cases. To do it by hand:

```bash
pnpm db:up
pnpm db:seed
```

To start again with fresh data, run `pnpm db:drop` and then `pnpm db:seed`. `db:drop`
permanently deletes every case, review, decision and audit record in the local database.

| Sample case | Problem in the case | Expected result |
|---|---|---|
| `approve-low-risk` | None | Approve |
| `approve-name-variation` | ID uses a short form of the name | Approve, with a low finding |
| `refer-address-mismatch` | Proof of address differs from the stated address | Refer |
| `refer-missing-document` | No proof of income | Refer |
| `reject-high-risk` | Sanctions match and expired ID | Reject |

The schema is in [apps/api/src/db/schema.sql](apps/api/src/db/schema.sql).

### Browse the data with pgAdmin

Open <http://localhost:5050> and sign in with `admin@example.com` / `admin_local_only`.
Open the server **Onboarding (local)** and enter the database password `ocr_local_only`.
Tables are under Databases > onboarding > Schemas > public > Tables.

These are local development credentials, and both services listen on your machine only.
