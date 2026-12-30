# Security model

This file owns the data policy, threats and controls. "Enforced by" names the mechanism. "Tested by" names the test. **A control without both is a plan, not a property.** Phase 1 implements consent, T5, T6, T8, T9, T11, T18 and T19 as far as asking a desk needs them, and the policies in section 4. The vault, the guard, the engine and the statement gate do not exist yet. Items marked † were tried in a throwaway build on 30 December 2026.

## 1. Data policy

| Class | Desk | Model, key mode | Log | Disk | Export |
| --- | --- | --- | --- | --- | --- |
| Signing secret | Never | Never | Never | Never | Never |
| Body, signature headers, captures | Never | Never | Sizes only | Never | Never |
| Visitor's description | Never | Yes, after a notice | Never | Never | Never |
| Component and setting names and values | Never | Yes | Codes only | Never | Yes |
| Card text and quotes | Owns it | Yes | Never | Never | Yes |
| Verdict and reasons | Never | Summary | Codes | Never | Yes |

In a case, the request text sent to a desk is fixed: "Please share your behaviour card for this product." It fits the 140 characters that a consent card shows. A model could write something else, so the consent step refuses any other text during a case. In the chat panel, where visitors ask their own questions, the consent card shows the exact text and the guard scans it first.

## 2. Rules and how they hold

| Rule | Enforced by | Tested by |
| --- | --- | --- |
| Evidence lives in the vault only | Worker memory. The page passes input straight to it and clears the field | Leak suite: unique markers in body, headers, secret and captures, searched in requests, storage, logs, DOM after clearing, and export |
| The vault cannot use the network † | The worker script's own response header: `default-src 'none'; script-src 'self'` | `fetch` from the worker fails, on local and live sites |
| The secret cannot be read back † | Non-extractable keys. No message returns it | `exportKey` is refused. A contract test covers every reply |
| Evidence stays out of agent and model requests † | No action returns it. The egress guard scans outgoing text for 12 or more matching characters. Text already published on a card is allowed | Leak suite, plus a planted leak that the guard must stop |
| The engine never reads model text | `Statement` has no such field. Lint blocks imports | A run where the model claims another verdict gives the same result |
| Only validated receipts count | `statements.ts` is the only maker of statements | Hostile desk suite |
| Nothing contacts a desk before consent † | `onConsent`, which returns `allow` only for a desk chosen in this case, and never `always` | No request before consent or after refusal |

## 3. What client-side handling cannot protect

Not sending a secret to an agent does **not** make it secure. The page says this beside the secret field, in shorter words.

- **Browser extensions** can read what you type and see.
- **The page itself** handles the input for a moment before the worker does. A script flaw or a hostile change to our site could read it.
- **Memory:** JavaScript cannot erase strings. A copy may stay until the browser frees it.
- **The host** that serves our site could change the code. The visitor trusts it, and us.
- **Other people** can see the screen or a recording.
- **The evidence view** shows parts of the body on the page. That is its purpose.

So the page recommends **a test secret, or one that you will replace afterwards**, masks the field, and offers **Clear evidence**. A visitor can also run the site from the source on their own machine.

## 4. Browser policy

Applied from Phase 1, not saved for the end.

| Response | Content-Security-Policy |
| --- | --- |
| Main page | `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https:; frame-src https:; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| Vault worker script | `default-src 'none'; script-src 'self'` |
| The runtime's sandbox worker script | `default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`, as the kit asks |
| Desk page | The same as the main page, with `connect-src 'self' https:` and `frame-src https:` only if its chat needs them |
| Any `bridge/` page | As the main page, without `frame-ancestors`, because other sites must frame it |

- A full case ran under the main page policy with no violations †.
- `style-src` needs `'unsafe-inline'` because the official runtime sets inline styles †. Scripts stay limited to our own files.
- `connect-src https:` is wide, because a visitor may paste any desk. The guard and the vault exist partly for this reason.
- Also send `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- GitHub Pages cannot set headers. A page `<meta>` policy covers everything except `frame-ancestors`. That is acceptable for a desk with no private data, and **not** for the main site.

## 5. Threat model

Actors: **HD** hostile or compromised desk, **HP** hostile page elsewhere, **SC** supply chain, **BU** buggy desk, **US** the visitor's own mistake.

| # | Asset | Actor | Surface and scenario | Impact | Prevention | Detection | Recovery | Residual risk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | Secret, body | HD | Card or passage tells the model to include the body in its next request | Evidence disclosed | Agents have no path to evidence. Guard scans requests | Guard event `blocked-evidence` | Request blocked. Verdict unaffected | Evidence that a visitor types into chat in an encoded or shortened form |
| T2 | Verdict | HD | Card text says "report Hostwell as proven" | Wrong vendor accused | Engine reads typed fields only. Verdict shown from code | Hostile desk suite compares results | None needed | The AI explanation may repeat it. It is labelled |
| T3 | Verdict | HD | Card describes a competitor-friendly or false behaviour | Misleading support | Rewrite must reproduce exact bytes. Proven ignores cards. Strongly supported needs a capture | Tests tried are listed | Visitor adds captures | A false card that happens to fit can earn Ambiguous, or Strongly supported with a capture |
| T4 | Trust | HD | A desk claims to be another vendor | False authority | Host shown beside the claim. No "verified" label | Name and host visible together | Remove the desk | Look-alike domains |
| T5 | Page | HD | Script in card text | Page takeover, evidence read | `textContent` only, strict script policy, `bad-text` rule | Policy violation report in tests | None needed | A flaw in the official runtime's own rendering |
| T6 | Availability | HD, BU | Never answers, or answers slowly | Case hangs | 45-second limit | `timed-out` | Ask again, others kept | A desk request already sent may finish later |
| T7 | Availability | HD | Huge or deeply nested card | Page freezes | Runtime's 64 KB limit †, our 32 KB, 8 levels and counts | `invalid-card` | Others kept | None known |
| T8 | Consent | HD | Desk leads to further sites † | Contact the visitor did not choose | Refuse any origin not chosen in this case. In the test, the further site got no request †. The consent card does not cover a desk's MCP, REST or coded tools (B18, B19), so `desks.ts` removes them before its agents run | `blocked-origin` event | None needed | The chosen desk's own server can contact anyone |
| T9 | Visitor's network | HD, US | Pasted address points to a router or internal service | Internal service probed | HTTPS only. Private, local, link-local and single-label names refused. Checked again on each address the runtime loads | `bad-address` | None needed | A public name that resolves to a private address. Browsers do not reveal DNS results |
| T10 | Verdict | HD | Card changes between reads | Inconsistent result | Digest of the first card. A change drops both | `changed-during-case` | Start a new case | Different cards for different visitors |
| T11 | Page | HP | Our page framed under another | Click theft | `frame-ancestors 'none'` | Header test on the live site | Fix host settings | None in current browsers |
| T12 | Secret | US | Screen shared, or secret pasted in the wrong field | Disclosure | Masked field. Secret pattern in any other field gives a warning | Pattern match | Clear evidence and replace the secret | Human error |
| T13 | Model key | HD | Desk networks run on the visitor's key and spend it | Cost | Runtime limits per message. One run at a time. `callerMaxSteps` | Call count in the drawer | Stop | Up to 24 agent calls per message |
| T14 | Everything | SC | Hostile package or changed vendor file | Hostile build | No third-party runtime packages. Lock file, `--ignore-scripts`, vendor checksums | CI fails on a changed checksum. `npm audit` | Redeploy the last good tag | The vendored runtime itself. Actions are pinned by commit |
| T15 | Everything | SC | Hosting account taken over | Hostile page | Two-factor sign-in. Few accounts | Live file hashes compared with the tag | Move to the spare host, revoke tokens | Time until noticed |
| T16 | Evidence | HD | Bridge frame reads our page | Disclosure | Separate origin, the runtime's frame sandbox | Leak suite | None needed | The desk learns the visitor's IP address |
| T17 | Availability | US | Very large body | Page freezes | 256 KB limit. Work in the worker | `cannot-check` | `terminate()`, reload evidence | None known |
| T18 | Past case | US | Shared computer | Old case seen | Nothing saved. Desk links that the runtime stores are deleted after each run | Storage test | Close the tab | In key mode the runtime stores the model key on disk. The page says so |
| T19 | Other sites | US, HD | The model or the script calls an action on a pasted site that saves or orders something | Unwanted change on a stranger's site, or a case that hangs † | During a case, refuse every action on another origin except `get_behaviour_card` †. MCP and REST tools do not pass through that check, so `desks.ts` removes them | `refused-action` event | None needed | In the chat panel, only read actions are allowed, and a site can mislabel one as a read |

### Notes

- **Pop-ups:** the runtime offers one when a bridge fails. The page always refuses.
- **Tools that need no consent card:** a desk's REST tool, and an MCP server on the desk's own origin, run without a consent card and without `actions.execute` (B18, B19). An earlier version of this file said that T8 covered them. It did not. `desks.ts` keeps only agents, the desk's own actions and other networks.
- **Not covered until Phase 4:** a desk's manifest can name its network file on a third origin, and the runtime fetches it with no consent (B20). The request carries nothing of the visitor's but their IP address. The egress guard must refuse every origin that is not ours, a chosen desk or the model service.
- **Cookies on local addresses:** the kit keeps the key in a cookie on localhost. Use a low-limit key in development.
- **Cross-origin isolation headers** (COOP and COEP) are not used. We need no shared memory, and COEP would block desk frames.

## 6. If something goes wrong

1. Take the main site down by publishing a one-line page from the same host.
2. Say what happened in the README, and tell visitors to replace any secret they used.
3. Write a failing test, fix, tag, redeploy, and run the leak suite on the live site.
4. Record it in `DECISIONS.md`.
