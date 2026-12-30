# Verification: what earns each verdict

This file owns the engine's rules. Code, tests, screens and agent instructions must match it.

## 1. Four different questions

The first plan mixed these together. They are separate findings, and each has its own evidence.

| # | Question | Finding |
| --- | --- | --- |
| 1 | Does the signature fail on the received bytes? | `signature` |
| 2 | Would a different secret, key format or scheme make it pass? | `configuration` |
| 3 | Did the body change after it was signed? | `body` |
| 4 | Where did it change? | `location`: unknown, a segment, or a component |

**A matching rewrite answers none of them alone.** It shows that a component could have made the change, not that it did.

## 2. Inputs, defined exactly

| Input | Meaning | Rule |
| --- | --- | --- |
| `received` | Bytes the application got, as pasted or loaded from a file | A file or base64 keeps bytes exactly. Pasted text cannot show line-ending or encoding changes, so the page says so and `receivedFidelity` starts at `unknown` |
| `receivedFidelity` | `raw`: captured before any parser. `parsed`: after one. `unknown` | Replaces `capturedBeforeParsing`. Anything but `raw` caps `location` at Ambiguous, and adds the application to the suspects |
| `receivedAt` | When the application received this delivery | Never the current time. If absent, the timestamp check is `not-evaluated` |
| `components` | Ordered list from sender to application | One to six. Each has a desk or "no desk" |
| `chainComplete` | The visitor's statement that every part handling the body is listed | `yes`, `no` or `unsure`. **It can lower a verdict, never raise one.** The code cannot check it, and the page says so |
| `senderCopy` | The sender's logged body | Used only if the signature validates on it |
| `captures[]` | Component, side (`entry` or `exit`), bytes, tool label, delivery ID and timestamp | Must match this delivery. Any other delivery is refused with a reason |
| `settings` | Values the visitor confirmed, from the names on the cards | Unconfirmed settings count as unknown |
| `applicationUses` | The secret and key form that the application is set to, if the visitor knows | If absent, the first secret with the key form that the header's scheme uses |

## 3. Signature schemes

These are two formats, never one with options. Checked in the source of both official libraries on 30 December 2026.

| | Standard Webhooks v1 | Stripe-style |
| --- | --- | --- |
| Name on a card | `standard-webhooks.v1` | `timestamp-body.v1` |
| Signed content | `id.timestamp.body` | `timestamp.body` |
| Headers | `webhook-id`, `webhook-timestamp`, `webhook-signature` | One header: `t=…,v1=…` |
| Signature text | Base64, `v1,` prefix, separated by spaces | Lowercase hex, several `v1=` allowed |
| Key | **Base64-decoded text after `whsec_`** | **The whole `whsec_…` string as UTF-8** |
| Timestamp limit | Rejects too old and too new | Rejects too old only |

Both use the `whsec_` prefix with different keys, so a secret can look right and fail. The engine tries both key forms and names the one that works.

- The default tolerance is 300 seconds, and the visitor may change it. With a tolerance of 0, Stripe's own library does not check the time, so the timestamp check of a Stripe-style header is then `not-evaluated`.
- Every signature in the header is tried against every key form.
- Asymmetric entries (`v1a`, `v2a`) return `unsupported-scheme`.
- Signatures are compared without stopping at the first difference. This runs on the visitor's own machine, so timing attacks are not a real risk here. It is good practice, not a security claim.

## 4. Finding the signed bytes

A candidate counts only if its HMAC equals a signature in the header. **No candidate is ever shown, stored or used without that match.** Sources, in order:

1. `senderCopy`
2. A capture, from either side, in route order
3. Recovery: undo a documented or common rewrite, or rebuild the sender's documented format

Recovery is limited to 64 candidates and two steps. It works when no information was lost. From about 20,000 synthetic bodies:

| Change | Recovered from the received body alone |
| --- | --- |
| Spacing or escaping, values kept | 100% |
| Newline added at the end | 100% |
| Empty fields dropped | 21% |
| Read and rewritten by JavaScript | 5% |
| Keys sorted | 1% |

These are synthetic and harsher than ordinary traffic. If nothing matches, the result is "signed bytes unknown", not a guess.

### Reading captures

- A capture with a valid signature clears every component before that point.
- If an earlier capture fails and a later one is valid, the earlier tool altered its copy. That capture is set aside with the reason `capture-conflict`.
- If two copies claim the same point and differ, neither is used.
- **For this delivery** means the same timestamp as the header, and the same ID when the header has one. A Stripe-style header has none, so there the captures must name the same delivery ID as each other. If they do not, one with a valid signature shows which ID is right, and the others are refused. If none is valid, all of them are refused.

## 5. Verdict rules

Evaluate from the top. The first match is the verdict.

### Case status, before any verdict

| Status | When |
| --- | --- |
| `cannot-check` | A header, secret or supported scheme is missing |
| `not-reproduced` | The signature is valid the way the application checks it (`applicationUses`), and the timestamp is in range or not evaluated. The page says "This signature is valid here" and suggests checking the application's code. It is not one of the four verdicts |

### Proven

| Kind | All of these | Wording |
| --- | --- | --- |
| **Configuration** | The received bytes are valid with a supplied secret under some key form or scheme, but not the way the application checks them (`applicationUses`) | "The body is intact. It was signed with secret 2, using the decoded key" |
| **Timing** | The signature is valid, `receivedAt` is known, and the age is outside the tolerance | "Valid signature, 412 seconds old on arrival" |
| **Component** | (a) `entry` and `exit` captures at one component, (b) made by the **same tool**, (c) for this delivery, (d) the entry capture's signature is valid, (e) the exit capture's is not, (f) `receivedFidelity` is `raw`, because section 2 caps anything else at Ambiguous | "The body changed inside Gatelane, according to your two captures" |

**Proven for a configuration is not Proven for a component.** The first shows that the bytes are intact and how they were signed. It does not show what the application is set to, unless the visitor said so. The report always prints which kind it is.

A vendor's card, a matching rewrite or a model's explanation can never produce Proven.

### Strongly supported

Every one of these, for component X:

1. The signed bytes are known and differ from the received bytes.
2. `receivedFidelity` is `raw`.
3. An entry capture at X has a valid signature, so the body was intact on arrival.
4. A documented rewrite of X, for a confirmed setting, turns the signed bytes into exactly the received bytes.
5. No other single rewrite, or sequence of two, among components from X onward does the same.
6. Every listed component from X onward has a valid statement with no untestable behaviour that is active or unconfirmed.
7. `chainComplete` is `yes`.

In rule 5, a step counts only if it changes the bytes. A rewrite whose setting is not confirmed counts as a possible explanation. One that a confirmed setting switches off does not. Steps follow the route, and two behaviours of one component are tried in both orders.

Wording: "This matches Gatelane's documented body logging, and the body was intact when it reached Gatelane."

### Ambiguous

The signed bytes are known, they differ from the received bytes, and at least one of these holds, without meeting the rules above:

- at least one documented rewrite fits, or two of them in a row
- captures narrow the change to part of the route

Wording always gives the reason: "Fits Gatelane. Nothing shows whether the body was already changed on arrival." If the two captures come from different tools, name the segment and never the component.

### Not proven

Everything else. The signed bytes are unknown, or nothing explains the change. Name the one item that would help most.

### Next step

The first row that matches, and whose item is not already supplied.

| Situation | Ask for |
| --- | --- |
| Signed bytes unknown | The sender's delivery log for this ID |
| One rewrite fits, no capture | An entry capture at that component |
| Entry capture valid | An exit capture from the same tool |
| Captures from two tools | Both captures from one tool |
| `parsed` or `unknown` body | The raw body, before the framework reads it |
| No rewrite fits, or several do | An entry capture that splits what is left: at the last component that fits, or else at the middle one |
| The change lies outside every listed component | The part that is missing from the list |

## 6. Why the rules changed

The first plan gave Strongly supported to a unique match when the visitor said the list was complete. That trusts the one thing visitors often get wrong. A simulation let an unlisted part cause some of the changes. Percentages are how often a named component was wrong.

| Rule | 33% unlisted | 10% unlisted | 0% |
| --- | --- | --- | --- |
| First plan: unique match, visitor says complete | 18.0% | 4.9% | 0% |
| **New Strongly supported: match plus intact on arrival** | **5.3%** | **1.3%** | **0%** |
| Match plus changed on leaving | 14.1% | 3.7% | 0% |

A second simulation, at 33% unlisted, tested captures whose tool sometimes re-serialises what it logs.

| Rule | Tools re-serialise 10% | 50% |
| --- | --- | --- |
| First plan's Proven: two captures at face value | 3.9% | 26.1% |
| The same, and the exit copy matches bytes seen later | 3.0% | 22.3% |
| **New Proven: one tool, entry signature valid** | **0.0%** | **0.0%** |

Each figure uses 40,000 synthetic cases. They compare rules. They are **not** real-world error rates.

**Trade-off:** the new rules name a component less often. In the second simulation Proven was reached in 54% and 30% of cases. Many visitors will first see Ambiguous with a clear request for one capture.

### What can still go wrong

- **Strongly supported can be wrong.** An unlisted part after X can make the same change. The report says so every time.
- **Proven depends on the captures.** A mislabelled capture, a tool that alters only the exit copy, or a hidden part between the two capture points would mislead it. The report prints this next to the verdict.
- **Documentation can be out of date.** A rewrite may match for a different reason.
- **A Stripe-style header does not say which delivery it belongs to.** If the only capture is from another delivery that was sent in the same second, the engine cannot see that, and the part of the route that it names is wrong. It can never lead to Proven or Strongly supported, because both need a capture with a valid signature.
- **A capture tool that tidies JSON can hide an earlier change.** Its copy may look intact on arrival when the body was not, and Strongly supported may then name the wrong component, even when every part is listed. Proven is not affected if the tool treats both sides alike. This is measured and published separately from V3.

## 7. Byte rules

- Work on `Uint8Array`. Decode with a fatal UTF-8 decoder. Invalid UTF-8 is a finding, not an error.
- Never use `JSON.parse` on evidence. The lossless reader keeps the original text of numbers and strings, key order, duplicate keys and spacing.
- A byte order mark, CRLF and a final newline are bytes like any others, and each has a named rewrite.
- Unicode is never normalised.
- Limits: 256 KB per body, 64 levels of nesting, 20,000 values, 64 recovery candidates and 5 seconds per case. Over a limit is `cannot-check` with a reason.

### Vocabulary

| Kind | Names |
| --- | --- |
| Rewrites | `json.compact`, `json.spaced`, `json.spaced-ascii`, `json.js-roundtrip`, `json.sorted-keys`, `json.drop-nulls`, `text.add-trailing-newline`, `text.strip-trailing-newline`, `text.crlf-to-lf`, `text.strip-bom` |
| Sender formats | `json.compact`, `json.spaced-ascii`, `json.compact-ascii-slash` |
| Schemes | `standard-webhooks.v1`, `timestamp-body.v1` |

- Every JSON rewrite writes compact output, except the two named `spaced`.
- `spaced` puts one space after each comma and colon.
- `ascii` escapes every non-ASCII character as lowercase `\uXXXX`. `slash` also writes `/` as `\/`.
- `json.sorted-keys` sorts by UTF-16 code unit at every level.
- JSON rewrites and formats write each string as JavaScript does, with the fewest escapes. So `\u00e9` becomes `é`, unless the name says `ascii`. Numbers keep their original text.
- `json.drop-nulls` removes object fields whose value is `null`, at every level. List items stay.
- `text.add-trailing-newline` adds one line feed. `text.strip-trailing-newline` removes one, with the carriage return before it if there is one.
- A JSON rewrite does not apply to a body that is not strict JSON, and a byte order mark makes it not strict. It then changes nothing.
- Only `json.js-roundtrip` may lose number detail, merge duplicate keys or reorder keys, because it imitates JavaScript.

## 8. Reproducibility

The same input always gives the same result. The engine has no clock, randomness, network or storage. `receivedAt` is an input, and results list every test tried in a fixed order.
