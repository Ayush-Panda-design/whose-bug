# Phase 0 prompt: Foundations and contracts

Act as a senior TypeScript engineer who sets up small, strict, well-tested repositories. You are implementing **Phase 0** of Whose Bug?, which has nine phases numbered 0 to 8. This is a fresh session: rely on the repository, not on memory.

## Project in brief

Whose Bug? is a static site that finds out why a webhook signature no longer matches. It asks independently published vendor "desks" for a structured behaviour card, then tests the claims in code inside the visitor's browser. The verdict is Proven, Strongly supported, Ambiguous or Not proven. It is an entry for the Cognizant Open Agentic Web Challenge, closing 11 January 2027, 8:00 am Pacific.

## Read first

1. `CLAUDE.md`, all of it. Its five rules and working rules apply to every line you write.
2. `docs/PHASE_STATUS.md`
3. `docs/REQUIREMENTS.md`
4. `docs/API_CONTRACTS.md`, sections 1 to 5
5. `docs/ARCHITECTURE.md`, sections 3 and 10
6. `docs/TESTING_STRATEGY.md`, section 1

These documents are the authority. This prompt says what to do now and does not repeat them. If it disagrees with one, follow the document and tell me. The official specification outranks both.

## 1. Objective

A repository where `npm run verify` passes on a clean clone, the official kit and check are vendored unchanged, and the shared card contract is implemented and tested.

## 2. Starting state

- The planning pack is the first commit: `CLAUDE.md`, `docs/`, `prompts/`, `START_HERE.md`. There is no code.
- If any document listed in the `CLAUDE.md` table is missing, stop and say which.

Check this before you change anything.

## 3. Tasks

1. **Set up the repository.** Strict TypeScript, npm workspaces for `packages/*` and `sites/*`, `node:test`, typescript-eslint, a lock file, and the scripts `build`, `typecheck`, `lint`, `test` and `verify`. *Done when:* A clean clone passes `npm ci && npm run verify`.
2. **Vendor the official kit.** Copy `skills/agentify-website/` and `conformance/` from the challenge repository into `vendor/`, with their licence. Write commit, date and a SHA-256 for every file to `vendor/UPSTREAM.json`. *Done when:* `scripts/verify-vendor.mjs` passes, and fails when one byte changes.
3. **Recheck the requirements.** Compare `docs/REQUIREMENTS.md` with the live rules, specification and check guide. Note the date on each row that you confirm. *Done when:* Every row R1 to R12 is confirmed, or a difference is reported to me.
4. **Build the contracts package.** `vocabulary.ts`, `card.ts` (types), `validate.ts`, `address.ts`, `statement.ts`, `messages.ts`. *Done when:* Every code in API_CONTRACTS.md, section 3, has a passing and a failing fixture.
5. **Prove the schema and validator agree.** Run every fixture through both the validator and Ajv with `docs/contracts/behaviour-card.schema.json`. *Done when:* No disagreement on any schema rule.
6. **Add continuous integration.** GitHub Actions runs `npm run verify` on each push, with actions pinned by commit. *Done when:* One green run.

## 4. Technical decisions

- Set `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax`.
- Compile into `build/`, and run tests on the compiled files. Neither `build/` nor `dist/` is committed.
- `scripts/build.mjs` has nothing to publish yet. It compiles, and reports "no sites".
- Install with `--ignore-scripts`. Development packages only: `typescript`, `eslint`, `typescript-eslint`, `ajv`, `fast-check`, `@types/node`.
- `address.ts` follows threat T9 in SECURITY_MODEL.md. Allow `http://localhost` only when the caller passes `allowLocal: true`.
- Write the import rules from ARCHITECTURE.md, section 3, as `no-restricted-imports` now, before there is code to break them.
- The official scripts have no `--help`. Run `node vendor/conformance/check_site.mjs` with no address, and expect its usage text.
- Do not create empty source files for later phases.

## 5. Files

Create:

- `package.json`, `package-lock.json`, `tsconfig.base.json`, `eslint.config.js`, `.gitignore`, `.nvmrc`, `LICENSE` (Apache-2.0)
- `packages/contracts/src/`: `vocabulary.ts`, `card.ts`, `validate.ts`, `address.ts`, `statement.ts`, `messages.ts`, `index.ts`
- `packages/contracts/test/` and `packages/contracts/fixtures/valid/`, `fixtures/invalid/`
- `vendor/skills/agentify-website/`, `vendor/conformance/`, `vendor/UPSTREAM.json`
- `scripts/build.mjs`, `scripts/verify-vendor.mjs`, `scripts/check-docs.mjs`
- `.github/workflows/verify.yml`

Modify:

- `docs/REQUIREMENTS.md` dates, `docs/PHASE_STATUS.md`, `docs/DECISIONS.md`, section 4

Delete nothing without telling me why. Work on branch `phase-0-foundations`.

## 6. Dependencies

- **Needs:** nothing
- **Can run at the same time:** Devpost registration, hosting accounts
- **Hands on:** Contracts package, vendored kit, `verify`, continuous integration

## 7. Unit tests

At least 12 valid and 25 invalid cards. Address rules: private ranges, IPv6, single-label names, user info, ports, trailing dots. Checksum script detects a changed, missing or extra file.

## 8. Integration tests

Validator and Ajv agree on all fixtures. `check-docs.mjs` finds no broken relative link and no missing document.

## 9. End-to-end tests

None. There is no site yet.

## 10. Security tests

`__proto__` and `constructor` keys, direction-changing characters, 33 KB card, 9 levels deep. `npm audit` has no high finding, or a written reason.

**For me to do by hand:** Clone into a new folder and run `npm ci && npm run verify`.

## 11. Acceptance criteria

```
npm ci
npm run verify
node scripts/verify-vendor.mjs
node scripts/check-docs.mjs
```

- [ ] A clean clone passes `npm run verify`
- [ ] The vendored files match their checksums, and a changed byte fails the check
- [ ] All fixtures agree between validator and schema
- [ ] The two example cards in `docs/contracts/examples/` pass
- [ ] Every requirement row was rechecked
- [ ] Continuous integration is green

Known problems:

- **The check cannot find Chrome.** Install Google Chrome, or pass `--chrome` with its path.
- **The kit's own tests expect their original folder.** Use only the scripts you need. Do not patch them.
- **Ajv accepts what the validator refuses.** Expected for the extra rules in API_CONTRACTS.md, section 3. Not for anything in the schema.

## 12. Completion report

1. Files created and modified
2. Decisions made, also added to `docs/DECISIONS.md`, section 4
3. Commands run, with their results copied from the output
4. Each criterion marked **passed**, **failed** or **not checked**
5. Known limits and work left, also added to `docs/PHASE_STATUS.md`

Written code is not a finished phase. If anything was skipped, say so in the first line.

## 13. Stop conditions

Stop and ask me when:

- The live rules or specification differ from `docs/REQUIREMENTS.md`.
- Something in "Starting state" is missing or failing.
- The specification, kit or check disagrees with a document. Quote it and offer one option.
- Finishing would weaken one of the five rules, skip a test or edit `vendor/`.
- You need an account, key, payment or deployment that only I can do. Give me the exact steps.

## 14. Exit gate

All acceptance criteria, and I have read the validator tests. Phases 1, 2 and 3 all build on this package, so a gap here costs three phases.

I decide whether the gate is passed. Then `docs/PHASE_STATUS.md` is updated, the branch is merged and the commit is tagged `phase-0`.

## Begin

Start in Plan Mode. List the files you will touch, the order of tasks and any doubt about this prompt. Wait for my approval. Then do one task at a time, with its tests, and commit after each.
