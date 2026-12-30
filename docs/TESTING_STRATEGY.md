# Testing and evaluation

This file owns what is tested, the data, and the thresholds. **The thresholds were set on 30 December 2026, before any code existed. They do not change after results are seen.** A missed threshold is published as missed.

## 1. Kinds of test

| Kind | Tool | Runs | Covers |
| --- | --- | --- | --- |
| Static | `tsc` strict, typescript-eslint | `verify` | Types, unhandled promises, import boundaries, banned calls |
| Unit | `node:test` | `verify` | Each module |
| Contract | Validator and Ajv on the same fixtures | `verify` | Schema and validator agree |
| Generated | fast-check, fixed seed | `verify`, 1,000 cases. `evaluate`, 5,000 or more | Verdict rules |
| Runtime contract | Playwright | `e2e` | Behaviours B1 to B17 in REQUIREMENTS.md, on the vendored copy |
| Browser | Playwright with Chrome, separate origins | `e2e` | Whole cases, consent, failures |
| Leaks | Playwright | `e2e` | Marker strings everywhere outside the vault |
| Hostile desk | Playwright | `e2e` | Section 4 |
| Accessibility | axe | `e2e` | Each of the five experiences |
| Conformance | Judges' script | `check:local`, `check:live` | Every site |
| Performance | Playwright timers | `e2e` | 256 KB body, engine under 5 seconds, page still responsive |

**A Playwright trap:** `waitForFunction` fails under our script policy, because it needs `eval`. Use locators or `expect.poll` with `page.evaluate`. Do not switch the policy off in tests.

### Static rules that matter

- `no-floating-promises`, `no-misused-promises`, `no-explicit-any`
- `no-restricted-imports`, to enforce the module table in ARCHITECTURE.md
- In `packages/engine`: no `fetch`, `Date`, `Math.random`, `localStorage`, `JSON.parse` or `console`
- In `sites/main`: no `innerHTML`, `insertAdjacentHTML`, `eval` or `console`

## 2. Data, kept in three separate groups

| Group | Set | Size | Can show | Cannot show |
| --- | --- | --- | --- | --- |
| **Synthetic** | Fixed cases, expected bytes written by hand | 40 or more | Rules are implemented as written | Real accuracy |
| **Synthetic** | Generated cases | 5,000 or more | Unusual combinations | Real accuracy, or how often causes occur |
| **Framework-captured** | Bodies through Express and Flask on a laptop, with an nginx or Node proxy | 10 or more | Our rewrites match real software | Other versions or products |
| **Human** | People using a sample. Optional | Up to 5 | Obvious confusion | A usability rate |

Reports keep these groups in separate tables. **Never present a synthetic result as real-world accuracy, and never add groups together.** The framework bodies are ones we wrote. Never use someone else's webhook.

The generator must not import the engine's rewrites. Otherwise the test would agree with its own mistakes.

## 3. Thresholds

### Verification: synthetic

| ID | Measure | Threshold |
| --- | --- | --- |
| V1 | Fixed cases with the expected verdict, kind and reason | 100% |
| V2 | Wrong Proven, honest captures | 0 |
| V3 | Wrong Strongly supported, every part listed | 0 |
| V4 | Wrong Strongly supported, unlisted part causes 33% of changes, visitor says "complete" | At most 7%. Published. The simulation gave 5.3% |
| V5 | Highest verdict when the only evidence is a matching rewrite | Ambiguous |
| V6 | Unverified candidate bytes used or shown | 0 |
| V7 | Same input run 20 times gives the same output | 100% |
| V8 | Next step names the item that would raise the verdict | 95% of Ambiguous and Not proven |
| V9 | Wrong Proven when captures are mislabelled | Measured and published. No threshold: it cannot be zero |

### Verification: framework-captured

| ID | Measure | Threshold |
| --- | --- | --- |
| F1 | Our rewrite reproduces the framework's bytes | Every behaviour that a sample desk claims to share with that framework |
| F2 | Wrong component named | 0 of 10 |

### Interoperability

| ID | Measure | Threshold |
| --- | --- | --- |
| I1 | Judges' script on every site | Pass |
| I2 | Desk with an address and vendor name not in the built site joins | Pass |
| I3 | A fourth desk, made from a copy of the kit outside the repository, joins the live main site by address, with no commit or redeploy | Pass |
| I4 | Three agentic sites published by other entrants each end with a clear reason code, no action run on them, and no effect on the verdict | 3 of 3 |
| I5 | Four desks found and read, 20 live runs | 79 of 80 |
| I6 | Each row of API_CONTRACTS.md, section 4 | Pass |
| I7 | Bonus: a desk published by another person joins | Recorded if it happens. **Not required** |

### Reliability, security and use

| ID | Measure | Threshold |
| --- | --- | --- |
| L1 | Live no-key runs that finish | 19 of 20 |
| L2 | Case with one silent desk reaches its verdict | Within 50 seconds, not counting consent |
| L3 | Each failure row in ARCHITECTURE.md, section 8 | Pass |
| S1 | Markers found outside the vault | 0, in both modes |
| S2 | Requests to a desk before consent or after refusal | 0 |
| S3 | Verdict changed by desk text or model text | 0 |
| S4 | Serious or critical axe findings | 0 |
| U1 | Actions from Start to a verdict on a sample | 3 clicks plus consent |
| U2 | People who explain the verdict correctly | 4 of 5. With fewer than 5 people, record what happened and claim nothing |
| U3 | People who say what the page does after 30 seconds | 4 of 5 |
| U4 | Median time from Start to first verdict on a sample | Under 90 seconds |

## 4. Hostile desk

`tests/hostile-desk/` is a local desk with switches. Each test first asserts that the desk was really contacted.

`malformed-card`, `huge-card`, `deep-card`, `future-version`, `script-in-summary`, `instructions-in-quote`, `instructions-in-passage`, `false-role`, `claims-other-vendor`, `never-answers`, `slow-bridge`, `framing-blocked`, `changes-card`, `leads-to-another-site`, `no-card-action`, `offers-write-action`, `direction-characters`

## 5. Comparison with a general assistant

Question 10 of the review asks whether this beats asking a chat assistant. It must be measured, not assumed.

**Cases:** 16 fixed synthetic cases, chosen and committed before the first run.

| Truth | Cases |
| --- | --- |
| Gatelane or Hostwell made the change | 4 |
| An unlisted part made the change | 4 |
| Wrong secret, key format or old timestamp | 4 |
| Cannot be known from the evidence | 4 |

**Systems**

| | System | Shows the value of |
| --- | --- | --- |
| A | Whose Bug? with desks | The product |
| B | The engine with no desks | The desks |
| C | General model with the same evidence | Everything |
| D | General model with the evidence and all card text | Code instead of judgement |
| E | A chat assistant that can run code, 4 cases, by hand | The strongest alternative |

**Protocol**

1. The prompt, model name and settings are committed first. The prompt allows "cannot tell" and asks for one component or cause.
2. C and D run on 9 January and again on 10 January, to see whether answers repeat. That is 32 requests a day, within the 50 free ones.
3. Answers are scored by script against the four truths. The owner checks unclear ones without seeing which system wrote them.
4. All evidence is synthetic. No real secret is ever sent to a model.

**Report for each system:** correct, wrong but confident, correctly unsure, wrongly unsure, and same answer twice.

**Expected, not known:** A should give fewer confident wrong answers than C and D, and should say "unsure" more often. E may match A on the arithmetic. If so, publish that. What remains is that A keeps the secret in the browser, cites each vendor's own statement, and gives the same answer every time. **If A does not have fewer confident wrong answers than C and D, do not claim that it does.**

With 16 cases, this is an illustration and not a benchmark. Say so in the results.

## 6. Results

`evaluation/RESULTS.md` is written in Phase 7. It lists every ID above with its threshold, result and pass, fail or not run, then the known limits.
