# Requirements of the challenge

Read on 30 December 2026 from the [rules](https://cognizant-agenticweb.devpost.com/rules), the [specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) (profile 0.3), the [starter kit](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website) and the [judges' check](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance), at commit `7d00d2b`. The official sources outrank this file.

## 1. Confirmed requirements

| ID | Requirement | Where we meet it | Confirmed on, and where |
| --- | --- | --- | --- |
| R1 | Agents run in the visitor's browser. A chat that runs on our server fails | No backend | 30 Dec 2026. Specification 3 and 3.1. Check rule P1: “A chat that runs on the site's own server FAILs” |
| R2 | The network uses the Neuro SAN data model, published as resolved JSON | Built by the kit's `build_network.mjs` | 30 Dec 2026. Specification 2. JSON is allowed as a fully resolved form of HOCON |
| R3 | `agent-manifest.json` and the network file are readable from other sites | `Access-Control-Allow-Origin: *` | 30 Dec 2026. Specification 3.2 and 3.3. Check rule M2 |
| R4 | A caller fetches a partner's manifest and network, then runs it locally | Official runtime | 30 Dec 2026. Specification 3.2 |
| R5 | Consent before each contact with another origin | `onConsent`, never bypassed | 30 Dec 2026. Specification 3.2, item 4, and section 5 |
| R6 | Partners work without publisher-specific code (specification, section 6) | Open contract, pasted addresses | 30 Dec 2026. Specification 6 |
| R7 | Agents are grounded by MCP or a registered site action | Shared read action | 30 Dec 2026. Specification 6. Check rules N10 and P3 |
| R8 | The site passes `check_site.mjs`, stage one of judging | Every phase from 1 | 30 Dec 2026. Rules 6, Stage One. The check guide says it tests the Stage 1 criteria |
| R9 | Public URL, English description, screenshots | Phase 8 | 30 Dec 2026. Rules 4, Submission and Language Requirements |
| R10 | Public YouTube video under two minutes, showing the project running and explained by the entrant, with no third-party trademarks | Phase 8 | 30 Dec 2026. Rules 4, Submission Requirements |
| R11 | New, or significantly updated after 11 November 2026 | New | 30 Dec 2026. Rules 4, New & Existing |
| R12 | Free to use, without restriction, until judging ends on 18 January 2027 at 5:00 pm Pacific, which is **19 January, 6:30 am IST** | Static hosts | 30 Dec 2026. Rules 1 and 4, Testing |
| R13 | The entry is the entrant's own original work, and the entrant owns it | One person builds everything. The kit and runtime keep their licence | 30 Dec 2026. Rules 4, Submission ownership and Intellectual Property |

**Recheck, 30 December 2026:** all 13 rows were compared with the live rules, the specification and the check guide. No row changed. Two notes:

- The rules name the specification “as of the start of the Submission Period”. That was profile 0.2. Profile 0.3 differs only in its version line, repaired links and typing errors, so nothing here depends on which one is read.
- The official repository was still at `7d00d2b`.

**Deadline:** 11 January 2027, 8:00 am Pacific, 9:30 pm IST. **Stage two:** four equal criteria: technological implementation, design, potential impact and quality of the idea.

## 2. Recommended or optional

- Copy the runtime unchanged. Recommended, and we treat it as a rule.
- Registries such as the community list or NANDA Index are optional. A URL is enough.
- A2A is optional. We do not use it.
- One person may enter alone. No rule asks for a team, an outside developer or someone else's agent. Calling other agentic sites is optional.
- Separate hosting for each desk is **not** required. We do it because it shows independence.

## 3. Runtime behaviour

Tested in Chrome on 30 December 2026 with throwaway sites on separate local origins. `tests/e2e/runtime-contract.spec.ts` repeats each one against the vendored copy. If one fails, stop: the design depends on it.

| ID | Behaviour | Evidence |
| --- | --- | --- |
| B1 | `link_slots` with `engine.top.network.setLink(slot, url)` binds a desk at run time | Ran |
| B2 | An unbound slot makes the runtime ask for an address, so remove it from the front agent's `tools` | Ran |
| B3 | `peer_policy.mode: "open"` allows any http or https partner after consent | Ran |
| B4 | `engine.onConsent(info)` gets `peerOrigin`, `peerLabel`, `requestText` and returns `allow`, `always` or `decline`. Nothing is fetched before `allow` | Ran |
| B5 | Actions pass through `engine.actions.execute(plan, confirm, id)`. Receipts have `status` and `result`. `plan[i].entry` has `name` and `base` | Ran |
| B6 | A manifest with the `browser://mock` router and `mock: true` runs without a key, and calls each available tool once, in order | Ran |
| B7 | Limits per message: 4 partner calls, 1 per partner network, 24 agent calls, 90 seconds | Read in source |
| B8 | A failed bridge takes about 10 seconds, then the runtime offers a pop-up. `setActionWindowPrompt`, set after `boot()`, can refuse it | Ran |
| B9 | Action results above 64 KB are refused | Ran, with a 70 KB card |
| B10 | A desk can lead the runtime to a further site, which raises a second consent request | Ran |
| B11 | A desk that accepts the connection but never answers holds the turn past our 45-second page limit, so the page must stop waiting itself | Ran with an 8-second limit |
| B12 | Desk links are saved in `localStorage` under `nsdeploy-link-v1::` and are reused | Ran |
| B13 | In key mode the visitor's model key is saved in `localStorage` | Read in source |
| B14 | There is no public call that cancels a turn | Read in source |
| B15 | The runtime sets inline styles, so `style-src 'self'` alone blocks them | Ran, 4 violations |
| B16 | The whole case runs under the page policy in SECURITY_MODEL.md, section 4 | Ran, 0 violations |
| B17 | A partner's action that changes something can hold the turn while it waits for its own confirmation. Returning `null` from a wrapped `engine.actions.execute` refuses it, and the turn goes on | Ran. Past 30 seconds without the refusal, 0.2 seconds with it |
| B18 | A desk's REST tool calls any address, with any method, with no consent and without `actions.execute` | Ran in Phase 1. A POST reached a third site |
| B19 | An MCP server on the desk's own origin runs with no consent and without `actions.execute` | Ran in Phase 1. `tools/call` reached it |
| B20 | A desk's manifest can name a network file on a third origin, which is fetched with no consent | Ran in Phase 1 |

**Recheck in Phase 1, 30 December 2026, Google Chrome:** B1 to B17 hold on the vendored copy, including B7, B13 and B14, which had only been read. B18 to B20 are new. They are why `desks.ts` removes tools from a desk's network. In B4, `peerOrigin` is a host such as `desk.example`, not an origin.

## 4. Not verified

Each has an owner phase. Do not build on one before it is checked.

| ID | Assumption | Checked in |
| --- | --- | --- |
| A1 | **Settled on 30 December 2026** with `check:live`. Cloudflare Pages and Netlify both send them exactly, and the vault worker's policy arrives on the main site | Again for each new host |
| A2 | Hosts serve `bridge/action-bridge.html` without a redirect that breaks framing. **Settled on 30 December 2026** with `check:live`. Cloudflare Pages redirects to `/bridge/action-bridge`, and the bridge still loads in a frame and returns the card. Netlify does not redirect | Again for each new host |
| A3 | GitHub Pages serves `.well-known` and dot files with `.nojekyll` | Phase 3 |
| A4 | **Settled on 30 December 2026** for the two hosts and the model service that Phase 1 uses, from their own pages. See the table below. GitHub Pages and the spare hosts are still open | Phase 3 for the rest |
| A5 | A real model accepts the page's requests. **Shown for Gatelane on 30 December 2026** with `google/gemma-4-31b-it:free`. For the main site, not yet | Phase 1, `npm run check:live` with a key |
| A6 | Removing a tool from a nested agent works as it does for the front agent | Phase 4 |
| A7 | Judges try the site without a key | Assumed. No-key mode is the default either way |
| A8 | The kit does not change before 11 January | Phase 7, refresh check on 9 January |
| A9 | The design works in Firefox and Safari. Only Chrome was tested | Phase 5, smoke test |

### Free limits, read on 30 December 2026

| Service | Limit | What it means for us |
| --- | --- | --- |
| Cloudflare Pages | 500 builds a month, 20,000 files, 25 MiB for each file. Up to 1,000 files by drag and drop. 100 header rules, 2,000 characters for each line | Far above what we need. A project made by drag and drop cannot switch to Git later |
| Netlify | 300 credits a month: 15 for each production deploy, 20 for each GB, 2 for each 10,000 requests. **At zero, every site on the account is paused** | At most a few deploys. Deploy only a build that passed |
| OpenRouter, free models | 20 requests a minute, and 50 a day without bought credits | Enough for a visitor's few questions. Not for repeated checks |
