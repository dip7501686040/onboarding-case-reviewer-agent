# Onboarding Case Reviewer

## Problem
- Bank onboarding review: documents, identity, risk
- AI recommends Approve / Refer / Reject
- A person stays in control
- Synthetic data only

## Approach
- Next.js, NestJS, PostgreSQL, TypeScript
- LangGraph supervisor
- Three agents in parallel, then a Recommendation agent
- Each agent: own graph, tools, typed output
- Code decides, model explains
- Fixed route, so every check always runs
- Local model (Ollama), cloud models optional

## Refer and correct (Priya Raman)
- Live trace
- Address mismatch → Refer, with both addresses
- AI only recommends, the reviewer acts
- Corrected data (22 Willowmere Road, Reading, RG6 5TN) → new review → Approve
- Risk indicators locked

## Automatic approval (Oliver Bennett)
- "Ask only on a problem" mode
- Clean case: no person needed
- Any finding, failed check or sanctions match: waits for a person

## Sanctions (Viktor Marlowe)
- Reject recommended
- No approval possible

## Agent failure (Hannah Whitfield)
- Risk agent failed on purpose with the mock model
- Three attempts
- Visible failure, goes to a person

## Engineering
- Shared typed contracts
- Supervisor controls hand-offs, time limits and termination
- One decision gate creates every action
- Full trace and append-only audit log
- 108 automated tests

## Limitations
- No sign-in
- No real document upload
- No real sanctions screening
- Single API instance

## Production
- Sign-in and roles
- Document storage and text extraction
- Screening provider
- Job queue

## Safer autonomy
- Measure reviewer agreement with the AI
- Automate where agreement is high
- Sample automated cases
- Switch back to full review at any time

## AI tools
- Claude Code: code, tests, documentation
- Image tool: architecture diagram
- My decisions: stack, agent framework, local model, reviewer flow
- Proposed by AI, approved by me: rules decide, failed agent goes to a person
