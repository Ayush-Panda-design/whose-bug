import assert from "node:assert/strict";
import { test } from "node:test";
import { findBrowser } from "../browser.mjs";
import { documentedPolicies, forLocalSites } from "../policies.mjs";

const windows = { PROGRAMFILES: "C:\\Program Files", "PROGRAMFILES(X86)": "C:\\Program Files (x86)" };

test("Chrome is chosen over Edge, and Edge stands in without it", () => {
  assert.equal(findBrowser(windows, () => true).name, "Google Chrome");
  assert.equal(findBrowser(windows, (file) => file.includes("Edge")).name, "Microsoft Edge");
  assert.throws(() => findBrowser(windows, () => false), /No Google Chrome found/);
});

test("the CHROME variable wins, and a wrong path is an error", () => {
  assert.equal(findBrowser({ ...windows, CHROME: "D:\\chrome.exe" }, () => true).path, "D:\\chrome.exe");
  assert.throws(() => findBrowser({ ...windows, CHROME: "D:\\none.exe" }, (file) => !file.startsWith("D:")), /does not exist/);
});

test("policies come from the security document", () => {
  const { mainPage, vaultWorker, bridge } = documentedPolicies();
  assert.match(mainPage, /script-src 'self';/);
  assert.match(mainPage, /frame-ancestors 'none'$/);
  assert.equal(vaultWorker, "default-src 'none'; script-src 'self'");
  assert.equal(`${bridge}; frame-ancestors 'none'`, mainPage);
  assert.throws(() => documentedPolicies("| Main page | none |"), /has no policy/);
});

test("local sites are added to two directives and to no other", () => {
  const before = documentedPolicies().mainPage.split("; ");
  const after = forLocalSites(before.join("; ")).split("; ");
  const changed = after.filter((part, index) => part !== before[index]);
  assert.deepEqual(changed, ["connect-src 'self' https: http://localhost:*", "frame-src https: http://localhost:*"]);
  assert.equal(forLocalSites(documentedPolicies().vaultWorker), documentedPolicies().vaultWorker);
});
