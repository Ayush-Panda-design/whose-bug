# Phase status

The first file a new session reads. Keep it short, and replace old entries.

## Now

| | |
| --- | --- |
| Current phase | 2, not started. Phase 1 passed on 30 December 2026, with one item open |
| Branch | `phase-2-engine`, from `main` |
| Updated | 30 December 2026 |
| Last passing checks | `npm run verify` (165 tests), `npm run e2e` (46 tests) and `npm run check:local` (each site twice, once with a slow chat), in Google Chrome on Windows. The fixed main site is public: `npm run check:live` passes without a key, and the judges' script passed 10 of 10 repeats there. The version before it failed 2 of 5 |
| Failing | `npm run check:live` **with a key** failed twice on 30 December, after the fix was published. The judges' script says "Nothing failed, but the check couldn't make its one real model request": the free model answered 429 to all 12 tries. So no real model has answered the main site yet. One has answered Gatelane, and that report is in commit `14046d8` |
| Next action | Plan Phase 2 from `prompts/phase-2-engine.md`, and wait for the owner's approval |

## Phases

| Phase | Status | Exit gate passed on | Tag |
| --- | --- | --- | --- |
| 0 Foundations and contracts | Passed | 30 December 2026 | `phase-0` |
| 1 Live two-site proof | Passed, one item open | 30 December 2026 | `phase-1` |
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
| IC1 Two live sites | Phase 1 | Passed on 30 December 2026 by the owner, in a private window and on a phone. That was before the desk address box fix, which the automatic checks cover |
| IC2 Real cards through the engine | Phases 2 and 3 | Not run |
| IC3 Whole case live, go or cut | Phase 4 | Not run |
| IC4 Feature freeze | Phase 6 | Not run |
| IC5 Release candidate | Phase 7 | Not run |

## Things only the owner can do

- [ ] Register on Devpost as an individual
- [x] Create the GitHub repository: `Ayush-Panda-design/whose-bug`, private for now
- [ ] Create three hosting accounts, with two-factor sign-in there and on GitHub. Cloudflare and Netlify exist. Two-factor sign-in is not confirmed
- [x] Install Google Chrome
- [x] Create a free OpenRouter key, for `check:live` in your own terminal only
- [ ] Make the repository public before submitting
- [ ] Optional: ask up to five people to try a sample for five minutes on 9 January
- [ ] Optional: offer the kit to another entrant. Nothing waits for this

## Open from Phase 1

- [ ] **A real model has not answered the main site.** The owner accepted the gate with this open. Repeat `npm run check:live` with a key at a quieter time, in one terminal only, and at the latest before IC3. Then update A5 in REQUIREMENTS.md.

## Known limits

- The validator refuses invisible joiners, so a card cannot contain some emoji, or Persian and Indic words that need them. API_CONTRACTS.md, section 3.
- The address check cannot see a public name that resolves to a private address (T9).
- The official check's guide says that Windows is untested. It ran here without trouble in Phase 1.
- Until the Phase 4 guard exists, a desk's manifest can make the visitor's browser fetch a network file from a third site without asking (B20). The request carries nothing but the visitor's IP address.
- One desk for each site in a case. A desk that fails for any reason but a refusal or the time limit shows "No card came back". Phase 4 splits that into reasons.
- Netlify's free plan adds its own script to every page, so it cannot be the main site's spare host. The main site has no tested spare now.
- The free model was too busy (429) for 16 of 17 real requests on 30 December. The kit's settings panel fills in `google/gemma-4-31b-it:free` for every pasted OpenRouter key, so `model_name` in our network files does not change it (tested). A visitor can type another model in the settings. Phase 4 should say so when the model is busy.
- Both sites are with one company, Cloudflare. An outage there would take down both.
- An old copy of Gatelane is still public at `whose-bug-gatelane.netlify.app`. Nothing uses it.
- The main site's `_headers` works on Cloudflare Pages only. Its spare host needs another version.
- The working folder is in OneDrive, which can lock files in `node_modules`. It has not happened so far.

## Do not change without asking

- TypeScript stays at 6.0.3 until typescript-eslint supports 7.
- The kit's folder layout under `vendor/`. The official check imports the skill by relative path.
- The order in `controller.ts`: the consent hook is set before the engine loads anything, because the runtime allows every contact without one (B4).
- The kit's three build warnings on the main site. DECISIONS.md, section 4, says why.
- The `-text` rule for `vendor/` in `.gitattributes`. Without it, checksums fail on Windows.
