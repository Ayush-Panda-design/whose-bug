# Phase status

The first file a new session reads. Keep it short, and replace old entries.

## Now

| | |
| --- | --- |
| Current phase | 1, waiting for the owner to publish the two sites |
| Branch | `phase-1-live-proof` |
| Updated | 30 December 2026 |
| Last passing checks | `npm run verify` (164 tests), `npm run e2e` (45 tests) and `npm run check:local`, in Google Chrome on Windows. `check:live` passes against local copies only |
| Failing | Nothing. Not checked yet: everything on public addresses, and a real model request (A1, A2, A5) |
| Next action | Publish `dist/main` and `dist/gatelane` (RUNBOOK.md, section 3), then `npm run check:live`, then gate IC1 |

## Phases

| Phase | Status | Exit gate passed on | Tag |
| --- | --- | --- | --- |
| 0 Foundations and contracts | Passed | 30 December 2026 | `phase-0` |
| 1 Live two-site proof | In progress | | |
| 2 Verification core and vault | Not started | | |
| 3 Desks and kit | Not started | | |
| 4 Case controller | Not started | | |
| 5 Interface | Not started | | |
| 6 Hostile desks and freeze | Not started | | |
| 7 Open joining and evaluation | Not started | | |
| 8 Submission | Not started | | |

Status is **Not started**, **In progress**, **Blocked** or **Passed**. Written code is not "Passed". Only the exit gate in ROADMAP.md is.

## Integration checkpoints

| Checkpoint | After | Status |
| --- | --- | --- |
| IC1 Two live sites | Phase 1 | Not run |
| IC2 Real cards through the engine | Phases 2 and 3 | Not run |
| IC3 Whole case live, go or cut | Phase 4 | Not run |
| IC4 Feature freeze | Phase 6 | Not run |
| IC5 Release candidate | Phase 7 | Not run |

## Things only the owner can do

- [ ] Register on Devpost as an individual
- [x] Create the GitHub repository: `Ayush-Panda-design/whose-bug`, private for now
- [ ] Create three hosting accounts, with two-factor sign-in there and on GitHub. Phase 1 needs Cloudflare and Netlify
- [x] Install Google Chrome
- [ ] Create a free OpenRouter key, for `check:live` in your own terminal only
- [ ] Make the repository public before submitting
- [ ] Optional: ask up to five people to try a sample for five minutes on 9 January
- [ ] Optional: offer the kit to another entrant. Nothing waits for this

## Known limits

- The validator refuses invisible joiners, so a card cannot contain some emoji, or Persian and Indic words that need them. API_CONTRACTS.md, section 3.
- The address check cannot see a public name that resolves to a private address (T9).
- The official check's guide says that Windows is untested. It ran here without trouble in Phase 1.
- Until the Phase 4 guard exists, a desk's manifest can make the visitor's browser fetch a network file from a third site without asking (B20). The request carries nothing but the visitor's IP address.
- One desk for each site in a case. A desk that fails for any reason but a refusal or the time limit shows "No card came back". Phase 4 splits that into reasons.
- Netlify pauses every site on the account when the month's free credits run out. Deploy only tested builds.
- The main site's `_headers` works on Cloudflare Pages only. Its spare host needs another version.
- The working folder is in OneDrive, which can lock files in `node_modules`. It has not happened so far.

## Do not change without asking

- TypeScript stays at 6.0.3 until typescript-eslint supports 7.
- The kit's folder layout under `vendor/`. The official check imports the skill by relative path.
- The order in `controller.ts`: the consent hook is set before the engine loads anything, because the runtime allows every contact without one (B4).
- The kit's three build warnings on the main site. DECISIONS.md, section 4, says why.
- The `-text` rule for `vendor/` in `.gitattributes`. Without it, checksums fail on Windows.
