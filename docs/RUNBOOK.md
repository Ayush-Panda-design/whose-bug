# Runbook: working, deploying, submitting, recovering

## 1. Working with Claude Code

One fresh session per phase. Everything it needs is in the repository.

1. Merge the previous phase. Run `npm run verify` on `main`.
2. Create the branch named in the prompt.
3. Open Claude Code in Plan Mode and paste the whole phase prompt.
4. Compare the plan with the task list. Ask what it left out.
5. Approve. Let it work one task at a time, with a commit after each.
6. Run the exit gate yourself. Do not rely on the report.
7. Update `PHASE_STATUS.md`, merge and tag, for example `phase-3`.

| Situation | Do this |
| --- | --- |
| Phase 5 | Two sessions: tasks 1 to 3, then 4 to 6 |
| Phases 1 and 2 together | Two sessions in two working copies (`git worktree`). Only if you can review both |
| Bug from an earlier phase | New session with the failing test and file names |
| Long session | `/compact` to continue one task, `/clear` before another |
| Usage limit reached | Ask for a `PHASE_STATUS.md` update first. Do manual tests while you wait |
| Same fix failed twice | Commit the failing test, return to the last passing commit, start a new session with the test and what was tried |
| Half a day lost | Cut scope using ROADMAP.md, section 5 |

**When you review:** read the tests first. Would they fail if the feature broke? Then look for vault imports, `JSON.parse` near evidence, `innerHTML`, and new packages. For Phases 2 and 4, ask a fresh session to try to make the page accuse the wrong vendor.

Claude plan facts, including usage limits, change. Check [Anthropic's help pages](https://support.claude.com) if something behaves differently.

## 2. Showing open joining on your own

The rules allow one person to enter alone, and nothing here waits for anyone else.

**The fourth desk**

1. After Phase 3, copy `kit/desk-template/` to a new folder **outside** this repository.
2. Open a fresh Claude Code session in that folder only. It must work from the kit's README and must not see this repository.
3. Ask it to publish a desk for a product you invent, such as a message queue. Write down every place where the README was not enough, and fix the README.
4. Host it at its own address. Do not add that address to `deploy.config.json`, the samples or the main site.
5. On 9 January, paste it into the live main site. Do not redeploy the main site first.

**Strangers' sites**

1. Choose three sites by other entrants from the [community list](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md).
2. Run `check_partner.mjs` on each first. Leave out any that ask for personal data.
3. Paste each into a case once. Expect "not a desk", or another clear reason. If one of them breaks, that is their business: do not criticise it by name.
4. Do not show another entrant's name or brand in the video.

**What you may claim**

- Yes: "A desk made from the public kit joined the live site by address, with no change to its code."
- Yes: "I made all four desks."
- No: "An independent developer built one", unless that really happened.

**Bonus:** if someone else does publish a desk, it stays their own site and work. Mention it only with their permission. It is not part of the entry.

## 3. Deployment

| Site | Host | Why | Spare |
| --- | --- | --- | --- |
| Main | Cloudflare Pages | Custom headers, which this site **must** have | **None tested.** Not Netlify's free plan, see below. Choose before the rehearsal on 9 January |
| Hostwell | Cloudflare Pages, second project | Separate origin | Vercel |
| Paylark | GitHub Pages | No headers needed for a public desk | Cloudflare Pages |
| Gatelane | Cloudflare Pages, third project | Netlify's free plan adds a script to every page | Vercel |
| Fourth desk | Cloudflare Pages, separate project | Its own address, unknown to the main site | Netlify |

Host features are assumptions A1 to A4 in [REQUIREMENTS.md](REQUIREMENTS.md#4-not-verified) until Phase 1 checks them. Read each provider's current limits page, note the date, and write the result in `DECISIONS.md`.

**For each site**

1. Choose the address first, and record it in `deploy.config.json`. A desk's card names its own address, and a test holds the two equal. So a changed address needs a new build.
2. Build from a clean tag: `npm ci && npm run build`.
3. Upload `dist/<site>/`:
   - **Cloudflare Pages:** Workers & Pages, Create application, Get started, Drag and drop your files. The project name becomes the address. If the name is taken, Cloudflare may add random characters, so read the address that it shows.
   - **Netlify:** drop the folder on the Projects page, then change the project name on the project's overview page. **Make the project public:** Project configuration, General, Visitor access, Project visibility. Teams created since 28 July 2026 start new projects as private, and a private desk cannot be read. For a later version, drop the folder on the project's Deploys page.
4. Run `npm run check:live`. It compares every file and header with the build, tries framing and the vault worker, runs one whole case and the judges' script. It saves the judges' reports in `docs/conformance/`.

**The real model request:** `check:live` makes it when a key is set. Set the key only in your own terminal, and close that terminal afterwards. This asks for it without showing it or saving it in the history:

```powershell
$env:CONFORMANCE_OPENROUTER_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'OpenRouter key' -AsSecureString)).Password; npm run check:live
```

**Try the checks before a deployment:** `npm run check:local` runs the judges' script on local copies. `node scripts/check-live.mjs --local` runs everything that `check:live` does.

**Known traps**

- Two GitHub Pages project sites in one account share an origin, so consent would be skipped. Host only one desk per account there.
- GitHub Pages needs `.nojekyll` for `.well-known`.
- A host that shortens `.html` addresses may redirect the bridge page. `check:live` loads it in a frame. If it fails on Netlify, switch off Pretty URLs in the project's settings.
- Cloudflare Pages joins a header that two matching rules set, with a comma. So a narrower rule in `_headers` first removes the page policy with `! Content-Security-Policy`. Netlify does not say what it does, so there no two rules may match one path. The build checks both.
- **Netlify's free plan changes our pages.** Seen on 30 December 2026: it adds a comment and its own script (`/.netlify/scripts/hud`) to every HTML page, the bridge page too. Only a paid plan removes the badge that it belongs to. `script-src 'self'` lets that script run, because it comes from the same address. So Netlify's free plan must not be the main site's spare host.
- A drag-and-drop upload to Netlify left out `.well-known/`.
- Netlify does not read `!`. The main site's `_headers` must be rewritten before Netlify can be its spare host. Do this in the rehearsal on 9 January.
- Netlify counts production deploys against free credits. Deploy only tested builds.
- If the main site's host drops the worker's policy header, the vault promise is false. `check:live` must fail in that case.

**Rolling back:** publish the previous tag's folder again. **Host down:** publish the same folder on the spare, change the sample's desk address and redeploy the main site. Rehearse once on 9 January. The submitted main address cannot change after the deadline.

## 4. Submission

**Site**

- [ ] Every site passes the latest judges' script, including one real model request
- [ ] No-key mode works in a private window
- [ ] Nothing needs a sign-in, and it stays up until 18 January
- [ ] The fourth desk joins by address

**Entry**

- [ ] Registered on Devpost as an individual
- [ ] The text says that you made every desk
- [ ] Main site address, English description and screenshots
- [ ] Statement that the project is new since 11 November 2026
- [ ] Links to the kit, the card format and `RESULTS.md`
- [ ] Limits stated: synthetic evaluation, fictional vendors, client-side secret handling

**Video**

- [ ] Public on YouTube and under two minutes
- [ ] The project runs in a browser, and you explain it
- [ ] No third-party trademarks, real vendor names or unlicensed music

**Code**

- [ ] Public repository with an open-source licence
- [ ] The kit's licence and notices kept in `vendor/`
- [ ] No keys in files, history, video or screenshots

**Last**

- [ ] Shown as submitted on 10 January
- [ ] Every link opened while signed out
