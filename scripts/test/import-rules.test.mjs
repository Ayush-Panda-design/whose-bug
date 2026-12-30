// The boundaries in docs/ARCHITECTURE.md, section 3, before there is code to break them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { importRules } from "../../eslint.config.js";

// Only the import rules, without type information, because these files do not exist yet.
const eslint = new ESLint({
  cwd: fileURLToPath(new URL("../..", import.meta.url)),
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser }, plugins: { "@typescript-eslint": tseslint.plugin } },
    ...importRules,
  ],
});

async function refused(filePath, statement) {
  const [result] = await eslint.lintText(`${statement}\n`, { filePath });
  assert.ok(result, `${filePath} was linted`);
  for (const message of result.messages) assert.equal(message.ruleId, "@typescript-eslint/no-restricted-imports", message.message);
  return result.messages.length > 0;
}

const engine = 'import { investigate } from "@whose-bug/engine";';
const contracts = 'import { validateCard } from "@whose-bug/contracts";';
const contractTypes = 'import type { BehaviourCard } from "@whose-bug/contracts";';
const from = (path) => `import { x } from "${path}";`;
const main = "sites/main/src";

const allowed = [
  ["packages/contracts/src/validate.ts", from("./vocabulary.js")],
  ["packages/engine/src/verdict.ts", contracts],
  ["packages/engine/src/verdict.ts", from("./bytes.js")],
  [`${main}/vault/worker.ts`, engine],
  [`${main}/vault/worker.ts`, contracts],
  [`${main}/vault/client.ts`, contracts],
  [`${main}/investigation/controller.ts`, from("./statements.js")],
  [`${main}/investigation/controller.ts`, from("../vault/client.js")],
  [`${main}/investigation/desks.ts`, contracts],
  [`${main}/investigation/egress-guard.ts`, from("../vault/client.js")],
  [`${main}/site-actions.ts`, from("./case-facts.js")],
  [`${main}/site-actions.ts`, from("./investigation/report.js")],
  [`${main}/views/evidence.ts`, from("../investigation/controller.js")],
  [`${main}/views/evidence.ts`, from("../ui/box.js")],
  [`${main}/site.ts`, from("./vault/client.js")],
  ["sites/gatelane/src/site-actions.ts", contractTypes],
  ["sites/gatelane/src/bridge/bridge-actions.ts", from("../site-actions.js")],
  ["kit/desk-template/check-desk.ts", from("./card.js")],
];

const forbidden = [
  ["packages/contracts/src/validate.ts", engine],
  ["packages/contracts/src/validate.ts", from("ajv")],
  ["packages/contracts/src/validate.ts", from("../test/helper.js")],
  ["packages/contracts/src/validate.ts", from("./../../engine/src/verdict.js")],
  ["packages/engine/src/verdict.ts", from("node:crypto")],
  ["packages/engine/src/verdict.ts", from("../../contracts/src/card.js")],
  [`${main}/vault/client.ts`, engine],
  [`${main}/vault/client.ts`, from("./worker.js")],
  [`${main}/investigation/controller.ts`, engine],
  [`${main}/investigation/controller.ts`, from("../vault/worker.js")],
  [`${main}/investigation/statements.ts`, from("../vault/client.js")],
  [`${main}/investigation/statements.ts`, from("./receipts.js")],
  [`${main}/investigation/limits.ts`, contracts],
  [`${main}/investigation/limits.ts`, from("./desks.js")],
  [`${main}/case-facts.ts`, from("./vault/client.js")],
  [`${main}/site-actions.ts`, from("./vault/client.js")],
  [`${main}/views/evidence.ts`, engine],
  [`${main}/views/evidence.ts`, from("../vault/worker.js")],
  [`${main}/site.ts`, engine],
  [`${main}/site.ts`, from("./vault/worker.js")],
  ["sites/gatelane/src/site-actions.ts", contracts],
  ["sites/gatelane/src/site-actions.ts", engine],
  ["sites/gatelane/src/site-actions.ts", from("../../paylark/src/card.js")],
  ["sites/gatelane/src/bridge/bridge-actions.ts", from("../../../main/src/site.js")],
  ["sites/gatelane/src/site-actions.ts", from("lodash")],
  ["kit/desk-template/check-desk.ts", from("../../sites/gatelane/src/card.js")],
];

test("allowed imports pass", async () => {
  for (const [file, statement] of allowed) assert.equal(await refused(file, statement), false, `${file}: ${statement}`);
});

test("forbidden imports are refused", async () => {
  for (const [file, statement] of forbidden) assert.equal(await refused(file, statement), true, `${file}: ${statement}`);
});

test("exporting from a forbidden module is refused too", async () => {
  assert.equal(await refused(`${main}/site.ts`, 'export * from "@whose-bug/engine";'), true);
});
