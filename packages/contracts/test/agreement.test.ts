/**
 * The schema file and validate.ts state the same rules twice. A desk's author checks a
 * card with the schema, and the main site uses the validator, so the two must agree.
 * Ajv applies the schema.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import * as fc from "fast-check";
import { SCHEMA_CODES, validateCard } from "@whose-bug/contracts";
import { NOW, examples, invalid, readJson, valid } from "./fixtures.js";

const schemaAccepts = new Ajv2020({ strict: true }).compile(readJson("docs/contracts/behaviour-card.schema.json") as object);

type Outcome = "both accept" | "both refuse" | "only our extra rules refuse" | "refused before the schema";

/** Compares the two on one card. Throws when they disagree about a schema rule. */
function compare(card: unknown): Outcome {
  const result = validateCard(card, { now: NOW });
  const accepted = schemaAccepts(card);
  const shown = () => `Ajv ${accepted ? "accepts" : "refuses"}, validator gives ${JSON.stringify(result.ok || result)} for ${JSON.stringify(card)}`;

  if (result.ok) {
    assert.equal(accepted, true, shown());
    return "both accept";
  }
  // These two run before the schema rules, so they say nothing about them.
  if (result.code === "not-plain" || result.code === "too-large") return "refused before the schema";
  const schemaCode = (SCHEMA_CODES as readonly string[]).includes(result.code);
  assert.equal(accepted, !schemaCode, shown());
  return schemaCode ? "both refuse" : "only our extra rules refuse";
}

test("the two example cards pass both", () => {
  for (const [name, card] of examples) assert.equal(compare(card), "both accept", name);
});

test("every valid fixture passes both", () => {
  for (const [name, card] of valid) assert.equal(compare(card), "both accept", name);
});

test("every invalid fixture says correctly whether the schema alone accepts it", () => {
  for (const [name, fixture] of invalid) {
    assert.equal(schemaAccepts(fixture.card), fixture.schemaAccepts, name);
    compare(fixture.card);
  }
});

/* ---- Every field, with every kind of wrong value ---- */

type Path = readonly (string | number)[];

function paths(value: unknown, path: Path = []): Path[] {
  if (typeof value !== "object" || value === null) return [path];
  const keys = Array.isArray(value) ? value.keys() : Object.keys(value);
  return [path, ...[...keys].flatMap((key) => paths((value as Record<string | number, unknown>)[key], [...path, key]))];
}

/** The places that hold named fields. JSON cannot add a name to a list. */
function objects(value: unknown, path: Path = []): Path[] {
  if (typeof value !== "object" || value === null) return [];
  const inside = Object.entries(value).flatMap(([key, item]) => objects(item, [...path, Array.isArray(value) ? Number(key) : key]));
  return Array.isArray(value) ? inside : [path, ...inside];
}

const REMOVE = Symbol("remove");

/** A copy of the card in which one place is replaced, or removed. */
function change(card: unknown, path: Path, value: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  const copy = (Array.isArray(card) ? [...(card as unknown[])] : { ...(card as object) }) as Record<string | number, unknown>;
  if (rest.length > 0 || value !== REMOVE) copy[key] = change(copy[key], rest, value);
  else if (Array.isArray(copy)) copy.splice(Number(key), 1);
  else Reflect.deleteProperty(copy, key);
  return copy;
}

const REPLACEMENTS: readonly unknown[] = [
  null, true, false, 0, 1, -1.5, [], {}, [null], ["a"], ["a", "b"], ["a", "a"], { a: 1 }, { "x-a": 1 },
  "", " ", "a", "A", "1", "-", "_", "a b", "a.b", "a-b", "a_b", "é", "😀", "a\n", "\na", "always", "Always", "null",
  "https://a.example", "https://", "https:// a", "https://a\u00a0b", "HTTPS://a.example", "http://a.example", "2026-12-30", "2026-13-99", "26-12-30", "٢٠٢٦-١٢-٣٠",
  "behaviour-card/0.1", "behaviour-card/0.2", "behaviour-card/0.1 ", "sender", "gateway", "hosting", "other",
  ...[39, 40, 41, 59, 60, 61, 80, 81, 200, 201, 300, 301].flatMap((length) => ["a".repeat(length), "😀".repeat(length)]),
  ...[299, 300, 301].map((length) => "https://a.example/".padEnd(length, "a")),
];

test("every field of both examples, removed and with 76 other values", () => {
  const seen = new Map<Outcome, number>();
  assert.equal(REPLACEMENTS.length, 76);
  for (const card of examples.values()) {
    for (const path of paths(card)) {
      const changed = REPLACEMENTS.map((value) => change(card, path, value));
      if (path.length > 0) changed.push(change(card, path, REMOVE));
      for (const item of changed) {
        const outcome = compare(item);
        seen.set(outcome, (seen.get(outcome) ?? 0) + 1);
      }
    }
  }
  // Both sides of the line were reached often, so agreement means something.
  assert.ok((seen.get("both accept") ?? 0) > 100, JSON.stringify([...seen]));
  assert.ok((seen.get("both refuse") ?? 0) > 1_000, JSON.stringify([...seen]));
  assert.equal(seen.get("refused before the schema"), undefined);
});

/* ---- Generated cards ---- */

const word = (first: string, rest: string, most: number) =>
  fc.tuple(fc.constantFrom(...first.split("")), fc.string({ unit: fc.constantFrom(...rest.split("")), maxLength: most - 1 })).map((parts) => parts.join(""));
const letters = "abcxyz";
const text = (most: number) => fc.oneof(fc.string({ unit: "grapheme", minLength: 1, maxLength: 12 }), fc.constantFrom("a".repeat(most), "é".repeat(most), "😀".repeat(most)));

const source = fc.record({ url: fc.webUrl({ validSchemes: ["https"] }), quote: text(200) });
const rewrite = fc.oneof(fc.constant(null), fc.constantFrom("json.compact", "json.spaced"), word(letters, `${letters}019.-`, 60));
const setting = fc.record(
  {
    name: word(letters, `${letters}019_`, 40),
    label: text(80),
    values: fc.uniqueArray(word(`${letters}019`, `${letters}019_-`, 40), { minLength: 2, maxLength: 8 }),
    default: word(`${letters}019`, `${letters}019_-`, 40),
    where_to_check: text(200),
  },
  { requiredKeys: ["name", "label", "values", "where_to_check"] },
);
const behaviour = fc.record({
  id: word(letters, `${letters}019-`, 40),
  summary: text(200),
  when: fc.oneof(fc.constant("always"), fc.record({ setting: word(letters, `${letters}019_`, 40), equals: word(`${letters}019`, `${letters}019_-`, 40) })),
  rewrite,
  source,
});

/** Always correct for the schema. It usually breaks one of our extra rules. */
const looseCard = fc.record(
  {
    card: fc.constant("behaviour-card/0.1"),
    vendor: text(80),
    product: text(80),
    product_version: text(80),
    reviewed: fc.oneof(fc.constant("2026-12-30"), fc.tuple(fc.nat(9999), fc.nat(99), fc.nat(99)).map(([y, m, d]) => [String(y).padStart(4, "0"), String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-"))),
    role: fc.constantFrom("sender", "gateway", "hosting", "other"),
    signing: fc.oneof(fc.constant(null), fc.record({ scheme: word(letters, `${letters}019.-`, 60), body_format: word(letters, `${letters}019.-`, 60), source })),
    settings: fc.array(setting, { maxLength: 4 }),
    behaviours: fc.array(behaviour, { maxLength: 4 }),
    not_documented: fc.array(text(80), { maxLength: 20 }),
    "x-acme": fc.jsonValue({ maxDepth: 3 }),
  },
  { requiredKeys: ["card", "vendor", "product", "product_version", "reviewed", "role", "settings", "behaviours", "not_documented"] },
);

/** The same card, with a real date, unique names, and conditions that match its settings. */
const schemaCard = fc.tuple(looseCard, fc.boolean()).map(([loose, tidy]) => {
  if (!tidy) return loose;
  const settings = loose.settings.map((item, index) => ({ ...item, name: `s${index}`, ...(item.default === undefined ? {} : { default: item.values[0] }) }));
  const behaviours = loose.behaviours.map((item, index) => {
    const named = settings[index % Math.max(1, settings.length)];
    return { ...item, id: `b${index}`, when: named && item.when !== "always" ? { setting: named.name, equals: named.values.at(-1) } : "always" };
  });
  return { ...loose, reviewed: "2026-12-30", settings, behaviours };
});

const wrong = fc.oneof(fc.constant(REMOVE), fc.constantFrom(...REPLACEMENTS), fc.jsonValue({ maxDepth: 2 }));
const extraKey = fc.oneof(fc.constantFrom("x-", "x-A", "X-a", "x-a", "x-a_b", `x-${"a".repeat(40)}`, `x-${"a".repeat(41)}`, "note"), fc.string({ maxLength: 8 }));

/** Changed in up to three places. Some stay as they are. */
const card = schemaCard.chain((start) =>
  fc.array(fc.record({ at: fc.nat(), value: wrong, add: fc.option(extraKey, { freq: 4 }) }), { maxLength: 3 }).map((changes) => {
    let result: unknown = start;
    for (const { at, value, add } of changes) {
      const places = add === null ? paths(result).slice(1) : objects(result);
      const place = places[at % places.length];
      if (!place) continue;
      result = add === null ? change(result, place, value) : change(result, [...place, add], value === REMOVE ? 1 : value);
    }
    return result;
  }),
);

test("1,000 generated cards", async (context) => {
  const seen = new Map<Outcome, number>();
  await fc.assert(
    fc.property(card, (value) => {
      const outcome = compare(value);
      seen.set(outcome, (seen.get(outcome) ?? 0) + 1);
    }),
    { seed: 20261230, numRuns: 1_000 },
  );
  context.diagnostic([...seen].map(([outcome, count]) => `${outcome}: ${count}`).join(", "));
  assert.equal([...seen.values()].reduce((total, count) => total + count, 0), 1_000);
  assert.ok((seen.get("both accept") ?? 0) >= 50, "enough cards that both accept");
  assert.ok((seen.get("both refuse") ?? 0) >= 200, "enough cards that both refuse");
  assert.ok((seen.get("refused before the schema") ?? 0) <= 50, "few cards that never reach the schema rules");
});
