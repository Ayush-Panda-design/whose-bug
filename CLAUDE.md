# Whose Bug?

A static site that finds out why a webhook signature no longer matches, by asking independently published vendor "desks" and testing their claims in code. Entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific (9:30 pm IST).

## Five rules that never change

1. **Evidence stays in the vault.** Body, signature headers, secret and captures live in the vault worker. They never enter an agent request, model request, log, storage or export.
2. **Receipts, not prose.** The engine reads statements built from validated action receipts. It never reads model text.
3. **Code decides the verdict.** The model asks and explains.
4. **"Proven" for a component needs both sides.** Entry and exit captures from one tool, with the entry capture's signature valid. Exact rules: `docs/VERIFICATION.md`.
5. **Unknown means unknown.** A missing or invalid card is "no statement". Prefer "Not proven" to a wrong answer.

Changing a rule needs an entry in `docs/DECISIONS.md` written by the owner, not by Claude.

## Read first, in this order

1. `docs/PHASE_STATUS.md`: what is done, failing and next
2. The current phase's prompt in `prompts/`, and its row in `docs/ROADMAP.md`
3. The documents that the phase prompt names

| Question | Only source of truth |
| --- | --- |
| What are we building, and what is out? | `docs/BLUEPRINT.md` |
| What does the challenge require? | `docs/REQUIREMENTS.md` |
| Which module owns what? How do parts fail? | `docs/ARCHITECTURE.md` |
| What shape is a card, action or message? | `docs/API_CONTRACTS.md`, `docs/contracts/` |
| What earns each verdict? | `docs/VERIFICATION.md` |
| What are the threats and controls? | `docs/SECURITY_MODEL.md` |
| What do we test, and to what threshold? | `docs/TESTING_STRATEGY.md` |
| Why did we choose this? | `docs/DECISIONS.md` |
| How do I deploy, submit or recover? | `docs/RUNBOOK.md` |

If two documents disagree, the one in this table wins. Fix the other and log it.

## Commands

| Command | Does | Exists from |
| --- | --- | --- |
| `npm ci` | Installs locked packages | Phase 0 |
| `npm run build` | Compiles and writes `dist/<site>/` | Phase 0 |
| `npm run typecheck`, `npm run lint`, `npm test` | Static checks and unit tests | Phase 0 |
| `npm run verify` | Vendor checksums, typecheck, lint, build, unit tests | Phase 0 |
| `npm run serve` | Serves every built site on its own local port, with its real headers | Phase 1 |
| `npm run e2e` | Browser tests on separate origins | Phase 1 |
| `npm run check:local`, `npm run check:live` | Judges' script on local or public addresses | Phase 1 |
| `npm run check:desk -- <address>` | Checks any desk against the contract | Phase 3 |
| `npm run evaluate` | Fixed and generated evaluation sets | Phase 7 |
| `npm run check:links` | Every link in the README and submission text | Phase 8 |

Before its phase, a command does not exist. Do not call it or fake it.

## Working rules

- Never edit `vendor/`, `dist/` or `*.network.json` by hand.
- Strict TypeScript. No `any` without a comment that explains it.
- No new package, service or framework without an entry in `docs/DECISIONS.md`. No backend, database, RAG, Python or UI framework.
- Never use `JSON.parse` or `response.json()` on evidence.
- Insert outside text with `textContent` only.
- Handle every error with a reason code. Never swallow one.
- Never say a test passed unless you ran it and saw the result. Never invent output, API behaviour or measurements.
- Commit after each task that passes. Update `docs/PHASE_STATUS.md` before stopping.
- Stop and ask when the specification disagrees with a document, or when finishing would weaken a rule above.
