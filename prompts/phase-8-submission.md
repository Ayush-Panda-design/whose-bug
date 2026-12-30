# Phase 8 prompt: Submission

Act as a technical writer and presenter who claims only what was measured. You are implementing **Phase 8** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/RUNBOOK.md`, section 4
4. `docs/BLUEPRINT.md`, sections 1 to 3 and 7
5. `evaluation/RESULTS.md`

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

A complete entry, submitted a day early, in which every claim points to evidence.

## 2. Starting state

- Phase 7 passed: a release candidate is live from one tag, and `evaluation/RESULTS.md` exists.
- The second comparison run may still be open. Finish it first.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **README.** What it is, live links, how to run it, a diagram, how to publish a desk, limits. *Done when:* A stranger runs it in 10 minutes.
2. **Description.** Problem, users, how it works, use of the specification, results, limits, the open kit. *Done when:* Each claim links to its evidence.
3. **Link checker.** `scripts/check-links.mjs` for the README and description. *Done when:* Every link works signed out.
4. **Video.** I record the script in BLUEPRINT.md, section 7. You check it against the rules. *Done when:* Under 1:55, public, captions.
5. **Screenshots.** Evidence, consent, lanes and the fourth desk. *Done when:* Readable when small.
6. **Submit.** I submit on Devpost, then open every link signed out. *Done when:* Shown as submitted.

## 4. Technical decisions

- Never say "accuracy" for a synthetic result.
- State that I made all the desks, that the vendors are fictional, and that client-side secret handling has limits.
- No real vendor name or logo in the video, text or screenshots.
- Deploy only if a link or word is wrong. Then rerun `check:live`.

## 5. Files

Create:

- `README.md`, `scripts/check-links.mjs`
- `submission/DESCRIPTION.md`, `submission/VIDEO_SCRIPT.md`, `submission/screenshots/`

Modify:

- `package.json` (`check:links`)
- `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-8-submission`.

## 6. Dependencies

- **Needs:** Phase 7
- **Can run at the same time:** None
- **Hands on:** Submitted entry

## 7. Unit tests

Full suite on the final tag.

## 8. Integration tests

`npm run check:links`.

## 9. End-to-end tests

The recorded path, once more, on the live sites.

## 10. Security tests

Search files, history, video and screenshots for keys and personal data.

**For me to do by hand:** Watch the video without sound. Then listen without the picture.

## 11. Acceptance criteria

```
npm run verify
npm run check:live
npm run check:links
```

- [ ] Every item in RUNBOOK.md, section 4, is ticked
- [ ] Each number in the text matches `RESULTS.md`
- [ ] The video is public, under two minutes, and shows me explaining the running project
- [ ] Devpost shows the entry as submitted on 10 January

Known problems:

- **The video is too long.** Cut the drawer, then the setup.
- **YouTube is slow.** Upload before finishing the text.
- **A site changed after recording.** Redeploy the recorded tag.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- A claim has no evidence. Remove the claim.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

All acceptance criteria. Do not redeploy the main site before 18 January unless it is broken.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-8`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
