# Phase status

The first file a new session reads. Keep it short, and replace old entries.

## Now

| | |
| --- | --- |
| Current phase | 0, all tasks done. Waiting for the owner's decision on the exit gate |
| Branch | `phase-0-foundations`, pushed. Not merged, not tagged |
| Updated | 30 December 2026 |
| Last passing checks | At `9e3fcd9`: `npm ci`, `npm run verify` (124 tests), `verify-vendor.mjs`, `check-docs.mjs` and `npm audit` (0 found) on a clean clone on Windows. `npm run verify` also on Linux, in GitHub Actions |
| Failing | Nothing |
| Next action | Owner: run a clean clone, read `packages/contracts/test/validate.test.ts`, decide the gate. Then merge, tag `phase-0`, and run the Phase 1 prompt |

## Phases

| Phase | Status | Exit gate passed on | Tag |
| --- | --- | --- | --- |
| 0 Foundations and contracts | In progress | | |
| 1 Live two-site proof | Not started | | |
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
- [ ] Create three hosting accounts, with two-factor sign-in there and on GitHub
- [ ] Install Google Chrome before Phase 1. The official check needs it, and it was not found in the usual places
- [ ] Make the repository public before submitting
- [ ] Optional: ask up to five people to try a sample for five minutes on 9 January
- [ ] Optional: offer the kit to another entrant. Nothing waits for this

## Known limits

- The validator refuses invisible joiners, so a card cannot contain some emoji, or Persian and Indic words that need them. API_CONTRACTS.md, section 3.
- The address check cannot see a public name that resolves to a private address (T9).
- The official check's guide says that Windows is untested. Nothing in Phase 0 ran it beyond its usage text.
- The working folder is in OneDrive, which can lock files in `node_modules`. It has not happened so far.

## Do not change without asking

- TypeScript stays at 6.0.3 until typescript-eslint supports 7.
- The kit's folder layout under `vendor/`. The official check imports the skill by relative path.
- The `-text` rule for `vendor/` in `.gitattributes`. Without it, checksums fail on Windows.
