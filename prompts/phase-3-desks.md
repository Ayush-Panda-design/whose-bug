# Phase 3 prompt: Vendor desks and the open kit

Act as a developer-experience engineer who writes contracts that strangers can follow. You are implementing **Phase 3** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/API_CONTRACTS.md`, sections 1 to 4
4. `docs/VERIFICATION.md`, section 7 (vocabulary)
5. `docs/ARCHITECTURE.md`, section 7
6. `docs/RUNBOOK.md`, sections 2 and 3

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

Three conforming desks on separate origins, and a public kit that is enough on its own to publish a fourth.

## 2. Starting state

- Phase 1 passed: the main site and Gatelane are live. There is no kit yet.
- The validator in `packages/contracts` is complete.
- Paylark and Hostwell do not exist. The engine may still be in progress, and this phase must not depend on it.

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Paylark, the sender.** Signing scheme, body format and tolerance. *Done when:* Its card alone gives the engine's type everything needed to check a sample.
2. **Gatelane, completed.** Body logging, one more rewrite, and one setting that changes nothing. *Done when:* Each behaviour has a source and quote.
3. **Hostwell, the application host.** Framework body parsing, and a raw-body setting. *Done when:* It can be the cause in a fixed case.
4. **Passage lookup.** `find_doc_passage`, keyword search over 15 to 30 passages. *Done when:* 10 known questions work and 5 unrelated ones return nothing.
5. **Desk checker.** `check-desk.mjs` runs `check_partner.mjs`, reads the card, applies the validator, and confirms that each quote is on its source page. *Done when:* It gives one clear message for each rule in the contract.
6. **Build the kit.** `kit/desk-template/`: Gatelane with invented names removed, README, checker, and how to host. No reference to this repository. *Done when:* A copy outside the repository passes the checker.

## 4. Technical decisions

- Each desk speaks for one product, and refuses questions about others in its instructions.
- Quotes match the page word for word. The checker compares visible text.
- Never copy a real vendor's text or name.
- The checker refuses anything but public HTTPS, unless `--local` is given.
- The kit has no dependency on this repository. It includes a compiled copy of the validator, with its version noted.
- Add `.nojekyll` for GitHub Pages. This checks assumption A3.
- Freeze card version `0.1` when this phase passes.

## 5. Files

Create:

- `sites/paylark/` and `sites/hostwell/`, with the same layout as `sites/gatelane/`, plus `passages.json`
- `sites/gatelane/passages.json`
- `kit/desk-template/`, including `README.md` and `check-desk.mjs`
- `tests/e2e/desks.spec.ts`

Modify:

- `sites/gatelane/card.json` and `docs.html`
- `scripts/build.mjs`, `scripts/serve.mjs`, `deploy.config.json`, `package.json` (`check:desk`)
- `docs/API_CONTRACTS.md` if the contract was unclear, `docs/REQUIREMENTS.md` (A3), `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-3-desks`.

## 6. Dependencies

- **Needs:** Phase 0, 1
- **Can run at the same time:** Phase 2
- **Hands on:** Three live desks, final kit, `check:desk`, frozen card `0.1`

## 7. Unit tests

Passage lookup. Checker messages for each kind of broken card.

## 8. Integration tests

`build_network.mjs --check` and the checker on every desk and on a copy of the kit.

## 9. End-to-end tests

The main site reads all three cards after three consents.

## 10. Security tests

No desk imports from another site. Lookup input over 200 characters is refused.

**For me to do by hand:** Read each desk as if you were its vendor. Is every claim fair?.

## 11. Acceptance criteria

```
npm run verify
npm run e2e
npm run check:desk -- --local http://localhost:9101/gatelane_desk
npm run check:live
```

- [ ] Three desks on three live origins pass the judges' script and the desk checker
- [ ] Every quote is found on its source page
- [ ] A desk built from a copy of the kit, outside the repository, passes
- [ ] The kit README alone answers: what do I edit, how do I check it, where do I host it?
- [ ] I have started the fourth desk from a copy of the kit, in a session that cannot see this repository (RUNBOOK.md, section 2)

Known problems:

- **GitHub Pages hides `.well-known`.** Add `.nojekyll` at the published root.
- **Two desks share an origin.** One GitHub account gives one origin for all its project sites.
- **Netlify pauses the site.** Credits ran out. Move the desk to its spare host.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- The contract must change in a way that breaks `0.1`.
- A host cannot serve the bridge in a frame.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

All acceptance criteria. If Phase 2 has already passed, also run **IC2** as described in ROADMAP.md, section 3.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-3`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
