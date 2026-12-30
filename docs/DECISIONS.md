# Decision log

Newest entries go at the end of each table. Do not edit an old entry. Add a new one that replaces it.

## 1. What the review looked at

Version 1 of the planning pack: a blueprint, a roadmap, a running guide and nine prompts. **There was no repository, and no `CLAUDE.md`, architecture document, decision log or phase status.** Version 1 only told Phase 0 to write them. They now exist, so Phase 0 checks them instead of inventing them.

| Version 1 | Now | Why |
| --- | --- | --- |
| `BLUEPRINT.md`, 13 sections | Product parts stay. The rest moved to `REQUIREMENTS`, `ARCHITECTURE`, `VERIFICATION`, `API_CONTRACTS`, `SECURITY_MODEL` | One owner for each fact |
| `ROADMAP.md`, with every phase in full, and nine prompts that repeated it | The roadmap keeps order, dates, gates, risks and cuts. Each phase is defined once, in its prompt | The two copies would drift |
| `RUNNING.md` | `RUNBOOK.md`. Tests and thresholds moved to `TESTING_STRATEGY`, risks to `ROADMAP` | Same |
| Planned `PROJECT_CONTEXT.md` | Dropped | The blueprint already holds it |
| Planned `IMPLEMENTATION_PLAN.md` | Dropped | The roadmap already holds it |

Nothing else was removed.

## 2. Corrections to version 1

C1 to C13 were named in the review brief. The review found C14 to C32. C33 and C34 came after it, when the owner chose to work alone.

| ID | Original assumption | Problem | Revised decision | Reason | Impact | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | Phase 0 writes "eight documents" | It listed nine | Documents ship with the pack. The table in `CLAUDE.md` is the only list | A count goes stale | Phase 0 is shorter | Link check in Phase 0 |
| C2 | The engine gets secrets in `CaseInput` | Breaks the vault rule | The engine runs inside the vault worker and gets a yes or no function | The secret never leaves its owner | New worker, no secret field | Type test. `exportKey` refused |
| C3 | "Proven" covers both a component and a configuration | Readers would think a vendor was proven at fault | Three kinds: configuration, timing, component. Each has its own evidence and wording | They answer different questions | `kind` in results | Fixtures for each kind |
| C4 | Standard Webhooks and "timestamp plus body" are two layouts of one check | Different content, encoding, headers and key. Both use `whsec_` | Two separate schemes, with both key forms tried | Checked in both libraries' source | `signature.ts` has two readers | Official test vectors. Prefix trap fixtures |
| C5 | Recovery "tries simple reversals" | It could be read as a guess | A candidate exists only if its HMAC matches | A wrong guess would accuse someone | Limits of 64 candidates, two steps | V6 |
| C6 | `chainComplete` and `capturedBeforeParsing` are true or false | Undefined, uncheckable, and they raised a verdict | `yes`, `no`, `unsure`, and `raw`, `parsed`, `unknown`. Both can only lower a verdict | Visitors cannot know this for certain | New input rules | Fixtures for every value |
| C7 | Engine input includes "components with their cards" | Raw cards might bypass receipts | Engine takes only `Statement`, made in one module from a validated receipt | One route is easy to test | `statements.ts` | Hostile desk suite |
| C8 | "Paste any address" joins a desk | It never said how, or what stops hardcoding | Seven steps in ARCHITECTURE, section 7. Settings come from the card | Real openness needs no vendor knowledge | Setup screen changes | I2: address absent from the build |
| C9 | Behaviour tested on a copy of the kit | The vendored copy could differ | `runtime-contract.spec.ts` repeats every row of REQUIREMENTS, section 3, in Phase 1 | The design rests on them | One new test file | The file itself |
| C10 | Host features taken from search extracts | Not checked | Listed as A1 to A4. `check:live` tests headers and framing | A missing header breaks the vault promise | Phase 1 gate | `check:live` |
| C11 | Outside developer asked during Phases 0 and 7 | They would see the kit on 5 January at the earliest | Ask today. Kit alpha after Phase 1 | Their time is the risk | Dates in RUNBOOK, section 2 | I3, I4 |
| C12 | Ten screens | Too many for the time | Five experiences on one page | The evidence view matters most | Fewer view files | U1, U3 |
| C13 | Evaluation tests only the product | Does not show it beats a chat assistant | Five-system comparison, fixed first | The review requires proof | `evaluation/baseline/` | TESTING_STRATEGY, section 5 |
| C14 | Strongly supported needs a unique match and a visitor's "complete" | Wrong up to 18% in simulation | Also needs proof that the body was intact on arrival | 5.3% in the same test | Fewer named components | V3, V4 |
| C15 | Two captures prove a component | Wrong up to 26% if logging tools re-serialise | One tool, and its entry copy must have a valid signature | That shows the tool keeps bytes. 0% in the same test | Capture has a tool label | V2 |
| C16 | Visitors confirm settings before desks answer | Only works for vendors that the site knows | Settings are asked after cards arrive, from the cards | Otherwise open joining is false | New `confirming` state | I2 |
| C17 | Timestamps compare with the current time | Every saved request would look expired | Compare with `receivedAt`, or `not-evaluated` | Investigations happen later | New input | Fixtures for old captures |
| C18 | Content policy added in Phase 6 | Late surprises, and an unsafe product until then | Applied in Phase 1. Already tested with the runtime | It shapes the design | `_headers` from the start | Every browser test runs under it |
| C19 | Run `check_site.mjs --help` | That option does not exist | Run it with no address and expect the usage text | Checked | Phase 0 test | Smoke test |
| C20 | `check:links` and `evaluate` just exist | No phase created them | Each command has a phase in `CLAUDE.md` | A session would fail or fake it | Tasks in 7 and 8 | Consistency check |
| C21 | Vocabulary in Phase 2, validator in Phase 3 | The two phases needed each other | Contracts package in Phase 0 | Lets 1, 2 and 3 share it | Phase 0 grows by an hour | Contract tests |
| C22 | Export may include hashes | A guessable body can be found from its hash | No hash in exports | Evidence must not leave | Export format | S1 |
| C23 | Stop ends the run | The runtime has no cancel call | Stop blocks new requests and ignores late results. The page says a sent request may finish | Do not promise what we cannot do | Guard and case ID | Stop test |
| C24 | Any desk may be called after consent | A desk can lead to a further site † | Only origins chosen in this case. Never `always` | Visitors agree to one desk | `consent.ts` | `leads-to-another-site` |
| C25 | Desk links are temporary | The runtime saves them on disk and reuses them † | Delete them after each run | Old desks could appear in a new case | `desks.ts` | Storage test |
| C26 | Workspace packages work in the browser | Browsers cannot resolve bare names, and import maps do not reach workers | Build step rewrites two names | Smallest fix without a bundler | `build.mjs` | Build fails on a bare import |
| C27 | "Phase N of 8" | 0 to 8 is nine phases | "Phase N. Nine phases, numbered 0 to 8" | Plain counting | All prompts | Consistency check |
| C28 | The model must call the checks | It may skip them | The controller always runs the engine | The model must not control the result | `controller.ts` | S3, skipped-tool test |
| C29 | "Tab memory only" keeps a secret safe | Extensions, page flaws and the host remain | Limits stated on the page and in SECURITY_MODEL, section 3 | Honest | Text beside the field | Copy review |
| C30 | Browser tests can use `waitForFunction` | It needs `eval`, which the policy blocks † | Use locators and `expect.poll` | Keeps the policy on in tests | Test style | All browser tests |
| C31 | Valid signature was an unnamed outcome | Four verdicts could not express it | Case status `not-reproduced` | Nothing failed, so nothing to accuse | Result type | Fixture |
| C32 | Card digest, duplicates and changes were untreated | Two reads could give two results | First card is frozen by digest. A change drops both | Prefer no statement | `statements.ts` | `changes-card` |
| C33 | Another person must publish a desk (C11, and version 1) | The rules do not ask for it, and it made Phase 7 wait for a stranger | Replaces C11. One person builds everything. A fourth desk from the kit, three strangers' sites, and an outside desk only as a bonus | The owner works alone. The rules allow it | Phases 1, 3 and 7, RUNBOOK section 2, the demo | I3, I4. I7 is a bonus |
| C34 | Any site can be pasted safely | A stranger's site with an action that changes something held the case past 30 seconds † | During a case, refuse every action on another site except `get_behaviour_card` | We must not change other people's sites, or hang | `receipts.ts` | B17, `offers-write-action` |

† Seen in the test build on 30 December 2026.

## 3. Standing decisions

| ID | Decision | Rejected | Reason |
| --- | --- | --- | --- |
| D1 | No backend | FastAPI, Node, serverless | A chat on our own server fails the challenge's check |
| D2 | No RAG | Embeddings, vector and hybrid search | Each desk has 10 to 20 behaviours. Exact cards are testable. Search results are not |
| D3 | No agent framework | LangGraph, LangChain | The official runtime already runs the agents, and judging tests that runtime |
| D4 | No UI framework or bundler | React, Vite, Next.js | The runtime loads `site-actions.js` by address and must share its module copy. Five views do not need one |
| D5 | Dedicated worker for the vault | A module with an import rule. A second origin | A module is only a convention. A second origin costs a host and a day |
| D6 | typescript-eslint | Custom scripts only | Missed promises are the likeliest bug in the controller, and it also enforces the import table |
| D7 | Hand-written validator, Ajv in tests | Shipping Ajv | Less code on a page with a secret. Contract tests catch drift |
| D8 | One repository, separate hosts | One repository per desk | Four pipelines in 12 days. A fourth desk from the kit, unknown to the main site, shows open joining |
| D9 | No-key mode by default | Asking for a key first | Judges may not have one |
| D10 | Card `0.1` is refused outright if invalid | Reading the valid parts | A partial card could hide the part that matters |
| D11 | Fictional vendors | Real names | We cannot speak for real vendors, and the video may not show trademarks |
| D12 | No fuzzing service, bundle analyser, visual regression tool or coverage target | All four | Little value in 12 days. fast-check covers generated input |

## 4. Entries during the build

| Date | Phase | Decision | Reason | Alternatives |
| --- | --- | --- | --- | --- |
| 30 Dec 2026 | 0 | Six development packages, and no runtime package: `typescript`, `eslint`, `typescript-eslint`, `ajv`, `fast-check`, `@types/node`. Exact versions, with `ignore-scripts=true` in `.npmrc` | D6 and D7 chose them. The setting cannot be forgotten, as a flag can (T14) | Passing `--ignore-scripts` by hand |
| 30 Dec 2026 | 0 | TypeScript 6.0.3, not 7.1.2 | typescript-eslint 8.79.0 supports versions below 6.1.0 | TypeScript 7 without typed lint rules, which would drop D6 |
| 30 Dec 2026 | 0 | Each package compiles into its own `build/`, not one at the root | A package may only export files inside its own folder, so `@whose-bug/contracts` could not resolve | Relative imports between packages |
| 30 Dec 2026 | 0 | `.gitattributes` stores text with LF and never converts `vendor/` | Git on Windows would rewrite the vendored files, and every checksum would fail in a clean clone | Asking each person to change their Git settings |
| 30 Dec 2026 | 0 | `vault/worker.ts` may also import `./scan.js` | The Phase 2 prompt creates `scan.ts` as part of the worker. The table in ARCHITECTURE.md, section 3, does not list it | Leaving Phase 2 to find the lint error |
| 30 Dec 2026 | 0 | The kit is vendored at `vendor/skills/agentify-website/`, not `vendor/agentify-website/` | `conformance/site_check.mjs` imports `../skills/agentify-website/runtime/remote.js`. With the first path it stops with `ERR_MODULE_NOT_FOUND`. The Phase 0 and Phase 1 prompts are corrected | Patching the official check, which is forbidden |
| 30 Dec 2026 | 0 | Both example cards are now `"reviewed": "2026-12-30"`, not `2027-01-03` | The `bad-date` rule refused them until 2 January, and Phase 1 starts before that | Loosening the rule |
| 30 Dec 2026 | 0 | Five codes for broken schema rules, and exact meanings for the limits, in API_CONTRACTS.md, section 3 | The document named codes only for the rules beyond the schema | One code for every schema failure, which would not help a desk's author |
| 30 Dec 2026 | 0 | In `messages.ts`, the engine's result, reason, next-step and key-form types are parameters | The vault's replies use them, but contracts may import nothing and Phase 2 defines them. No code is invented here | Moving `CaseResult` into contracts |
| 30 Dec 2026 | 0 | The address check refuses a written port even when it is 443, a dot at the end of a public host, and some names beyond T9, such as `.test` and `.corp` | `desk.example.org.` is another origin for the same site, so it could pose as a second desk. The other names are never public | Refusing only the names that T9 lists |
| 30 Dec 2026 | 1 | `@playwright/test` 1.66.1, development only. It drives the installed Google Chrome, or Microsoft Edge until Chrome is installed, so no browser is downloaded | TESTING_STRATEGY.md chose Playwright. Judges use Chrome | Playwright's own Chromium, a download of a few hundred megabytes |
| 30 Dec 2026 | 1 | `desks.ts` removes MCP, REST and coded tools from a desk's network before it runs, and records `refused-action` | B18 and B19 showed that these reach other sites, or change the desk's own, with no consent card and without `actions.execute`. T8 and T19 did not cover them | Refusing the whole desk, which would lose an honest card. Editing the runtime, which is forbidden |
| 30 Dec 2026 | 1 | On this computer only, `connect-src` and `frame-src` also allow `http://localhost:*` | `https:` does not cover local desks. `check:live` compares the published policy exactly | Local HTTPS with a certificate to install. Switching the policy off in tests, which is forbidden |
| 30 Dec 2026 | 1 | `case_lead` has its own `desk_rules`: the kit's `partner_rules` without the booking parts, and without reading the case brief | The kit's text makes the agent that reads desks' cards also read the visitor's words. ARCHITECTURE.md, section 5, keeps those apart | The kit's text unchanged |
| 30 Dec 2026 | 1 | The chat panel asks no desks until Phase 4 | SECURITY_MODEL.md, section 1, has the guard scan a visitor's own words first, and the guard is Phase 4 work. Desks are asked from the page's form | Desks in the chat now, with no guard |
| 30 Dec 2026 | 1 | Default model service: OpenRouter with `google/gemma-4-31b-it:free`. Three kit warnings are expected: link slots, open peer policy, no `cruse` block | Free without a card, and the kit's own choice for it. The three are design choices | Hosted Otari, the kit's default |
| 30 Dec 2026 | 1 | `controller.ts` and `case-facts.ts` start in Phase 1, with only what asking a desk needs | The case needs one owner for its time limit and clean-up now, and these are the owners in ARCHITECTURE.md | The same code in `site.ts`, moved later |
| 30 Dec 2026 | 1 | One desk for each site in a case | The runtime's consent names a host, and our reports name an origin, so two desks on one site could not be told apart | Telling them apart by slot name, which the visitor never sees |
| 30 Dec 2026 | 1 | Header rules never overlap on Netlify, and each narrower rule on Cloudflare Pages first removes the wider one | Their documents: Cloudflare joins the values, and Netlify does not say. A joined policy would forbid framing the bridge | One set of rules for both hosts, which would be wrong on one of them |
| 30 Dec 2026 | 1 | `check:live` compares every published file with the build | It catches an old or partial upload, and a host that changes files (T15) | Checking headers only |
| 30 Dec 2026 | 1 | Gatelane moves from Netlify to its own Cloudflare Pages project. Agreed by the owner after the first live run | Netlify's free plan adds its own script to every page, the bridge too, and its upload left out `.well-known/`. REQUIREMENTS.md does not ask for separate hosting. Each project is still its own origin, so consent is still asked | Paying Netlify. Loosening `check:live`, which would hide a changed page |
| 30 Dec 2026 | 1 | The desk address box is disabled until the chat has loaded, and `check:local` also runs with a slow chat | The judges' script, or a visitor, could type a chat message into the only box on the page. That failed 2 of 5 runs on the public site, after several runs had passed | A `data-agent-check` mark, which cannot help before the chat's own box exists |
| 30 Dec 2026 | 1 | The owner accepted gate 1 before a real model had answered the main site | The free model was too busy for all six tries there after the fix. Every other check passed, a real model answered Gatelane, and Phase 2 uses no model | Waiting for a quieter time |
| 30 Dec 2026 | 2 | The owner approved eight clarifications of VERIFICATION.md with the Phase 2 plan: `applicationUses` separates "not reproduced" from "Proven, configuration", Proven for a component also needs a `raw` body, how a capture is matched to a Stripe-style delivery, steps that change nothing do not count, the exact bytes of some rewrites, any valid capture may supply the signed bytes, two more next steps, and two rewrites in a row are Ambiguous | Each rule was unclear or had two readings. The stricter reading was taken | Stopping at each one |
| 30 Dec 2026 | 2 | The oracle returns every key form that matches, not only the first | While a secret is being replaced, one header holds two valid signatures. The first match alone could prove a wrong configuration | Relying on the order in which keys are tried |
| 30 Dec 2026 | 2 | Result types and code lists live in `packages/contracts/src/result.ts` | The vault client, the report and the screens need them, and may not import the engine | Type parameters, as in Phase 0 |
| 30 Dec 2026 | 2 | Recovery also starts from the sender's copy when that copy is not signed itself | A delivery log often shows JSON tidied. The same 64 candidates, two steps and HMAC check apply | Asking for a copy that the visitor already gave |
| 30 Dec 2026 | 2 | Two reason codes beyond the rules' own words: `setting-not-confirmed` and `fits-only-after-the-change` | Ambiguous must always give its reason, and both cases had none | Leaving the reason out |
| 30 Dec 2026 | 2 | An entry capture is never asked for at the sender | It would only show what was signed | Following the table by the letter |
| 30 Dec 2026 | 2 | The vault keeps a secret as non-extractable keys, and for `scan` as one number for each 12 characters. Never as text | The scan must find a planted secret, and the text is dropped after `load` | Keeping the text for the scan |
| 30 Dec 2026 | 2 | During a run, the vault lets waiting messages in every 25 ms | Measured in Chrome: a worker that awaits many crypto calls sees no message until the end, so a scan would wait | Nothing, with a guard that waits up to 5 seconds |
| 30 Dec 2026 | 2 | The generator's shares, seed and numbers of cases are in `packages/engine/test/generator.ts`, and were committed before the first measurement. V4 repeats the first simulation's question: one change, a third of them by an unlisted part, and one entry capture. Cards there only make claims, so most documented rewrites did not run | The old simulation's code is not in the repository. Choosing shares after seeing results would make them worthless | Changing the shares until V4 passes |
| 30 Dec 2026 | 2 | With a Stripe-style header, captures that name different delivery IDs are not used together. One with a valid signature decides which ID is right, and without one they are all refused | The generated cases showed a wrong part of the route in 18 of 5,000 cases. VERIFICATION.md already said that these captures must name the same ID, but the engine checked it only for Proven | Reading the event ID from the body, which is not in the rules |
| 30 Dec 2026 | 2 | A tolerance of 0 with a Stripe-style header gives `not-evaluated` | Stripe's own library skips the time check then. Saying "too old" would contradict it | Treating 0 as a limit of 0 seconds |

## 5. Quality gate, 30 December 2026

**Result: ready to start building. Not production-ready.** Two answers are "not shown", and one is a limit that cannot be removed.

| # | Question | Answer | Basis, and what is left |
| --- | --- | --- | --- |
| 1 | Can an independent developer publish a compatible desk from the contract alone? | **Not shown, and may stay so** | The owner works alone. A session that sees only the kit will try it (I3). That tests the instructions, not another person. The entry must not claim more |
| 2 | Can the main site use that desk with no vendor-specific code? | **Yes, by design** | Joining worked in the test build. Settings from cards (C16) are new and are tested in Phase 4 |
| 3 | Can a hostile desk influence the model without changing the verdict? | **Yes, by design** | The engine has no route for text. A false card can still affect a verdict within T3's limits |
| 4 | Can evidence leak through a documented path? | **None known, by design** | The worker, key and guard controls worked in the test build. The leak suite must confirm the real one. SECURITY_MODEL.md, section 3, lists what stays exposed |
| 5 | Can the engine name the wrong component? | **Yes, sometimes** | Strongly supported was wrong in 5.3% of harsh synthetic cases. Proven was wrong in none, but a mislabelled capture can mislead it. The page says both |
| 6 | Can it recover from a failed or slow desk? | **Yes, by design** | Silent, oversized and refused desks kept the other cards in the test build |
| 7 | Can tests reproduce all four verdicts? | **Yes, by design** | Fixed inputs, no clock and no randomness. Written in Phase 2 |
| 8 | Can a new session continue without memory? | **Yes, as far as documents can show** | Paths, commands, sections and order were checked by script. Phase 0 is the first real test |
| 9 | Can it be finished in time? | **Yes, but it is tight** | 55 to 71 hours in 11 days, with one spare day and a cut list |
| 10 | Is it better than asking a chat assistant? | **Not shown yet** | The comparison runs on 9 and 10 January. No claim before then |
