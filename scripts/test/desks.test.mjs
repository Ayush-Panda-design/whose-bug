// Every desk of ours: its card, its documentation page and its headers. A new desk only
// needs an entry in deploy.config.json to be checked here.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validateCard } from "@whose-bug/contracts";
import { headersFor, parseHeaders } from "../headers.mjs";
import { documentedPolicies } from "../policies.mjs";
import { readDeployConfig } from "../serve.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const desks = Object.entries(readDeployConfig()).filter(([name]) => name !== "main");
const read = (...parts) => readFileSync(path.join(root, "sites", ...parts), "utf8");
/** Enough for our own pages, which have no scripts, comments or entities in their text. */
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("there is at least one desk", () => {
  assert.ok(desks.length > 0);
});

test("every site on Cloudflare Pages has a 404 page, or missing files would show the start page", () => {
  const sites = Object.entries(readDeployConfig()).filter(([, { host }]) => host === "cloudflare-pages");
  for (const [name] of sites) assert.ok(existsSync(path.join(root, "sites", name, "404.html")), name);
});

for (const [name, { address, host, network }] of desks) {
  const card = JSON.parse(read(name, "card.json"));

  test(`${name}: the card is valid`, () => {
    assert.equal(validateCard(card, { now: Date.parse("2027-01-11") }).ok, true);
  });

  test(`${name}: each source is on the desk's own page, word for word`, () => {
    const sources = [...card.behaviours.map((behaviour) => behaviour.source), ...(card.signing ? [card.signing.source] : [])];
    assert.ok(sources.length > 0);
    for (const { url, quote } of sources) {
      const { origin, pathname, hash } = new URL(url);
      assert.equal(origin, address, "the source address and deploy.config.json agree");
      const page = read(name, pathname);
      assert.ok(textOf(page).includes(quote), `${pathname} has the quote`);
      assert.ok(page.includes(`id="${hash.slice(1)}"`), `${pathname} has the place ${hash}`);
    }
  });

  test(`${name}: says that the vendor is fictional, on every page`, () => {
    for (const page of ["index.html", "docs.html", "404.html"].filter((file) => existsSync(path.join(root, "sites", name, file)))) assert.match(read(name, page), /is a fictional vendor/);
  });

  test(`${name}: sends the documented policies, and lets any site read its public files`, () => {
    const rules = parseHeaders(read(name, "_headers"));
    const headers = (pathname) => headersFor(host, rules, pathname);
    const documented = documentedPolicies();
    for (const page of ["/", "/index.html", "/docs", "/docs.html"]) assert.equal(headers(page)["content-security-policy"], documented.deskPage, page);
    assert.equal(headers("/bridge/action-bridge.html")["content-security-policy"], documented.bridge);
    assert.equal(headers("/runtime/sandbox-worker.js")["content-security-policy"], documented.sandboxWorker);
    for (const file of ["/agent-manifest.json", `/${network}.network.json`, "/links.json", "/card.json"]) assert.equal(headers(file)["access-control-allow-origin"], "*", file);
  });
}
