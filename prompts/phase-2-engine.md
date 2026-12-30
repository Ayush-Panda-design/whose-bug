# Phase 2 prompt: Verification core and vault

Act as a security-minded engineer who writes careful byte-level code and property-based tests. You are implementing **Phase 2** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/VERIFICATION.md`, all of it. It is the specification for this phase
4. `docs/API_CONTRACTS.md`, sections 5, 7 and 8
5. `docs/ARCHITECTURE.md`, section 4
6. `docs/TESTING_STRATEGY.md`, sections 1 to 3

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

An engine whose verdicts follow `docs/VERIFICATION.md` on fixed and generated cases, running inside a worker that alone holds the evidence.

## 2. Starting state

- Phase 0 passed: `packages/contracts` holds the vocabulary, card and statement types.
- For task 7, Phase 1 has passed: `sites/main/src/vault/worker.ts` exists as a probe that only answers `ping`.
- `packages/engine` does not exist.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Signatures.** Two separate schemes, both key forms, several signatures, timestamps against `receivedAt`. *Done when:* Official Standard Webhooks and Stripe-style test vectors pass.
2. **Lossless JSON.** Read and write with original numbers, strings, order, duplicates and spacing, within limits. *Done when:* Read then write returns the same bytes.
3. **Rewrites and formats.** The fixed vocabulary, bytes in and bytes out. *Done when:* Each has hand-written expected bytes.
4. **Signed bytes.** Sender copy, entry capture, then bounded recovery. *Done when:* No candidate leaves without a matching HMAC.
5. **Captures and location.** Same tool, same delivery, conflicts, segments. *Done when:* Every row in VERIFICATION.md, section 5, has fixtures.
6. **Verdict rules.** Case status, three kinds of Proven, and the other three verdicts, with reason and next-step codes. *Done when:* Each condition has one fixture that passes and one that fails only that condition.
7. **Vault worker and client.** `load`, `run`, `window`, `scan`, `clear`, with typed replies. *Done when:* The engine receives a function and never a secret.
8. **Generated tests.** Random bodies, chains, unlisted parts, and tools that re-serialise. *Done when:* V2 to V7 are measured.

## 4. Technical decisions

- `CaseInput` has no secret field. A type test must fail to compile if someone adds one.
- Import every key form as non-extractable HMAC keys. Drop the string afterwards. Do not claim that memory is wiped.
- `receivedAt` is an input. The engine reads no clock.
- `chainComplete` and `receivedFidelity` can only lower a verdict. Test this as a property over all cases.
- The generator must not import the engine's rewrites.
- Return codes and positions, never sentences or evidence.
- `scan` looks for any 12 or more matching characters from the body, headers, secret or captures.
- Recovery: at most 64 candidates and two steps. 5 seconds in total.

## 5. Files

Create:

- `packages/engine/src/`: `bytes.ts`, `signature.ts`, `lossless-json.ts`, `formats.ts`, `rewrites.ts`, `signed-bytes.ts`, `captures.ts`, `verdict.ts`, `types.ts`, `index.ts`
- `packages/engine/test/`: one file for each module, `properties.test.ts`, `generator.ts`, `fixtures/`
- `sites/main/src/vault/client.ts`, `sites/main/src/vault/scan.ts`
- `tests/e2e/vault.spec.ts`

Modify:

- `sites/main/src/vault/worker.ts`: replace the probe
- `docs/TESTING_STRATEGY.md` only to add measured results in section 6. Never the thresholds
- `docs/DECISIONS.md`, `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-2-engine`.

## 6. Dependencies

- **Needs:** Phase 0. Task 7 also needs Phase 1
- **Can run at the same time:** Phase 1 (every task except 7), and Phase 3
- **Hands on:** `packages/engine`, vault worker and client

## 7. Unit tests

At least 40 fixed cases: every rewrite, verdict, kind and next step. Prefix trap in both directions, two secrets, old and future timestamps, unknown `receivedAt`, asymmetric entry, empty body, byte order mark, CRLF, invalid UTF-8, duplicate keys, large numbers, over-limit body.

## 8. Integration tests

The four samples in BLUEPRINT.md, section 5, using the example cards. Worker and client together, including `clear` during a run.

## 9. End-to-end tests

In Chrome: `exportKey` is refused, worker `fetch` fails, a 256 KB body finishes within 5 seconds and the page still responds.

## 10. Security tests

No reply, error or thrown message contains a marker from the body or secret. Deep nesting, `__proto__` keys and very long numbers. `scan` finds planted text.

**For me to do by hand:** Read ten generated results and say whether you agree with each.

## 11. Acceptance criteria

```
npm run verify
npm test -w packages/engine
npm run e2e
```

- [ ] At least 40 fixed cases give the expected verdict, kind and reason
- [ ] V2, V3 and V6 are zero over 5,000 generated cases
- [ ] V4 is at most 7%, and its value is recorded even if it fails
- [ ] V9 is measured and recorded
- [ ] Neither `chainComplete` nor `receivedFidelity` ever raises a verdict
- [ ] The engine package uses no network, clock, randomness, storage or `JSON.parse`
- [ ] The secret appears in no message from the worker

Known problems:

- **Valid samples fail.** The key form is wrong. Standard Webhooks decodes the part after `whsec_`. Stripe-style uses the whole string.
- **Old requests all fail on time.** Something uses the current time.
- **Recovery looks poor.** Expected for sorted keys and JavaScript rewrites. Do not loosen the rule.
- **Generated tests agree too well.** The generator shares code with the engine.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- V2 or V6 is not zero after two attempts to fix it.
- A rule in VERIFICATION.md is unclear or cannot be implemented as written. Do not invent one.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

All acceptance criteria. A fresh session has reviewed `verdict.ts` and tried to make it name the wrong component. Its findings are fixed or listed. If Phase 3 has already passed, also run IC2 as described in ROADMAP.md, section 3.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-2`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
