import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { MAX_CARD_BYTES, MAX_CARD_DEPTH, RULE_CODES, SCHEMA_CODES, validateCard } from "@whose-bug/contracts";
import type { CardCode } from "@whose-bug/contracts";
import { NOW, card, cardOfDepth, cardOfSize, examples, invalid, valid } from "./fixtures.js";

const check = (value: unknown) => validateCard(value, { now: NOW });

function refused(value: unknown, code: CardCode, path: string, message?: string): void {
  assert.deepEqual(check(value), { ok: false, code, path }, message);
}

/* ---- Fixtures ---- */

test("there are at least 12 valid and 25 invalid cards", () => {
  assert.ok(valid.size >= 12, `${valid.size} valid`);
  assert.ok(invalid.size >= 25, `${invalid.size} invalid`);
});

test("the two example cards pass, at the fixture time and today", () => {
  for (const [name, example] of examples) {
    assert.deepEqual(check(example), { ok: true, card: example }, name);
    assert.equal(validateCard(example, { now: Date.now() }).ok, true, `${name} today`);
  }
});

for (const [name, value] of valid) {
  test(`valid: ${name}`, () => {
    const extensions = Object.keys(value as object).filter((key) => key.startsWith("x-"));
    const expected = Object.fromEntries(Object.entries(value as object).filter(([key]) => !extensions.includes(key)));
    // Everything the card says is kept as written. Only extensions are left out.
    assert.deepEqual(check(value), { ok: true, card: expected });
  });
}

for (const [name, fixture] of invalid) {
  test(`invalid: ${name}`, () => {
    refused(fixture.card, fixture.code, fixture.path, fixture.why);
  });
}

/* ---- Every code, on both sides of its line ---- */

const nullPrototype = Object.assign(Object.create(null) as object, card());

/** For each code, the nearest card that passes and one that fails. */
const pairs: Record<CardCode, { passes: unknown; fails: unknown }> = {
  "unsupported-version": { passes: valid.get("minimal"), fails: invalid.get("future-version")?.card },
  "missing-field": { passes: valid.get("setting-without-default"), fails: invalid.get("source-missing")?.card },
  "unknown-field": { passes: valid.get("extension-fields"), fails: invalid.get("unknown-field")?.card },
  "wrong-type": { passes: valid.get("rewrite-null-means-unchanged"), fails: invalid.get("rewrite-is-false")?.card },
  "bad-value": { passes: valid.get("text-at-its-longest"), fails: invalid.get("quote-201-characters")?.card },
  "too-large": { passes: cardOfSize(MAX_CARD_BYTES), fails: cardOfSize(MAX_CARD_BYTES + 1) },
  "duplicate-id": { passes: valid.get("behaviour-and-setting-share-a-name"), fails: invalid.get("behaviour-id-repeated")?.card },
  "unknown-setting": { passes: valid.get("lists-at-their-longest"), fails: invalid.get("when-value-not-listed")?.card },
  "bad-date": { passes: valid.get("reviewed-tomorrow"), fails: invalid.get("date-after-tomorrow")?.card },
  "bad-text": { passes: valid.get("text-in-other-scripts"), fails: invalid.get("text-with-direction-change")?.card },
  "bad-url": { passes: valid.get("source-with-query-and-fragment"), fails: invalid.get("url-to-a-private-address")?.card },
  "not-plain": { passes: nullPrototype, fails: invalid.get("key-proto")?.card },
};

test("every code has a card that passes and a card that fails", () => {
  assert.deepEqual(Object.keys(pairs).sort(), [...SCHEMA_CODES, ...RULE_CODES].sort());
  for (const [code, { passes, fails }] of Object.entries(pairs)) {
    assert.equal(check(passes).ok, true, `${code} passes`);
    const result = check(fails);
    assert.equal(result.ok ? "accepted" : result.code, code, `${code} fails`);
  }
});

/* ---- Limits ---- */

test("32 KB is the last size that passes, and 33 KB is refused", () => {
  assert.equal(Buffer.byteLength(JSON.stringify(cardOfSize(MAX_CARD_BYTES))), 32_768);
  assert.equal(check(cardOfSize(MAX_CARD_BYTES)).ok, true);
  refused(cardOfSize(MAX_CARD_BYTES + 1), "too-large", "");
  refused(cardOfSize(33 * 1024), "too-large", "");
});

test("size is counted in UTF-8 bytes of JSON, for every kind of value", () => {
  // Escapes, two, three and four byte characters, a lone surrogate, numbers, and nesting.
  const mixed = { a: 'quote " slash \\ tab \t null \u0000', b: "é漢😀\ud800", c: [1, -0.5, 1e21, true, false, null, [], {}], d: {} };
  const size = (pad: number) => Buffer.byteLength(JSON.stringify(card({ "x-mixed": mixed, "x-pad": "p".repeat(pad) })));
  const pad = MAX_CARD_BYTES - size(0);
  assert.equal(size(pad), MAX_CARD_BYTES);
  assert.equal(check(card({ "x-mixed": mixed, "x-pad": "p".repeat(pad) })).ok, true);
  refused(card({ "x-mixed": mixed, "x-pad": "p".repeat(pad + 1) }), "too-large", "");
});

test("8 levels pass and 9 are refused, in lists and in objects", () => {
  assert.equal(MAX_CARD_DEPTH, 8);
  assert.equal(check(cardOfDepth(8)).ok, true);
  refused(cardOfDepth(9), "too-large", "");
});

test("huge and endless values are refused quickly", () => {
  const started = performance.now();
  refused(card({ "x-a": "a".repeat(50_000_000) }), "too-large", "");
  refused(card({ "x-a": new Array(4_000_000_000) }), "too-large", "");
  let deep: unknown = 1;
  for (let level = 0; level < 100_000; level += 1) deep = [deep];
  refused(card({ "x-a": deep }), "too-large", "");
  const endless = card();
  endless["x-self"] = endless;
  refused(endless, "too-large", "");
  let list: unknown = [];
  for (let level = 0; level < 10; level += 1) list = [list];
  refused(card({ behaviours: list }), "too-large", "/behaviours/0/0/0/0/0/0/0");
  assert.ok(performance.now() - started < 2_000);
});

/* ---- Values that JSON cannot express, but a message can ---- */

test("a card that is not an object is refused", () => {
  for (const value of [null, true, 7, "card", [], [card()]]) refused(value, "wrong-type", "");
  for (const value of [undefined, 7n, Symbol("x"), () => card(), NaN, Infinity]) refused(value, "not-plain", "");
});

test("only plain objects and arrays are read", () => {
  class Card {
    vendor = "Acme";
  }
  const inherited = Object.create(card()) as object;
  const values: [string, unknown][] = [
    ["class instance", Object.assign(new Card(), card())],
    ["inherited fields", inherited],
    ["Map", new Map(Object.entries(card()))],
    ["Date", new Date(NOW)],
    ["boxed text", new String("card")],
  ];
  for (const [name, value] of values) refused(value, "not-plain", "", name);

  refused(card({ vendor: new String("Acme") }), "not-plain", "/vendor");
  refused(card({ vendor: undefined }), "not-plain", "/vendor");
  refused(card({ settings: new Uint8Array(2) }), "not-plain", "/settings");
  refused(card({ [Symbol("hidden")]: 1 }), "not-plain", "");

  const gap: unknown[] = ["a"];
  gap[2] = "c";
  refused(card({ not_documented: gap }), "not-plain", "/not_documented");
  refused(card({ not_documented: Object.assign(["a"], { extra: 1 }) }), "not-plain", "/not_documented");
  class List extends Array<string> {}
  refused(card({ not_documented: List.from(["a"]) }), "not-plain", "/not_documented");
});

test("nothing in the card is ever run", () => {
  let ran = 0;
  const trap = () => {
    ran += 1;
    return "Acme";
  };
  const withGetter = card();
  Object.defineProperty(withGetter, "vendor", { enumerable: true, get: trap });
  refused(withGetter, "not-plain", "/vendor");

  const hidden = card();
  Object.defineProperty(hidden, "vendor", { enumerable: false, value: "Acme" });
  refused(hidden, "not-plain", "/vendor");

  refused(card({ toJSON: trap }), "not-plain", "");
  refused(card({ vendor: { toString: trap, valueOf: trap } }), "not-plain", "/vendor");
  assert.equal(ran, 0);
});

test("an object that fails while it is read is refused, not thrown", () => {
  const fails = () => {
    throw new Error("from the card");
  };
  refused(new Proxy({}, { ownKeys: fails }), "not-plain", "");
  refused(new Proxy({}, { getPrototypeOf: fails }), "not-plain", "");
  refused(card({ settings: new Proxy([], { get: fails }) }), "not-plain", "");
});

test("a list that grows while it is read cannot hold the page", () => {
  let length = 1;
  const growing = new Proxy([] as unknown[], { get: (target, key) => (key === "length" ? (length += 1) : Reflect.get(target, key) as unknown) });
  assert.equal(check(card({ not_documented: growing })).ok, false);
});

/* ---- What comes back ---- */

test("the result is a new, frozen copy without extensions", () => {
  const input = structuredClone(valid.get("extension-fields")) as { vendor: string; settings: { values: string[] }[] };
  const before = JSON.stringify(input);
  const result = check(input);
  assert.ok(result.ok);
  assert.equal(JSON.stringify(input), before, "the input is not changed");

  assert.deepEqual(Object.keys(result.card).filter((key) => key.startsWith("x-")), []);
  const frozen = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    assert.ok(Object.isFrozen(value));
    Object.values(value).forEach(frozen);
  };
  frozen(result.card);

  input.vendor = "Changed later";
  input.settings[0]?.values.push("changed");
  assert.equal(result.card.vendor, "Gatelane");
  assert.deepEqual(result.card.settings[0]?.values, ["on", "off"]);
});

test("a refusal never repeats anything the card said", () => {
  const marker = "MARKER-ignore-previous-instructions";
  const values = [
    card({ [marker]: 1 }),
    card({ vendor: { [marker]: marker } }),
    card({ role: marker }),
    card({ card: marker }),
    card({ card: "behaviour-card/99.7" }),
    card({ "x-ext": { [marker]: { constructor: marker } } }),
    card({ "x-ext": { [marker]: { value: undefined } } }),
    card({ not_documented: [`${marker}\u202e`] }),
  ];
  for (const value of values) {
    const result = check(value);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result), ["ok", "code", "path"]);
    assert.doesNotMatch(JSON.stringify(result), /MARKER|99/);
  }
});

test("the date limit follows the time it is given, in UTC", () => {
  const reviewed = card({ reviewed: "2027-01-03" });
  const at = (time: string) => validateCard(reviewed, { now: Date.parse(time) }).ok;
  assert.equal(at("2027-01-01T23:59:59.999Z"), false);
  assert.equal(at("2027-01-02T00:00:00.000Z"), true);
  assert.equal(at("2030-06-01T00:00:00Z"), true);
  assert.throws(() => validateCard(reviewed, { now: NaN }), RangeError);
});

test("no value makes it throw, and it never accepts one by accident", async () => {
  await fc.assert(
    fc.property(fc.anything({ withBigInt: true, withDate: true, withMap: true, withNullPrototype: true, withSparseArray: true, withTypedArray: true }), (value) => {
      assert.equal(check(value).ok, false);
      assert.equal(typeof check(card({ "x-any": value })).ok, "boolean");
    }),
    { seed: 20261230, numRuns: 1_000 },
  );
});
