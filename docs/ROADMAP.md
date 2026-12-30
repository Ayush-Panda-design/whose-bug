# Roadmap

Nine phases, numbered 0 to 8. This file owns order, dates, checkpoints, risks and cuts. Each phase is defined once, in its own prompt, which holds its tasks, files, tests, criteria and stop conditions.

## 1. Phases

| Phase | Date | Effort | Needs | Can run alongside | Delivers |
| --- | --- | --- | --- | --- | --- |
| [0. Foundations and contracts](../prompts/phase-0-foundations.md) | 31 December | 4 to 5 h | None | Devpost registration, hosting accounts | Contracts package, vendored kit, `verify`, continuous integration |
| [1. Live two-site proof](../prompts/phase-1-live-proof.md) | 1 January | 4 to 6 h | 0 | Phase 2, in a separate working copy | Two live sites, contact modules, policies, `serve`, `e2e`, `check:local`, `check:live` |
| [2. Verification core and vault](../prompts/phase-2-engine.md) | 2 to 3 January | 10 to 12 h | 0. Task 7 also needs Phase 1 | Phase 1 (every task except 7), and Phase 3 | `packages/engine`, vault worker and client |
| [3. Vendor desks and the open kit](../prompts/phase-3-desks.md) | 4 January | 5 to 7 h | 0, 1 | Phase 2 | Three live desks, final kit, `check:desk`, frozen card `0.1` |
| [4. Case controller and agents](../prompts/phase-4-case-lead.md) | 5 January | 7 to 9 h | 1, 2, 3 | Sketches for Phase 5 | Working investigation, four samples, leak suite |
| [5. Interface](../prompts/phase-5-interface.md) | 6 to 7 January | 9 to 11 h | 4 | Submission text | Finished interface, accessibility suite |
| [6. Hostile desks and feature freeze](../prompts/phase-6-security.md) | 8 January | 5 to 7 h | 5 | Video script | Hostile desk suite, tested threat table, `feature-freeze` tag |
| [7. Open joining and evaluation](../prompts/phase-7-evaluation.md) | 9 January | 6 to 8 h | 6 | Practice recordings | Fourth desk joined, `RESULTS.md`, release candidate, `evaluate` |
| [8. Submission](../prompts/phase-8-submission.md) | 10 January | 5 to 6 h | 7 | None | Submitted entry |

**Total: 55 to 71 hours over 11 days, or about 5 to 6.5 hours a day.** These are estimates for one person working alone, directing and reviewing Claude's work. They are not measurements. 11 January is spare, and entries close at 9:30 pm IST that day.

## 2. Order

```mermaid
flowchart LR
  P0["0 Foundations"] --> P1["1 Live proof"]
  P0 --> P2["2 Verification core"]
  P1 --> P3["3 Desks and kit"]
  P1 -.->|"worker tasks"| P2
  P2 --> IC2(("IC2"))
  P3 --> IC2
  IC2 --> P4["4 Controller"]
  P4 --> P5["5 Interface"] --> P6["6 Hostile desks"] --> P7["7 Evaluation"] --> P8["8 Submission"]
  P3 -->|"kit"| X["Fourth desk, separate folder"]
  X --> P7
```

- **Critical path:** 0, 1, 2, 4, 5, 6, 7, 8. Phase 3 has the only slack.
- **Truly parallel:** Phase 2, except task 7, with Phase 1. Phase 3 with Phase 2. The fourth desk, any time after Phase 3.
- **Never parallel:** 4 before IC2, or 5 before 4.

## 3. Integration checkpoints

Parts that pass alone can still fail together. Each checkpoint runs on live sites and is recorded in [PHASE_STATUS.md](PHASE_STATUS.md). IC2 belongs to whichever of Phases 2 and 3 finishes last. It is `tests/e2e/ic2-live-cards.spec.ts`, which reads the three live cards and runs the four samples through the engine.

| Checkpoint | When | Shows | If it fails |
| --- | --- | --- | --- |
| **IC1** | After Phase 1 | A card crosses two real hosts, with consent and final policies | Change host. Do not start Phase 4 |
| **IC2** | After Phases 2 and 3 | Real cards from live desks give the four expected verdicts in the engine | Fix the contract before any controller work |
| **IC3** | End of Phase 4 | A whole case, live, both modes. **Go or cut** | Cut scope, section 5 |
| **IC4** | End of Phase 6 | Threats tested. **Feature freeze** | Fix only. No new features |
| **IC5** | End of Phase 7 | Release candidate, with the fourth desk joined and results published | Fix V2, V6, S1, S3, I1 or I3 before submitting |

## 4. Exit gates

| Phase | Gate |
| --- | --- |
| 0 | All acceptance criteria, and I have read the validator tests. Phases 1, 2 and 3 all build on this package, so a gap here costs three phases. |
| 1 | **IC1.** I have run it myself on both live addresses. If the host does not send the worker policy, move the main site before starting Phase 4. |
| 2 | All acceptance criteria. A fresh session has reviewed `verdict.ts` and tried to make it name the wrong component. Its findings are fixed or listed. If Phase 3 has already passed, also run IC2 as described in ROADMAP.md, section 3. |
| 3 | All acceptance criteria. If Phase 2 has already passed, also run **IC2** as described in ROADMAP.md, section 3. |
| 4 | **IC3, go or cut.** Tonight, run all samples five times on live sites. If two or more of the 20 runs fail for reasons we cannot fix by noon tomorrow, cut Hostwell and passage lookup (ROADMAP.md, section 5). |
| 5 | All acceptance criteria, and I have completed one case with the keyboard only. |
| 6 | **IC4, feature freeze.** All acceptance criteria. From here, any new feature waits until after 18 January. |
| 7 | **IC5, release candidate.** V1, V2, V3, V6, S1, S2, S3, I1 and I3 must pass. Any other miss may ship if it is published in `RESULTS.md` and the submission does not claim otherwise. |
| 8 | All acceptance criteria. Do not redeploy the main site before 18 January unless it is broken. |

## 5. What to cut, in order

Decide at IC3 on 5 January, or whenever half a day is lost.

1. Passage lookup (`find_doc_passage`)
2. Dark theme
3. Hostwell desk. The application becomes a component with no desk
4. Key mode's setting suggestions
5. Comparison system E, and the framework set down to five bodies

**Never cut:** joining by pasted address, consent, the vault worker, the leak suite, the four verdicts, or publishing the results.

## 6. Risks

| Risk | Likelihood | Effect | Response |
| --- | --- | --- | --- |
| The time is too short | High | Unfinished work | Go or cut on 5 January, and the list above |
| Judges say one person made every desk | High | The openness claim looks weaker | Say it first. Show the public kit, the fourth desk joining live, and a stranger's site handled safely |
| Verdict rules are too strict to be useful | Medium | Many Ambiguous results | The next step always names one capture. Measured by V8 |
| The comparison does not favour us | Medium | A weaker story | Publish it. Lead with privacy, sources and repeatable answers |
| The worker header is lost on the chosen host | Medium | The vault promise fails | Tested in Phase 1. Spare host |
| The official kit changes late | Medium | Check fails | Frozen copy, and a check on 9 January |
| Judges see only a debugging tool | Medium | Lower idea score | Paste the fourth desk in the first 30 seconds |
| Claude usage limits | Medium | Lost hours | Heavy phases early in the day. One session per phase |
| Free model limits | High | Key mode stops | No-key mode is the default |
| A host is down while judging | Low | Dead link | Rehearsed spare |

## 7. This week

1. **Today, 30 December:** register on Devpost. Create the accounts. Nobody else is needed. Commit this pack.
2. **31 December:** Phase 0.
3. **1 January:** Phase 1, then IC1.
4. **2 to 4 January:** Phases 2 and 3, then IC2. Start the fourth desk from the kit.
5. **5 January:** Phase 4, then the go or cut decision that evening.
6. **6 to 10 January:** Phases 5 to 8, one gate at a time.
