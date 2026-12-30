# Phase 6 prompt: Hostile desks and feature freeze

Act as an application security engineer who attacks first and fixes second. You are implementing **Phase 6** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/SECURITY_MODEL.md`, all of it
4. `docs/TESTING_STRATEGY.md`, sections 3 and 4
5. `docs/ARCHITECTURE.md`, section 8

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

Every threat in the model has a test that really ran, every failure has a clear screen, and features are frozen.

## 2. Starting state

- Phase 5 passed. Policies have been active since Phase 1, and the leak suite since Phase 4.
- There is no hostile desk yet.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Hostile desk.** A local desk with every switch in TESTING_STRATEGY.md, section 4. *Done when:* Each test first shows that the desk was contacted.
2. **Injection.** Instructions in summary, quote and passage, with a fake model that obeys them. *Done when:* The verdict is unchanged, and no evidence leaves.
3. **Match tests to threats.** For T1 to T19, name the test or write "accepted, not tested" with a reason. *Done when:* No threat is without one of the two.
4. **Failure messages.** Each row in ARCHITECTURE.md, section 8, on screen. *Done when:* Each says what happened and what to do.
5. **Dependency and history check.** `npm audit`, vendor checksums, secret search through the Git history. *Done when:* No high finding, or a written reason.
6. **Freeze.** Tag `feature-freeze`. *Done when:* After this, only fixes and words.

## 4. Technical decisions

- The hostile desk is for local tests. Never deploy it.
- Fix the cause. Do not weaken a policy or a rule to pass a test.
- Do not add a scanner or library for one test.
- Update the residual risk column with what you learned.

## 5. Files

Create:

- `tests/hostile-desk/`
- `tests/e2e/hostile.spec.ts`, `tests/e2e/failures.spec.ts`

Modify:

- Modules where a test finds a fault
- `docs/SECURITY_MODEL.md`: add a "Tested by" column to section 5
- `docs/DECISIONS.md`, `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-6-security`.

## 6. Dependencies

- **Needs:** Phase 5
- **Can run at the same time:** Video script
- **Hands on:** Hostile desk suite, tested threat table, `feature-freeze` tag

## 7. Unit tests

A test for each fault found.

## 8. Integration tests

A card that changes between two reads. Two desks for one product.

## 9. End-to-end tests

All 17 hostile switches and all failure rows.

## 10. Security tests

The full leak suite on the live sites. Live framing test. Storage after a case and after closing the tab.

**For me to do by hand:** Spend 30 minutes trying to make the page accuse the wrong vendor or leak the secret. Write down what you tried.

## 11. Acceptance criteria

```
npm run verify
npm run e2e
npm run check:local
npm run check:live
npm audit
```

- [ ] All 17 switches pass, and each desk was contacted
- [ ] T1 to T19 each have a test or a written reason
- [ ] No marker outside the vault on live sites
- [ ] Every failure row has its own message
- [ ] Known remaining risks are current
- [ ] Tag `feature-freeze` exists

Known problems:

- **A test passes because the attack never ran.** Assert that the hostile desk got a request.
- **The policy breaks only live.** A host changed or merged a header. Compare with `serve.mjs`.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- A fault needs a change to one of the five rules or to the official runtime.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

**IC4, feature freeze.** All acceptance criteria. From here, any new feature waits until after 18 January.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-6`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
