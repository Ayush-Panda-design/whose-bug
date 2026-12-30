# Contracts

This file owns every shape that crosses a boundary. The card's fields are defined once, in [`contracts/behaviour-card.schema.json`](contracts/behaviour-card.schema.json). This file does not repeat them.

## 1. The desk contract

Everything an outside developer needs. A desk is compatible when all of these are true:

| # | A desk must | Checked by |
| --- | --- | --- |
| 1 | Be served over HTTPS at a public address. For local work, the checker takes `--local` | `check-desk.mjs` |
| 2 | Conform to the challenge specification: manifest, network, `links.json`, action bridge, and `Access-Control-Allow-Origin: *` | `check_partner.mjs` |
| 3 | Share a read action named `get_behaviour_card` that takes no input and lists `callerOrigins: ["*"]` | `check_partner.mjs` and `check-desk.mjs` |
| 4 | Return an object that passes the schema and the rules in section 3 | `check-desk.mjs` |
| 5 | Give its front agent that action as a tool | `check_partner.mjs` |
| 6 | Speak for one product only | Review by a person |

A desk may add agents and actions. The main site uses only `get_behaviour_card`. Its address is the folder that holds the manifest, then the network name: `https://desk.example.org/acme_desk`.

```js
actions.register({
  name: "get_behaviour_card",
  description: "Read this product's published behaviour card.",
  effect: "read",
  availability: "bridge",
  callerOrigins: ["*"],
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  execute: () => CARD
});
```

The empty input is deliberate. A call that carries nothing cannot leak anything.

`find_doc_passage` is optional: `{ "question": string, 1 to 200 characters }` returns `{ "passages": [{ "url", "quote" }] }`, at most three. It helps a person ask "where is that documented?". It never affects a verdict.

## 2. The behaviour card

Valid examples: [`examples/gatelane.json`](contracts/examples/gatelane.json) and [`examples/paylark.json`](contracts/examples/paylark.json). Both were checked against the schema.

| Field | Meaning that the schema cannot say |
| --- | --- |
| `role` | Self-declared. A mismatch with the chosen slot is shown, not corrected |
| `signing` | For senders. `null` means this product does not sign |
| `settings` | Settings that change behaviour. The page builds its questions from this list, so it needs no vendor knowledge |
| `behaviours[].when` | `always`, or one setting with one value |
| `behaviours[].rewrite` | A name from the [vocabulary](VERIFICATION.md#vocabulary). `null` means documented as **not** changing the body. For a change that the vocabulary cannot express, use a descriptive new name. It is shown and never tested |
| `source.quote` | Exact words from the page at `source.url` |
| `not_documented` | What the vendor knows it has not documented |

### Checked against the schema on 30 December 2026

Accepted: both examples, an `x-` extension, and an unknown rewrite name. Refused: a future version, an unknown field, an `http` source, a missing source, a quote over 200 characters, 41 behaviours, a wrongly shaped date, and a setting with one value.

## 3. Validator rules beyond the schema

`packages/contracts/src/validate.ts` applies the schema's rules and these. A fixture for every rule runs through both the validator and Ajv with the schema. They must agree on all schema rules, and the validator must also refuse every fixture below.

| Code | Rule |
| --- | --- |
| `too-large` | At most 32 KB as UTF-8 JSON, 8 levels deep |
| `duplicate-id` | Behaviour IDs and setting names are unique |
| `unknown-setting` | `when.setting` is listed in `settings`, and `equals` and `default` are listed values |
| `bad-date` | `reviewed` is a real date, not after tomorrow in UTC |
| `bad-text` | No control characters, line breaks, zero-width characters or direction-changing characters |
| `bad-url` | Parses, uses `https`, has no user name, password or port, and names a public host |
| `not-plain` | Plain objects and arrays only. `__proto__`, `constructor` and `prototype` are refused as keys |

A broken schema rule has one of these codes:

| Code | Rule |
| --- | --- |
| `unsupported-version` | `card` names another version, such as `behaviour-card/0.2`. Nothing else in the card is read |
| `missing-field` | A required field is absent |
| `unknown-field` | A field that the schema does not list. Only the top level may have `x-` fields |
| `wrong-type` | Text, a list, an object or `null` where the schema wants another |
| `bad-value` | The right type, but a value, length or count that the schema refuses |

What the limits mean exactly:

- 32 KB is 32,768 bytes of the card written as JSON without spaces, in UTF-8.
- The card is level 1. Each object or list inside another adds one.
- Text length counts code points, as JSON Schema does, so an emoji such as 😀 is one.
- `x-` fields count towards the size, depth and key rules. Their text is not checked, because they are left out of the result and never shown.
- `bad-text` also refuses the joiners and invisible selectors that some emoji, Persian and Indic words use. A desk writes those texts without them.
- `bad-url` uses the same check as a pasted desk address, in `address.ts`. It refuses a written port even when it is 443, and a dot at the end of the host.

The rules run in this order: `not-plain` and `too-large`, then the schema's rules, then the others. The caller passes in the current time, so one card and one time always give one result.

The validator returns `{ ok: true, card }`, a new frozen object holding only known fields, or `{ ok: false, code, path }`. `path` is a JSON Pointer such as `/behaviours/0/source/url`. It never contains a name that the card made up. The validator never returns the refused value, never runs code from the card and never throws because of one.

## 4. How the page treats each kind of card

| Case | Behaviour |
| --- | --- |
| **Current version** | Read `behaviour-card/0.1` |
| **Older version** | None exists yet. When `0.2` ships, the `0.1` reader stays, for at least one year |
| **Unsupported future version** | "No statement", `unsupported-version`, naming the versions we read. Never read on a best-effort basis |
| **Invalid** | "No statement", `invalid-card`. A card is never repaired or partly accepted |
| **Partly supported:** unknown rewrite, format or scheme | Valid. That item is shown as "documented, not tested". If it is active or unconfirmed, it blocks Strongly supported |
| **Missing documentation source** | Invalid, because `source` is required |
| **Source on another site** | Allowed, and shown. The page cannot open the source to check it, so it says "quote not checked by this page" |
| **Two desks claim the same product** | Both are shown with their hosts. Only the desk that the visitor linked to a component counts for it |
| **Two behaviours of one card conflict** for the same setting | Both are tested. If both fit, the result is Ambiguous |
| **Card changes between requests** in one case | "No statement", `changed-during-case`. The first card's SHA-256 is kept for the comparison |
| **Card older than 180 days** | Used, with a warning beside each claim |

### Version rules

- `0.1` is frozen when Phase 3 ends. Later changes need a new version string.
- Any new field or meaning is a new version. Optional extras go in `x-` fields, which the page ignores.
- New rewrite names do not need a new version. Older pages show them as "not tested".

## 5. Statements

The engine never sees a receipt or raw card. `statements.ts` makes this from a receipt whose action name is `get_behaviour_card`, whose origin is a chosen desk, and whose status is `succeeded`:

```ts
type Statement =
  | { status: "stated"; component: string; deskOrigin: string;
      cardDigest: string; readAt: number; card: BehaviourCard }
  | { status: "none"; component: string; deskOrigin: string | null; reason: NoStatementReason };
```

`NoStatementReason` is the list in [ARCHITECTURE.md](ARCHITECTURE.md#8-failure-handling), plus `no-desk` for a component without one. Model text has no field here, so rule 2 holds by type and by test.

## 6. Main site actions

Agents see these. Each returns fixed fields and never evidence.

| Action | Input | Output |
| --- | --- | --- |
| `get_case_brief` | None | `{ components: [{ name, role, desk }], settings: [{ component, name, values, confirmed }], evidence: { senderCopy, captures, fidelity }, description }`. Evidence holds counts and yes or no only. `description` is empty in no-key mode |
| `suggest_settings` | `{ suggestions: [{ component, name, value }] }`, at most 20 | `{ accepted: number }`. Only names and values from a valid card. Shown unticked |
| `run_checks` | None | `{ state, verdict, kind, component, reasons: ReasonCode[], nextStep: NextStepCode }`, or `{ state: "waiting-for-settings" }` |

The runtime adds the prefix `website_` to the names that agents see. No main site action is shared with other sites.

## 7. Vault messages

Typed requests with an ID, and one reply each: `{ id, ok: true, value }` or `{ id, ok: false, code }`.

| Message | Input | Reply |
| --- | --- | --- |
| `load` | Case ID, bytes, headers, secrets, sender copy, captures | Lengths, scheme found, key forms tried |
| `run` | Case ID, statements, confirmed settings, `chainComplete`, tolerance, `applicationUses` | `CaseResult` |
| `window` | Which body, start, length up to 4,096 | Bytes, for the evidence view |
| `scan` | Outgoing text up to 256 KB | `{ found: boolean }` |
| `clear` | None | Done. The page's client calls `terminate()` instead, which does the same at once, even during a run |

The codes are `VAULT_CODES` in `packages/contracts/src/messages.ts`. New evidence ends a run on the old evidence. An unknown message or case ID is refused. No message returns the secret, the keys or a whole body.

## 8. Engine interface

```ts
type Oracle = (candidate: Uint8Array) => Promise<readonly KeyForm[]>;
function investigate(input: CaseInput, matches: Oracle): Promise<CaseResult>;
```

`CaseInput` follows [VERIFICATION.md, section 2](VERIFICATION.md#2-inputs-defined-exactly). **It has no secret field.** The oracle returns every key form that matches, and an empty list for none. While a secret is being replaced, one header holds a signature for each, and the first match alone would blame the wrong one. `CaseResult` holds the case status, the four findings, verdict, kind, component or segment, reason codes, tests tried, missing evidence and next step. Text for the screen is made from codes in the main site, so the engine returns no sentences.

## 9. Export

Markdown with the verdict, kind, reasons, components, desk hosts, card versions and dates, confirmed setting values, tests tried and limits. It contains no body, header, secret, delivery ID, description or hash. A hash of a guessable body can be reversed by trying options, so the first plan's optional hash is removed.
