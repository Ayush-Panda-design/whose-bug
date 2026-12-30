# Phase 1 prompt: Live two-site proof

Act as a web platform engineer who knows cross-origin rules, headers and static hosting. You are implementing **Phase 1** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/REQUIREMENTS.md`, sections 3 and 4
4. `docs/ARCHITECTURE.md`, sections 2, 5, 7 and 10
5. `docs/SECURITY_MODEL.md`, section 4
6. `docs/API_CONTRACTS.md`, sections 1 and 6
7. `vendor/skills/agentify-website/SKILL.md`

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

Two public sites on different hosts, both passing the judges' script, where the main site reads a behaviour card from the desk after consent, with no key and under the final content policy.

## 2. Starting state

- Phase 0 passed: contracts package, vendored kit, `verify` and continuous integration.
- No sites exist. `npm run build` reports "no sites".

Check this before you change anything: run `npm ci` and `npm run verify`, and report any difference.

## 3. Tasks

1. **Recheck the runtime.** `tests/e2e/runtime-contract.spec.ts` repeats B1 to B17 on the vendored copy, with throwaway test desks. *Done when:* Every behaviour passes, or you stop.
2. **Build the main site shell.** Network `whose_bug` with `case_lead`, `intake_reader` and four link slots. A second manifest in `keyless/`. The kit's chat panel. The action `get_case_brief`, returning fixed sample facts. *Done when:* The kit's build script reports no error.
3. **Build the first desk.** `gatelane_desk` with `get_behaviour_card`, one real behaviour, and a documentation page at the source address. *Done when:* `check_partner.mjs` reports that any site may call it.
4. **Control the contact.** `limits.ts`, `desks.ts`, `consent.ts` and `receipts.ts`. *Done when:* An address found nowhere in the build can be called after consent.
5. **Apply the policies.** `_headers` for every site. `serve.mjs` sends the same headers locally. A probe `vault/worker.ts` that only answers `ping`, to test its own policy. *Done when:* A whole run has no policy violation, and the worker cannot reach the network.
6. **Deploy to two hosts.** Main on Cloudflare Pages, Gatelane on Netlify. `check:live` tests headers, framing, redirects and the judges' script. *Done when:* Both live addresses pass.
7. **Settle the assumptions.** Check A1, A2, A4 and A5. *Done when:* Each is confirmed or replaced in `docs/REQUIREMENTS.md`, with the date.

## 4. Technical decisions

- Bind slots with `setLink`, and remove unbound slots from the front agent's `tools`.
- Consent returns `allow` only for an origin chosen in this case, and never `always`. Refuse pop-ups with `setActionWindowPrompt`, set after `boot()`.
- Delete `localStorage` keys that start with `nsdeploy-link-v1::` after each run.
- Create a new `Engine` for each case.
- In the same wrapper, return `null` for any action on another origin that is not `get_behaviour_card`, and log `refused-action` (threat T19).
- Capture receipts by wrapping `engine.actions.execute` on the instance. Do not edit the runtime.
- `build.mjs` copies compiled packages into `dist/main/lib/`, rewrites the names `@whose-bug/contracts` and `@whose-bug/engine`, and fails on any other bare import.
- Source addresses on the card point to the desk's own published page.
- Playwright: no `waitForFunction`. See TESTING_STRATEGY.md, section 1.
- Local ports: main 9100, desks from 9101.

## 5. Files

Create:

- `sites/main/`: `whose_bug.hocon`, `agent-manifest.json`, `links.json`, `keyless/`, `index.html`, `_headers`, `src/site.ts`, `src/site-actions.ts`, `src/vault/worker.ts` (probe)
- `sites/main/src/investigation/`: `limits.ts`, `desks.ts`, `consent.ts`, `receipts.ts`
- `sites/gatelane/`: `gatelane_desk.hocon`, `agent-manifest.json`, `links.json`, `card.json`, `docs.html`, `index.html`, `_headers`, `src/site.ts`, `src/site-actions.ts`, `src/bridge/bridge-actions.ts`
- `scripts/serve.mjs`, `scripts/check-local.mjs`, `scripts/check-live.mjs`, `deploy.config.json`
- `playwright.config.ts`, `tests/e2e/runtime-contract.spec.ts`, `tests/e2e/two-sites.spec.ts`

Modify:

- `scripts/build.mjs`, `package.json`: add `@playwright/test` and the scripts `serve`, `e2e`, `check:local`, `check:live`
- `docs/REQUIREMENTS.md`, section 4, `docs/DECISIONS.md`, `docs/PHASE_STATUS.md`

Delete nothing without telling me why. Work on branch `phase-1-live-proof`.

## 6. Dependencies

- **Needs:** Phase 0
- **Can run at the same time:** Phase 2, in a separate working copy
- **Hands on:** Two live sites, contact modules, policies, `serve`, `e2e`, `check:local`, `check:live`

## 7. Unit tests

The wrapper refuses a write action on another origin. Receipts keep only successful `get_behaviour_card` results from chosen origins. Consent decisions. Slot binding. The build fails on a bare import.

## 8. Integration tests

`build_network.mjs --check` on both sites. The card on the page equals the published card.

## 9. End-to-end tests

No request before consent. None after refusal. One card after consent. An unlisted desk joins. The case finishes with no key.

## 10. Security tests

Policy violations are zero. Worker `fetch` fails. The main site cannot be framed. A marker in a fake body and secret appears in no request or storage key.

**For me to do by hand:** Open the live main site in a private window and on a phone, and run once.

## 11. Acceptance criteria

```
npm run verify
npm run e2e
npm run check:local
npm run check:live
```

- [ ] B1 to B17 pass on the vendored copy
- [ ] Both live sites end with `Result: PASS`, once with a real model request
- [ ] The main site's live headers match SECURITY_MODEL.md, section 4, including the worker's
- [ ] No request to a desk before consent or after refusal
- [ ] An address that is not in `dist/main/` is called and returns its card
- [ ] No case link remains in storage

Known problems:

- **The bridge waits 10 seconds and fails.** The host blocks framing or redirects `action-bridge.html`. Load it directly and read the headers.
- **No consent card.** Both sites share an origin.
- **A removed desk is still called.** Remove the slot from `tools`, not only its link.
- **The policy blocks the runtime's styles.** `style-src` needs `'unsafe-inline'`. Scripts must not.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- Any of B1 to B17 fails on the vendored copy.
- No free host sends the headers that the main site needs.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

**IC1.** I have run it myself on both live addresses. If the host does not send the worker policy, move the main site before starting Phase 4.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-1`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
