# Architecture

This file owns structure, module ownership, data flow and failure handling.

## 1. Overview

Four static sites that we publish, any number that others publish, and one browser tab. There is no server of ours.

```mermaid
flowchart LR
  subgraph TAB["Visitor's tab, main site origin"]
    UI["Page: setup, evidence, verdict"]
    CTRL["Case controller"]
    RT["Official runtime: Case Lead, Intake Reader, desk agents"]
    GATE["Statement gate"]
    GUARD["Egress guard"]
    subgraph W["Vault worker, no network"]
      VAULT["Evidence and keys"]
      ENG["Verification engine"]
    end
    UI --> CTRL
    CTRL --> RT
    RT -->|"receipts"| GATE
    GATE -->|"statements"| CTRL
    CTRL -->|"statements, settings"| ENG
    UI -->|"evidence, one way"| VAULT
    VAULT --- ENG
    ENG -->|"result without evidence"| CTRL
    RT --> GUARD
    GUARD -->|"scan request"| VAULT
  end
  GUARD <--> D["Desk sites: ours and pasted"]
  GUARD <--> M["Visitor's model service, key mode only"]
```

## 2. Trust boundaries

| Boundary | Crosses it | Never crosses it |
| --- | --- | --- |
| Page to vault worker | Evidence in. Findings, positions and short byte windows for the evidence view out | The secret, in any form, on the way out |
| Page to desk site | Agent request text, and an action call with no arguments | Evidence, the visitor's description, settings |
| Page to model service | Component names, card text, setting names and values, verdict summary, and the visitor's own words | Evidence |
| Desk site to page | Manifest, network, card, documentation passage. All untrusted | Code. The runtime treats networks as data |
| Page to disk | Theme choice. In key mode, the runtime's own key storage | Cases, evidence, reports, desk links |

## 3. Modules and owners

One owner per responsibility. Lint rules enforce the import column.

| Module | Owns | May import | Phase |
| --- | --- | --- | --- |
| `packages/contracts` | Vocabulary, card types, validator, address rules, action and message types | Nothing | 0 |
| `packages/engine` | Signatures, lossless JSON, rewrites, recovery, verdicts | `contracts` | 2 |
| `sites/main/src/vault/worker.ts` | Evidence, imported keys, running the engine, scanning text for evidence. A policy probe in Phase 1 | `contracts`, `engine` | 1, 2 |
| `sites/main/src/vault/client.ts` | Typed messages to the worker. The only way in | `contracts` | 2 |
| `sites/main/src/investigation/controller.ts` | Case state, time limits, stopping. In Phase 1, only asking the desks | Modules in this folder, `vault/client` | 1, 4 |
| `…/investigation/desks.ts` | Desk addresses, slots, link clean-up, and removing a desk's MCP, REST and coded tools | `contracts` | 1 |
| `…/investigation/consent.ts` | Decisions about each contact | `contracts` | 1 |
| `…/investigation/receipts.ts` | Capturing results of `get_behaviour_card`, and refusing every other action on another site during a case | `contracts` | 1 |
| `…/investigation/statements.ts` | Turning receipts into statements | `contracts` | 4 |
| `…/investigation/egress-guard.ts` | Stopping evidence in outgoing requests | `vault/client` | 4 |
| `…/investigation/run-log.ts` | Safe events | `contracts` | 4 |
| `…/investigation/report.ts` | Summary for agents, export text | `contracts` | 4 |
| `…/investigation/limits.ts` | Every number: times, sizes, counts | Nothing | 1 |
| `sites/main/src/case-facts.ts` | Components, confirmed settings, description. Fixed sample facts in Phase 1 | `contracts` | 1, 4 |
| `sites/main/src/site-actions.ts` | The main site's agent actions | `case-facts`, `report`, runtime types | 1 |
| `sites/main/src/samples/` | Four sample cases | `contracts` | 4 |
| `sites/main/src/views/`, `ui/` | Everything on screen | `controller`, `vault/client` | 5 |
| `sites/<desk>/` | One vendor's card, passages and page | `contracts` types only | 1, 3 |
| `kit/desk-template/` | What an outside developer copies, and the checker | Nothing from `sites/` | 1, 3 |

No desk imports from another site. The main site names no vendor outside `samples/`.

## 4. The vault worker

**Why a worker:** in one page, "only the engine may read the vault" is a promise that any script could break. A worker has its own memory. Its script is served with a policy that allows no network, so evidence cannot be sent from it.

Tested on 30 December in Chrome: requests from the worker failed, including to its own origin, and exporting a key was refused.

- **In:** `load` transfers bytes and the secret. The worker imports every key form as a non-extractable key, then drops its copy of the string. The page clears the input field.
- **Engine inside:** the engine receives a function, `matches(candidate) → key form | null`. It never receives a secret. This resolves the conflict in the first plan, where `CaseInput` held secrets.
- **Out:** results with positions, lengths and reason codes. The evidence view asks for windows of at most 4 KB. No message returns the secret.
- **Stop:** `terminate()` ends work at once and destroys the evidence.

What this does **not** protect is in [SECURITY_MODEL.md](SECURITY_MODEL.md), section 3.

## 5. Agents

| Agent | Site | Task | Actions | Sees |
| --- | --- | --- | --- | --- |
| `case_lead` | Main | Ask each chosen desk once, call the reader, request the checks, explain the result | `website_run_checks` | Component names, card text, verdict summary |
| `intake_reader` | Main | Suggest settings from the visitor's description | `website_get_case_brief`, `website_suggest_settings` | Description, setting names from cards |
| `<vendor>_agent` | Its own desk | Answer for one product | `get_behaviour_card`, `find_doc_passage` | Its own card and passages |

The engine is code. Never call it an agent.

- **A model skips a desk:** the controller compares chosen desks with receipts. A gap is "no statement: not asked", with **Ask again**.
- **A model never calls the checks:** nothing is lost. The controller runs the engine itself after every turn. The action only returns a summary.
- **A model contradicts the verdict:** the verdict box comes from code. The explanation is labelled "AI explanation" and may be wrong.
- **Desks disagree:** both statements go to the engine. The model does not choose between them.
- **A suggested setting:** shown unticked. Only the visitor confirms it.

### Two modes

| | No key, the default | Visitor's key |
| --- | --- | --- |
| Router | `browser://mock`, from a second manifest in `/keyless/` | The visitor's service |
| Who chooses calls | A fixed script: each tool once, in order | The model |
| Consent, desks, cards, engine | Real | Real |
| Explanation | Fixed text built from reason codes | Model text, labelled |
| `website_suggest_settings` | Removed, because a script cannot read a description | Available |
| Label on screen | "Scripted, no AI model" | Service and model name |

## 6. One investigation

```mermaid
sequenceDiagram
  participant V as Visitor
  participant C as Controller
  participant R as Runtime and agents
  participant D as Desk site
  participant W as Vault worker
  V->>W: Evidence
  V->>C: Components and desk addresses
  C->>C: Check addresses, bind slots, drop empty ones
  C->>R: Run the turn
  R->>V: Consent: site, exact text
  V->>R: Allow
  R->>D: Manifest, network, bridge
  R->>D: get_behaviour_card, no arguments
  D-->>R: Card
  R-->>C: Receipt
  C->>C: Validate, build statement
  C->>V: Settings named on the cards
  V->>C: Confirm settings
  C->>W: Statements, settings, case ID
  W-->>C: Result
  C-->>V: Verdict with evidence
```

**Settings come after the cards.** The first plan asked visitors to confirm settings before any card arrived. That only works if the site already knows each vendor's settings, which breaks open joining. Changing a setting reruns the engine and contacts nobody.

### States

```mermaid
stateDiagram-v2
  [*] --> editing
  editing --> asking: ask the desks
  editing --> checking: no desk chosen
  asking --> confirming: every desk answered, failed or timed out
  asking --> stopped: Stop
  confirming --> checking: settings confirmed or skipped
  checking --> done
  checking --> failed: engine limit or worker error
  done --> checking: evidence or setting changed
  done --> asking: ask one desk again
  stopped --> editing
  failed --> editing
```

Any transition not shown is refused and logged.

## 7. How an unknown desk joins

1. A developer copies `kit/desk-template/`, edits the card and passages, and publishes the folder on any HTTPS host.
2. They run `check-desk.mjs` against the public address.
3. A visitor pastes that address, for example `https://desk.example.org/acme_desk`.
4. `desks.ts` checks the address and binds it to a free slot. The network file declares four slots and no vendors.
5. After consent, the runtime loads the desk, and the statement gate reads its card.
6. The engine uses the card's names from the shared vocabulary.

**A site that is not a desk** can be pasted too. During a case, `receipts.ts` refuses every action on another origin except `get_behaviour_card`, before it runs. The visitor sees "not a desk", and nothing on that site is changed.

No step edits, rebuilds or redeploys the main site. A test enforces this by adding a desk whose address and vendor name appear nowhere in the built main site.

**Identity is the origin.** The page shows the full host and the card's own claim side by side. It never says a vendor is verified.

## 8. Failure handling

Every failure becomes a statement status with a reason. Nothing retries by itself.

| Situation | Reason code | What the visitor sees |
| --- | --- | --- |
| Consent refused | `declined` | "You chose not to ask this desk" |
| Address unreachable or not a network | `unreachable` | Address and **Ask again** |
| Bridge blocked | `bridge-failed` | After about 10 seconds. Pop-ups are refused |
| No answer within 45 seconds | `timed-out` | Other desks' answers are kept |
| No `get_behaviour_card` action | `not-a-desk` | "This site works, but does not publish a card" |
| Card breaks the contract | `invalid-card` | Which rule failed, never the raw value |
| Card version not supported | `unsupported-version` | Version found, versions read |
| Card differs from the first one read in this case | `changed-during-case` | Neither card is used |
| Model skipped the desk | `not-asked` | **Ask again** |
| Model service failed | None, not a desk failure | Verdict still appears. Offer scripted mode |

- **Time:** 45 seconds for all desks together, not counting time spent on consent cards. 5 seconds for the engine.
- **Ask again:** one desk, one press, and consent again.
- **Duplicates:** an identical second card is ignored.
- **Stopping:** the runtime has no cancel call. Stop refuses new consent, blocks new requests through the guard, and ignores late results. A desk request already sent may still finish.
- **Late results:** each run has a case ID. A result with another ID is dropped.
- **One case at a time** per tab. Tabs do not share anything.
- **Refresh:** the case is lost by design. The page warns before leaving.
- **Offline:** the engine still works without desks and gives `signature`, `configuration` and `body` findings.
- **Unexpected error:** the page shows a reason code and keeps the evidence, so the visitor can try again.

## 9. Safe events

`run-log.ts` records time, case ID, event name, desk host, reason code, duration and byte counts. It accepts only those fields, typed as numbers, known codes or hosts, so there is no free-text field to leak into. The log stays in memory and feeds the details drawer. `console` is not used in production code, and lint enforces that.

## 10. Repository

```text
whose-bug/
  CLAUDE.md
  docs/                     documents, contracts/, conformance reports
  vendor/                   official kit and check, unchanged, UPSTREAM.json
  packages/contracts/       types, validator, vocabulary
  packages/engine/          signatures, lossless JSON, rewrites, verdicts
  sites/main/               page, vault, controller, network, keyless/
  sites/paylark/  sites/gatelane/  sites/hostwell/
  kit/desk-template/        for outside developers
  tests/e2e/  tests/hostile-desk/
  evaluation/               cases, generator, baseline, results
  scripts/                  build, serve, checks
  deploy.config.json        public addresses
  dist/                     built sites, not committed
```

**Build:** `tsc` writes one module per file. Browsers cannot resolve a name such as `@whose-bug/engine`, import maps do not reach workers, and our script policy blocks inline ones. So `scripts/build.mjs` copies compiled packages into `dist/main/lib/`, rewrites those two names to relative paths, and fails if any other bare import remains.

## 11. Limits to know about

| Limit | Now or later |
| --- | --- |
| The main site's host is a single point of failure during judging | Now: a rehearsed spare host |
| At most four desks per case, from the runtime's limit | Accept |
| Origin shows who hosts a card, not who wrote it | Later: signed cards |
| One tab, one case, no saving | Accept, for privacy |
| The page itself sees typed evidence before the worker does | Now: documented. Later: a separate origin |
| New schemes and rewrites need a new release | Accept. Desks can never send code |
