import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { addressesOf, headersFor, parseHeaders } from "../headers.mjs";
import { documentedPolicies } from "../policies.mjs";
import { resolveAddress } from "../serve.mjs";

const CSP = "content-security-policy";
const rules = parseHeaders("# note\n/*\n  Content-Security-Policy: a\n  X-Test: 1\n\n/bridge/*\n  ! Content-Security-Policy\n  Content-Security-Policy: b\n\n/joined\n  X-Test: 2\n");

test("Cloudflare joins a repeated header, unless the rule removes it first", () => {
  assert.equal(headersFor("cloudflare-pages", rules, "/")[CSP], "a");
  assert.equal(headersFor("cloudflare-pages", rules, "/bridge/x.html")[CSP], "b");
  assert.equal(headersFor("cloudflare-pages", rules, "/joined")["x-test"], "1, 2");
  assert.equal(headersFor("cloudflare-pages", rules, "/")["access-control-allow-origin"], "*");
});

test("on Netlify, two rules for one path are an error", () => {
  assert.throws(() => headersFor("netlify", rules, "/bridge/x.html"), /matches two rules/);
  assert.deepEqual(headersFor("netlify", rules, "/other"), { [CSP]: "a", "x-test": "1" });
  assert.throws(() => headersFor("elsewhere", rules, "/"), /No header rules are known/);
});

test("a broken headers file is refused", () => {
  assert.throws(() => parseHeaders("  X-Test: 1\n"), /before any path/);
  assert.throws(() => parseHeaders("/a\n  nonsense\n"), /line 2: not a header/);
  assert.throws(() => parseHeaders(`/a\n  X-Test: ${"x".repeat(2000)}\n`), /longer than/);
  assert.throws(() => parseHeaders("/a\n".repeat(101)), /more than 100/);
});

test("the main site sends the documented policies", () => {
  const main = parseHeaders(readFileSync(new URL("../../sites/main/_headers", import.meta.url), "utf8"));
  const policy = (address) => headersFor("cloudflare-pages", main, address)[CSP];
  const documented = documentedPolicies();
  for (const address of ["/", "/index", "/keyless/agent-manifest.json", "/site.js"]) assert.equal(policy(address), documented.mainPage, address);
  assert.equal(policy("/vault/worker.js"), documented.vaultWorker);
  assert.equal(policy("/bridge/action-bridge"), documented.bridge);
  assert.equal(policy("/runtime/sandbox-worker.js"), documented.sandboxWorker);
  const other = headersFor("cloudflare-pages", main, "/vault/worker.js");
  assert.equal(other["x-content-type-options"], "nosniff");
  assert.equal(other["referrer-policy"], "no-referrer");
  assert.equal(other["permissions-policy"], "camera=(), microphone=(), geolocation=()");
});

test("addresses follow each host's rules, and never leave the site's folder", () => {
  assert.deepEqual(addressesOf("bridge\\action-bridge.html"), ["/bridge/action-bridge.html", "/bridge/action-bridge", "/bridge/action-bridge/"]);
  assert.deepEqual(addressesOf("index.html"), ["/index.html", "/"]);
  const folder = mkdtempSync(path.join(os.tmpdir(), "whose-bug-"));
  mkdirSync(path.join(folder, "site/bridge"), { recursive: true });
  for (const file of ["secret.txt", "site/index.html", "site/bridge/page.html"]) writeFileSync(path.join(folder, file), "x");
  const site = path.join(folder, "site");
  assert.deepEqual(resolveAddress(site, "/bridge/page.html", "cloudflare-pages"), { status: 308, location: "/bridge/page" });
  assert.deepEqual(resolveAddress(site, "/index.html", "cloudflare-pages"), { status: 308, location: "/" });
  assert.equal(resolveAddress(site, "/bridge/page.html", "netlify").status, 200);
  assert.equal(resolveAddress(site, "/bridge/page", "cloudflare-pages").file, path.join(site, "bridge/page.html"));
  assert.equal(resolveAddress(site, "/", "cloudflare-pages").status, 200);
  for (const outside of ["/../secret.txt", "/bridge/../../secret.txt", "/missing", "/bridge/"]) assert.equal(resolveAddress(site, outside, "netlify").status, 404, outside);
});
