import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { verifyVendor } from "../verify-vendor.mjs";

const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const target = "skills/agentify-website/runtime/engine.js";

function copy(t) {
  const folder = mkdtempSync(path.join(tmpdir(), "whose-bug-vendor-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(vendor, folder, { recursive: true });
  return folder;
}

test("the vendored kit matches its checksums", () => {
  assert.deepEqual(verifyVendor(vendor), []);
});

test("one changed byte is found", (t) => {
  const folder = copy(t);
  assert.deepEqual(verifyVendor(folder), [], "the copy starts clean");
  const file = path.join(folder, target);
  const bytes = readFileSync(file);
  bytes[100] ^= 1;
  writeFileSync(file, bytes);
  assert.deepEqual(verifyVendor(folder), [`changed: ${target}`]);
});

test("a missing file is found", (t) => {
  const folder = copy(t);
  rmSync(path.join(folder, target));
  assert.deepEqual(verifyVendor(folder), [`missing: ${target}`]);
});

test("an extra file is found, at any depth", (t) => {
  const folder = copy(t);
  writeFileSync(path.join(folder, "skills/agentify-website/runtime/extra.js"), "");
  writeFileSync(path.join(folder, "extra.txt"), "");
  assert.deepEqual(verifyVendor(folder), ["extra: extra.txt", "extra: skills/agentify-website/runtime/extra.js"]);
});

test("a lost, broken or empty record is a failure, not a pass", (t) => {
  const folder = copy(t);
  const record = path.join(folder, "UPSTREAM.json");
  writeFileSync(record, '{ "files": {} }');
  assert.deepEqual(verifyVendor(folder), ["UPSTREAM.json: lists no files"]);
  writeFileSync(record, "{");
  assert.deepEqual(verifyVendor(folder), ["UPSTREAM.json: not valid JSON"]);
  rmSync(record);
  assert.deepEqual(verifyVendor(folder), ["UPSTREAM.json: missing"]);
});

test("the judges' check loads from the vendored folder and prints its usage", () => {
  const run = spawnSync(process.execPath, [path.join(vendor, "conformance/check_site.mjs")], { encoding: "utf8", timeout: 30_000 });
  assert.equal(run.status, 2, run.stderr);
  assert.match(`${run.stdout}${run.stderr}`, /^Usage:\n {2}node conformance\/check_site\.mjs/);
});
