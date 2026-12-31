# Multi-Agent Onboarding Case Reviewer

AI agents review a synthetic banking onboarding case and recommend **Approve, Refer or
Reject**. A recommendation never acts by itself: a person, or the autonomy policy, decides.

![Architecture diagram](architecture-diagram.png)

**Stack:** Next.js, NestJS, TypeScript, LangGraph, LangChain, Zod, PostgreSQL, pnpm.
Model: local Ollama by default; Claude, OpenAI, Gemini or a mock.

## Setup

Needs Node.js 22.13+, [pnpm](https://pnpm.io/installation), Docker and
[Ollama](https://ollama.com/download) with a model (`ollama pull qwen3:8b`).

```bash
pnpm install
cp .env.example .env    # Set the postgres DATABASE_URL
pnpm dev-with-ollama
```

Web: <http://localhost:3000> · API: <http://localhost:4000/health>

| Command | What it does |
|---|---|
| `pnpm test` | Run the tests |
| `pnpm db:seed` | Create the tables and load the sample cases |
| `pnpm db:drop` | **Delete all local data**; run `db:seed` afterwards |
| `pnpm db:down` | Stop the database |
| `pnpm dev` | Start with the `LLM_PROVIDER` set in `.env` (cloud providers need a key and model) |

## Application flow

```
Web app ──> API ──> Supervisor graph
                      ├─ Document Completeness agent ─┐
                      ├─ Identity Consistency agent ──┼─> Recommendation agent ─> Autonomy policy
                      └─ Risk Indicator agent ────────┘                             ├─ automatic action
                                                                                    └─ human review
```

## Case lifecycle

```
New ──> review ──┬─> Awaiting decision ──┬─ Approve ─> Approved  (closed)
                 │                       ├─ Refer ───> Referred ─> correct the JSON ─> review again
                 │                       └─ Reject ──> Rejected  (closed)
                 └─> automatic approval (clean case) ─> Approved  (closed)
```

## Agents

Each agent is a LangGraph subgraph with its own nodes and tools. Results are checked with Zod.

**Document Completeness:** are the required documents present and valid?

```
load requirements ─> check documents ─> write summary ─> validate result
```

**Identity Consistency:** do the profile, ID and documents match?

```
load records ─> compare fields ─┬─ names differ ─> judge names ─┐
                                └───────────────────────────────┴─> write summary ─> validate result
```

**Risk Indicator:** how risky is the applicant?

```
              ┌─> screening (sanctions, PEP, media) ─┐
load profile ─┼─> geography and industry ────────────┼─> set risk level ─> write summary ─> validate result
              └─> money (turnover against income) ───┘
```

**Recommendation:** one decision from the other three results.

```
collect results ─> apply rules ─> write rationale ─> validate result
```

| # | First rule that matches | Recommendation |
|---|---|---|
| 1 | An agent failed or its result is missing | Refer |
| 2 | Sanctions match | Reject |
| 3 | Any high or medium finding | Refer |
| 4 | Only low findings, or none | Approve |

Code decides and the model explains. Exception: the model judges how serious a name
difference is, but cannot remove the finding.

## Autonomy, failure and termination

| Autonomy mode | What happens |
|---|---|
| Always ask a person | Every review waits |
| Ask only on a problem | Automatic approval only with an Approve, all checks completed, no findings and no sanctions match |

| Limit | Value |
|---|---|
| Attempts per agent | 3, then a person decides |
| One model call | 60 seconds |
| One review | 5 minutes |
| Unfinished after a crash | Marked failed |

The graphs have no loops. A reviewer can always Refer or Reject, and can Approve only if the
AI recommends it.

## API

| Endpoint | What it does |
|---|---|
| `GET /cases`, `GET /cases/:id` | List cases; one case with its reviews |
| `POST /cases`, `PUT /cases/:id` | Create a case; correct a referred one |
| `POST /cases/:id/runs` | Start a review |
| `GET /runs/:id`, `GET /runs/:id/events` | Review result; live trace (Server-Sent Events) |
| `POST /runs/:id/decision` | Approve, refer or reject |

## Data

Schema: [schema.sql](apps/api/src/db/schema.sql). All data is synthetic.

- [data/synthetic-cases](data/synthetic-cases): five seeded cases
- [data/upload-samples](data/upload-samples): five files to upload in the web app

pgAdmin: <http://localhost:5050>, `admin@example.com` / `admin_local_only`, database
password `ocr_local_only` (local only).

## Folder structure

```
.
├── apps/
│   ├── api/src/                  # NestJS
│   │   ├── orchestrator/         # Supervisor graph, autonomy policy, trace
│   │   ├── agents/               # One folder per agent: graph.ts, nodes.ts, tools.ts
│   │   ├── actions/              # Decision gate
│   │   ├── cases/                # Case endpoints
│   │   ├── workflows/            # Review runs and live trace
│   │   ├── reviews/              # Human decisions
│   │   ├── llm/                  # Model providers and mock
│   │   └── db/                   # Schema, seed, repositories
│   └── web/src/                  # Next.js
│       ├── app/                  # Case list, case, review
│       ├── components/
│       └── lib/
├── packages/contracts/           # Types and schemas shared by API and web
├── data/
│   ├── synthetic-cases/          # Seeded cases
│   └── upload-samples/           # Files to upload
├── scripts/dev-with-ollama.mjs
└── docker-compose.yml            # PostgreSQL and pgAdmin
```

## Completed

- Create, upload or select a case
- Three specialist agents, a recommendation agent and a supervisor
- Two autonomy modes and human review
- Live execution trace, agent findings and final outcome
- Correct a referred case and review it again
- Retries, time limits and visible failures
- Append-only audit log and automated tests

To see failure handling: `LLM_PROVIDER=mock MOCK_LLM_FAIL=risk_summary pnpm dev`

## Assumptions

- Required: ID, proof of address and proof of income; business owners also need company
  registration. Proof of address must be under 3 months old.
- Sanctions, PEP and media flags come from the case data.
- High-risk industries: money services, gambling, crypto. Turnover above twice monthly
  income is flagged.
- Actions (onboard, return, decline) are simulated.

## Known limitations

- No sign-in, so the reviewer name is not verified.
- Documents are described in JSON; no files are uploaded or read.
- No real screening lists, and no duplicate-applicant check.
- Live trace and run locking are in memory, so only one API instance is supported.
- The model's written explanations are saved but not shown on screen.

## Security

- Input is validated; SQL is parameterised.
- Logs contain no customer details, comments, prompts or model replies.
- Keys stay in `.env`, which is not committed. The database listens on localhost only.
- The decision gate is the only code that creates an action, and it never approves a
  sanctions match. Risk indicators cannot be edited.
- A cloud model receives findings and, for name checks, names. Use synthetic data only.

## Productionisation

- Sign-in, roles, and a second approver for high-risk cases
- Secure document storage, virus scanning and text extraction
- Real screening providers
- A job queue and shared event channel for several instances
- Database migrations, encryption, retention rules, monitoring

## Increasing autonomy safely

1. Start with a person approving everything.
2. Record how often reviewers agree with the AI.
3. Automate only clean approvals, once agreement is high, and sample some for checking.
4. Widen one rule at a time, with a kill switch back to full review.
5. Keep sanctions matches and failed checks with a person.

## AI tools used

- **Claude Code** wrote the code, tests and documentation, one step at a time.
- An **AI image generator** produced the architecture diagram.

**Decisions I made:** the stack (Next.js, NestJS, PostgreSQL with Docker, pnpm); LangGraph
with each agent as its own graph, and LangChain for model and tool calls; a local Ollama
model by default with cloud options; the startup script; logging without sensitive data;
the reviewer flow (Approve, Refer, Reject, then correct and review again); how reasons and
findings are shown; and keeping the scope small.

**Proposed by the AI and approved by me:** rules decide and the model explains; a failed
agent goes to a person; recommendation and action are kept separate.
