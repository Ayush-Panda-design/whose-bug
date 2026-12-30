# Blueprint: product, scope and experience

Version 2, 30 December 2026. This file owns the product: who it is for, what is in, what it looks like and how it is demonstrated. Technical detail lives in the linked documents.

## 1. The product

**Whose Bug? answers one question: why did this webhook's signature fail, and what does the evidence say about where the body changed?**

A payment provider signs a request. A gateway passes it on. An application checks the signature, and it fails. Each vendor's logs look healthy, so nobody owns the problem.

The developer opens one page, adds the failing request, and approves which vendor desks to ask. Each desk is a small agent that its own vendor publishes. It returns a **behaviour card**: documented behaviour with a link and a quote. Code in the browser then tests the claims against the real bytes and returns one of four verdicts.

| Verdict | Plain meaning |
| --- | --- |
| **Proven** | The bytes or the configuration show it directly |
| **Strongly supported** | One explanation fits, and the body was intact when it reached that component |
| **Ambiguous** | More than one explanation is still possible |
| **Not proven** | The evidence does not show what happened |

The exact conditions are in [VERIFICATION.md](VERIFICATION.md).

## 2. Who it is for

- **Main user:** a backend developer whose webhook fails after passing through at least one other product.
- **Second user:** a vendor's support engineer who wants to answer "is it us?" once, in public, with a source.
- **Judge:** someone with two minutes, no model key and no webhook. The sample case must work for them in one click.

Whether this problem is frequent is **unknown**. Stripe documents it and forum threads describe it, but no survey was found. The interviews in Phase 7 are there to test this.

## 3. What is different

1. **Claims become tests.** A desk says "we re-encode bodies when logging is on". The page applies that change and checks whether the result matches.
2. **Vendors own their statements.** Nobody has to maintain a central list of every product's behaviour.
3. **It can say "I don't know".** A confident wrong answer sends a developer to the wrong vendor.
4. **The secret stays put.** Pasting a webhook secret into a chat assistant shares it. Here it goes to a worker with no network access.

Agents are not needed for the arithmetic. They are needed because each vendor should answer for its own product. Say this plainly if asked.

## 4. Scope

| In | Out for this entry |
| --- | --- |
| HMAC-SHA256 with two separate schemes: Standard Webhooks v1 and Stripe-style | Asymmetric signatures and other algorithms, reported as "unsupported" |
| JSON bodies up to 256 KB | XML, form data, binary |
| Changed body, wrong secret, wrong key format, old timestamp | Timeouts, retries, OAuth |
| Three fictional desks, plus any pasted desk, up to four per case | A vendor directory or ranking |
| Four verdicts, reasons and one next step | Automatic fixes |
| Text report without evidence | Accounts, saved cases, billing |
| No-key mode, and the visitor's own model key | A model that we pay for |

**Fictional vendors:** Paylark sends the webhook, Gatelane is the gateway, Hostwell runs the application. Real vendor names appear nowhere in the product or video.

### Post-hackathon work

Good ideas that would put the deadline at risk:

- signed cards that prove who published them
- a second card version and migration tools
- desks for real vendors, written with those vendors
- saved cases, team sharing and a command-line capture tool
- asymmetric signature schemes
- isolating the page from the vault by a second origin

## 5. Sample cases

Three samples are one incident with more evidence each time. That shows the main idea better than four unrelated cases.

| # | Sample | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | Gatelane incident | Sender's copy and received body | **Ambiguous:** fits Gatelane, but nothing rules out a part you did not list |
| 2 | Same, plus one capture | The body was intact on arrival at Gatelane | **Strongly supported:** Gatelane's body logging |
| 3 | Same, plus the second capture | Entry and exit captured by one tool | **Proven:** the body changed inside Gatelane |
| 4 | Sorted keys | No sender copy | **Not proven**, and it names the missing item |

Samples use the live desks and the same engine as a real case. The page labels them as sample data.

## 6. The five experiences

The first plan listed ten screens. They are now one page with four steps and one drawer. The evidence step gets the most design time.

| Experience | Purpose | Must show |
| --- | --- | --- |
| **1. Start** | Understand the product in 30 seconds | One sentence, a drawing of a request passing three vendors, **Open a sample case**, **Use my own webhook** |
| **2. Set up the case** | Give the facts | Components in order, evidence fields, desk addresses, and "What stays here" |
| **3. Ask the desks** | Consent and progress | Full address, exact text to be sent, one lane per desk, and the settings that cards ask you to confirm |
| **4. Evidence and verdict** | The answer | The two bodies side by side with changes marked, the verdict in words, each claim beside its test, the next step, export |
| **Details drawer** | Trust | Sites contacted, cards returned, tests tried, and how signatures work |

Rules for all of them:

- The engine's verdict and the model's explanation sit in separate, labelled boxes. The verdict never waits for the model.
- Verdicts use a word and a shape, never colour alone.
- Lanes show real events, never timers.
- Full keyboard use, visible focus, WCAG AA contrast, both themes, and no page scroll sideways at 360 pixels.
- Reduced-motion settings are respected.
- The kit's chat panel stays, titled "Ask the case lead", because key users and the judges' script need it.

**Look:** a lab notebook. Thin rules, one accent colour, a sans-serif for text and a monospaced face for bytes, both served from the site.

## 7. Demo, 1 minute 50 seconds

| Time | On screen | Shows |
| --- | --- | --- |
| 0:00 | You, then "Signature invalid" | Three vendors, nobody responsible |
| 0:12 | Sample 1. Paste the fourth desk's address | An agent the live site was not built with |
| 0:28 | Consent, with "What stays here" | Permission and privacy |
| 0:40 | Lanes fill, drawer open | Calls across real sites |
| 0:55 | "Ambiguous: this fits Gatelane, but it is not enough" | It does not guess |
| 1:08 | Add one capture: "Strongly supported". Add the second: "Proven" | Evidence changes the verdict |
| 1:28 | Sample 4: "Not proven" | Honesty |
| 1:36 | The desk kit, then a stranger's site answering "not a desk" | Open to anyone, and safe with strangers |

Say that you made all four desks. Record it live in a browser with captions. You must explain the project yourself.

## 8. Technology

**TypeScript compiled by `tsc` into browser modules, on static hosts, with the official runtime copied in unchanged.** Reasons and rejected options are in [DECISIONS.md](DECISIONS.md).

| Need | Choice |
| --- | --- |
| Interface | HTML, CSS and TypeScript, no framework |
| Agents | The kit's `runtime/`, unmodified |
| Evidence isolation | One dedicated Web Worker |
| Static checks | `tsc` strict, typescript-eslint |
| Tests | `node:test`, fast-check, Playwright, axe, and Ajv in tests only |
| Hosting | Three free static hosts and GitHub Actions |

Development needs Node.js 22 or newer and Google Chrome. Nothing needs payment. A model key is optional.

## 9. Success

The entry succeeds if all of these are true on 10 January:

1. Every site passes the judges' script.
2. A fourth desk, made from a copy of the kit and unknown to the live main site, joins by address. A stranger's agentic site is handled safely.
3. Four samples give four expected verdicts on live sites with no key.
4. The leak suite finds nothing outside the vault.
5. The evaluation is published, including results that look bad.
