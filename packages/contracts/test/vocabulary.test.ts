import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CARD_VERSION,
  REWRITES,
  ROLES,
  SCHEMES,
  SENDER_FORMATS,
  isKnownRewrite,
  isKnownScheme,
  isKnownSenderFormat,
  isRole,
} from "@whose-bug/contracts";

const root = new URL("../../../../", import.meta.url);
const verification = readFileSync(new URL("docs/VERIFICATION.md", root), "utf8");

/** Reads the names in one row of the vocabulary table. */
function documented(kind: string): string[] {
  const row = verification.split("\n").find((line) => line.startsWith(`| ${kind} |`));
  assert.ok(row, `docs/VERIFICATION.md has a "${kind}" row`);
  return [...row.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? "");
}

test("the vocabulary is exactly the one in VERIFICATION.md, in the same order", () => {
  assert.deepEqual([...REWRITES], documented("Rewrites"));
  assert.deepEqual([...SENDER_FORMATS], documented("Sender formats"));
  assert.deepEqual([...SCHEMES], documented("Schemes"));
});

test("the version and roles are the ones in the schema", () => {
  const schema = JSON.parse(
    readFileSync(new URL("docs/contracts/behaviour-card.schema.json", root), "utf8"),
  ) as { properties: { card: { const: string }; role: { enum: string[] } } };
  assert.equal(CARD_VERSION, schema.properties.card.const);
  assert.deepEqual([...ROLES], schema.properties.role.enum);
});

test("name checks accept known names and nothing that only looks inherited", () => {
  assert.ok(isKnownRewrite("json.sorted-keys"));
  assert.ok(isKnownScheme("timestamp-body.v1"));
  assert.ok(isKnownSenderFormat("json.compact-ascii-slash"));
  assert.ok(isRole("gateway"));
  for (const name of ["", "json.minified", "JSON.COMPACT", "constructor", "length"]) {
    assert.equal(isKnownRewrite(name), false, name);
    assert.equal(isKnownScheme(name), false, name);
    assert.equal(isKnownSenderFormat(name), false, name);
    assert.equal(isRole(name), false, name);
  }
});
