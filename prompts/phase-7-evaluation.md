# Phase 7 prompt: Open joining and evaluation

Act as a careful evaluator who publishes results that look bad. You are implementing **Phase 7** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/TESTING_STRATEGY.md`, all of it
4. `docs/RUNBOOK.md`, sections 2 and 3

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

A fourth desk that the live site was not built with joins by address, strangers' sites are handled safely, the evaluation is published against the thresholds fixed in advance, and a release candidate is live.

## 2. Starting state

- Phase 6 passed, and the tag `feature-freeze` exists.
- The fourth desk is published from a copy of the kit, made as RUNBOOK.md, section 2, describes. Its address appears nowhere in this repository. If it is missing, make it first. No other person is needed.
- No evaluation code exists beyond the engine's generator.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Fourth desk.** I paste its address into the live main site. *Done when:* It joins with no commit or redeploy, and contributes to a verdict.
2. **Strangers' sites.** I choose three from the community list and paste each once. *Done when:* Each ends with a clear reason. No action runs on them, and the verdict is unaffected.
3. **Fix the comparison first.** Commit the 16 cases, prompt, model name and scoring script. *Done when:* The commit is earlier than the first result.
4. **Evaluation runs.** Fixed, generated and framework-captured sets. *Done when:* Three separate tables.
5. **Comparison runs.** Systems A to E. Repeat C and D on 10 January. *Done when:* Every answer is saved.
6. **Live reliability.** 20 live no-key runs with four desks. *Done when:* I5 and L1 are recorded, with a cause for each failure.
7. **People, optional.** Up to five people use a sample without help. *Done when:* U2, U3 and U4 are recorded in their own words, or marked "not run".
8. **Refresh check.** Compare the vendored kit with the latest. Update only if it fixes a failure or the check needs it. *Done when:* The latest judges' script passes on every site.
9. **Release candidate.** Deploy every site from one tag. Rehearse the spare host once. *Done when:* Each site shows its commit.

## 4. Technical decisions

- Do not change a threshold. A miss is written as a miss.
- Never put synthetic, framework and human results in one table or total.
- Send only synthetic evidence to a model.
- Frameworks run locally: Express and Flask, behind a Node or nginx proxy. They are test tools and never ship.
- If the comparison does not favour us, say so and remove the claim from the submission.

## 5. Files

Create:

- `evaluation/cases/`, `evaluation/run.ts`, `evaluation/frameworks/`, `evaluation/baseline/`
- `evaluation/RESULTS.md`, `evaluation/people.md` (no names)
- `docs/OPEN_JOINING.md`: the fourth desk's address, gaps found in the kit, and results for the three sites, without judging them

Modify:

- `package.json` (`evaluate`), `deploy.config.json`
- `kit/desk-template/README.md`, from the gaps found while making the fourth desk
- `vendor/` only through a script that also updates `UPSTREAM.json`
- `docs/TESTING_STRATEGY.md`, section 6 only, `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-7-evaluation`.

## 6. Dependencies

- **Needs:** Phase 6
- **Can run at the same time:** Practice recordings
- **Hands on:** Fourth desk joined, `RESULTS.md`, release candidate, `evaluate`

## 7. Unit tests

The scoring script, on answers scored by hand.

## 8. Integration tests

`npm run evaluate` twice with one seed gives the same table.

## 9. End-to-end tests

Whole suite against the live addresses.

## 10. Security tests

Leak suite with the fourth desk and with one stranger's site.

**For me to do by hand:** Private window, a phone, a slow network, and a computer that has never opened the site.

## 11. Acceptance criteria

```
npm run verify
npm run evaluate
npm run e2e
npm run check:live
```

- [ ] The fourth desk joins and is used, with no commit to the main site
- [ ] Three strangers' sites end with a clear reason, and nothing was changed on them
- [ ] Every ID in TESTING_STRATEGY.md, section 3, has a result or "not run"
- [ ] V1, V2, V3 and V6 meet their thresholds
- [ ] S1, S2 and S3 are zero
- [ ] At least 19 of 20 live runs finish
- [ ] Every site passes the latest judges' script, with one real model request
- [ ] The comparison is published, whatever it shows

Known problems:

- **Making the fourth desk needs something the README does not say.** Fix the README, then start again from a fresh copy.
- **A stranger's site does not load.** Record the reason and choose another.
- **The latest check fails on something new.** Read its message, fix the cause, log it.
- **Free model limits run out.** Finish the next day. Record the date of each run.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- V2, V6, S1 or S3 fails. Do not submit until it is fixed.
- Someone asks you to adjust a threshold.
- The text or video would say that another person built a desk, and nobody did.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

**IC5, release candidate.** V1, V2, V3, V6, S1, S2, S3, I1 and I3 must pass. Any other miss may ship if it is published in `RESULTS.md` and the submission does not claim otherwise.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-7`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
