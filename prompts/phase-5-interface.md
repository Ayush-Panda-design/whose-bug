# Phase 5 prompt: Interface

Act as a product-minded front-end engineer who designs calm, readable tools. You are implementing **Phase 5** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/BLUEPRINT.md`, sections 5 to 7
4. `docs/VERIFICATION.md`, section 5 (wording) and "What can still go wrong"
5. `docs/ARCHITECTURE.md`, sections 6 and 8
6. `docs/SECURITY_MODEL.md`, section 3

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

Five experiences that a new visitor understands in 30 seconds, with the evidence comparison and the reason for the verdict as the focus.

## 2. Starting state

- Phase 4 passed: every sample reaches its verdict through a plain page.
- No view files or stylesheets exist, apart from the kit's chat panel.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Evidence and verdict, first.** Bytes side by side with changes marked, verdict, claims beside tests, next step, limits, export. *Done when:* Works with a 256 KB body, and a visitor can say why the verdict was given.
2. **Set up the case.** Components, evidence by file or paste, fidelity, desk addresses, "What stays here". *Done when:* A real case can be entered without help.
3. **Ask the desks.** Consent, lanes, settings from cards, each failure reason. *Done when:* Lanes follow the run log and nothing else.
4. **Start.** One sentence, one drawing, two buttons. *Done when:* A sample opens in one click.
5. **Details drawer.** Sites, cards, tests tried, how signatures work. *Done when:* Every row matches the run log or result.
6. **Finish.** Phone layout, both themes, keyboard, reduced motion, desk pages. *Done when:* axe finds nothing serious.

## 4. Technical decisions

- Build the evidence view first. If time runs out, it must be the finished one.
- Ask the vault for windows of at most 4 KB, and draw only visible lines.
- Show invisible changes: spaces, line endings, byte order mark, escapes.
- Separate boxes for the engine's verdict and the "AI explanation".
- Beside the secret field: use a test secret or replace it later, and extensions can read the page.
- Text is inserted with `textContent`. Sentences come from one file that maps codes to words.
- Keep the element IDs that the kit's chat and the judges' script use.
- No framework, icon set or chart library.

## 5. Files

Create:

- `sites/main/src/views/`: `start.ts`, `setup.ts`, `desks.ts`, `evidence.ts`, `details.ts`
- `sites/main/src/ui/`: `dom.ts`, `byte-diff.ts`, `words.ts`
- `sites/main/styles/`: `tokens.css`, `layout.css`, `components.css`, and `sites/main/fonts/` with licences
- `tests/e2e/interface.spec.ts`, `tests/e2e/accessibility.spec.ts`

Modify:

- `sites/main/index.html`, `src/site.ts`
- Each desk's `index.html` and styles
- `package.json`: add `@axe-core/playwright`
- `docs/PHASE_STATUS.md`, `docs/REQUIREMENTS.md` (A9)

Delete nothing without telling me why. Work on branch `phase-5-interface`.

## 6. Dependencies

- **Needs:** Phase 4
- **Can run at the same time:** Submission text
- **Hands on:** Finished interface, accessibility suite

## 7. Unit tests

Byte comparison, including invisible characters. Every reason code has words.

## 8. Integration tests

Each view with empty, error, very long and right-to-left text.

## 9. End-to-end tests

A sample by mouse and by keyboard only, at 1280 and 360 pixels, in both themes. A 256 KB body. Smoke test in Firefox and WebKit.

## 10. Security tests

Script text in a card appears as text. The secret field is empty after loading. Leak suite still passes.

**For me to do by hand:** Ask someone new what the page does after 30 seconds. Write down their words.

## 11. Acceptance criteria

```
npm run verify
npm run e2e
npm run check:local
```

- [ ] A sample reaches its verdict in three clicks plus consent
- [ ] The verdict, its kind and its reason are visible without scrolling on a laptop
- [ ] Every failure reason has its own message and next step
- [ ] No serious or critical axe finding in any of the five experiences
- [ ] No sideways page scroll at 360 pixels
- [ ] The judges' script and leak suite still pass

Known problems:

- **The comparison freezes.** Compare in pieces inside the worker.
- **The judges' script cannot find the chat.** Keep the kit's IDs, or add its `data-agent-check` marks.
- **The judges' script passes only sometimes.** It typed into another text box, because the chat was not loaded yet. Keep every other text box disabled until the chat is there. `check:local` tests this with a slow chat.
- **A lane moves without an event.** It is driven by a timer. Remove it.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- A design change would need evidence to leave the vault in more than 4 KB windows.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

All acceptance criteria, and I have completed one case with the keyboard only.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-5`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
