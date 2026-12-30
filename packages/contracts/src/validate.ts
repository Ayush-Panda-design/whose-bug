/**
 * Reads a behaviour card that a stranger published.
 *
 * Three steps, in order. Each trusts only what the one before it proved.
 *
 * 1. `copyPlain` copies the value into fresh plain data, within the size limits. It runs
 *    none of the card's code: no getter, no toJSON, no inherited property.
 * 2. `readCard` applies docs/contracts/behaviour-card.schema.json.
 * 3. `checkRules` applies the rules that the schema cannot express, from
 *    docs/API_CONTRACTS.md, section 3.
 *
 * A card is never repaired or partly accepted.
 */
import { checkAddress } from "./address.js";
import type { Behaviour, BehaviourCard, Setting, Signing, Source, When } from "./card.js";
import { codePoints, hasHiddenCharacters } from "./text.js";
import { CARD_VERSION, isRole } from "./vocabulary.js";

/** Rules that the schema expresses. */
export const SCHEMA_CODES = ["unsupported-version", "missing-field", "unknown-field", "wrong-type", "bad-value"] as const;

/** Rules beyond the schema. */
export const RULE_CODES = ["too-large", "duplicate-id", "unknown-setting", "bad-date", "bad-text", "bad-url", "not-plain"] as const;

export type CardCode = (typeof SCHEMA_CODES)[number] | (typeof RULE_CODES)[number];

export type CardResult =
  | { readonly ok: true; readonly card: BehaviourCard }
  | {
      readonly ok: false;
      readonly code: CardCode;
      /**
       * Where, as a JSON Pointer such as `/behaviours/0/source/url`. Empty means the card
       * itself. It holds only positions and field names of our own. When the card made up
       * a name, this points to the object that holds it.
       */
      readonly path: string;
    };

export interface ValidateOptions {
  /** The current time in milliseconds. Passed in, so that one input always gives one result. */
  readonly now: number;
}

export const MAX_CARD_BYTES = 32 * 1024;
/** The card is level 1. Each object or array inside another adds one. */
export const MAX_CARD_DEPTH = 8;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const EXTENSION = /^x-[a-z0-9-]{1,40}$/;
const ONE_DAY = 24 * 60 * 60 * 1000;

/** Ends the reading. Caught in `validateCard`, and nowhere else. */
class Refusal extends Error {
  constructor(
    readonly code: CardCode,
    readonly path: string,
  ) {
    super(code);
  }
}

/* ---- Step 1: plain data, within limits ---- */

type Plain = null | boolean | number | string | readonly Plain[] | PlainObject;
interface PlainObject {
  readonly [key: string]: Plain;
}

const encoder = new TextEncoder();

/** Fields that we named ourselves. Any other key stays out of paths. */
const OWN_FIELDS = new Set([
  "card", "vendor", "product", "product_version", "reviewed", "role", "signing", "settings", "behaviours", "not_documented",
  "scheme", "body_format", "source", "url", "quote", "name", "label", "values", "default", "where_to_check",
  "id", "summary", "when", "setting", "equals", "rewrite",
]);

/** Where a value is. Under a name that the card made up, it stays at the last object we can name. */
interface Place {
  readonly path: string;
  readonly named: boolean;
}

function into({ path, named }: Place, key: string | number): Place {
  if (!named || (typeof key === "string" && !OWN_FIELDS.has(key))) return { path, named: false };
  return { path: `${path}/${key}`, named };
}

function copyPlain(value: unknown): Plain {
  let bytes = 0;

  /** Counts the same bytes that JSON.stringify would write, and stops at the limit. */
  function spend(count: number): void {
    bytes += count;
    if (bytes > MAX_CARD_BYTES) throw new Refusal("too-large", "");
  }

  function spendText(text: string): void {
    // JSON never writes fewer bytes than the text has UTF-16 units, so this skips the work for huge text.
    if (text.length > MAX_CARD_BYTES) throw new Refusal("too-large", "");
    spend(encoder.encode(JSON.stringify(text)).length);
  }

  /** Reads one property without running a getter. */
  function own(holder: object, key: string, { path }: Place): unknown {
    const property = Object.getOwnPropertyDescriptor(holder, key);
    if (!property?.enumerable || !("value" in property)) throw new Refusal("not-plain", path);
    return property.value;
  }

  function copyArray(array: readonly unknown[], place: Place, level: number): Plain {
    if (Object.getPrototypeOf(array) !== Array.prototype) throw new Refusal("not-plain", place.path);
    // Read once, because a Proxy could answer differently each time.
    const { length } = array;
    // Every item needs at least one byte. This also stops an array that only claims to be long.
    if (length > MAX_CARD_BYTES) throw new Refusal("too-large", "");
    // Its items and "length", and nothing else. A gap makes the count too small.
    if (Reflect.ownKeys(array).length !== length + 1) throw new Refusal("not-plain", place.path);
    spend(2 + Math.max(0, length - 1));
    const copy: Plain[] = [];
    for (let index = 0; index < length; index += 1) {
      const inner = into(place, index);
      copy.push(visit(own(array, String(index), inner), inner, level + 1));
    }
    return Object.freeze(copy);
  }

  function copyObject(object: object, place: Place, level: number): Plain {
    const prototype: unknown = Object.getPrototypeOf(object);
    if (prototype !== Object.prototype && prototype !== null) throw new Refusal("not-plain", place.path);
    const keys = Reflect.ownKeys(object);
    spend(2 + Math.max(0, keys.length - 1));
    const copy = Object.create(null) as Record<string, Plain>;
    for (const key of keys) {
      if (typeof key === "symbol" || FORBIDDEN_KEYS.has(key)) throw new Refusal("not-plain", place.path);
      spendText(key);
      spend(1);
      const inner = into(place, key);
      copy[key] = visit(own(object, key, inner), inner, level + 1);
    }
    return Object.freeze(copy);
  }

  function visit(item: unknown, place: Place, level: number): Plain {
    switch (typeof item) {
      case "string":
        spendText(item);
        return item;
      case "boolean":
        spend(item ? 4 : 5);
        return item;
      case "number":
        if (!Number.isFinite(item)) throw new Refusal("not-plain", place.path);
        spend(JSON.stringify(item).length);
        return item;
      case "object":
        if (item === null) {
          spend(4);
          return null;
        }
        // A value that contains itself also ends here.
        if (level > MAX_CARD_DEPTH) throw new Refusal("too-large", place.path);
        return Array.isArray(item) ? copyArray(item, place, level) : copyObject(item, place, level);
      case "undefined":
      case "bigint":
      case "symbol":
      case "function":
        throw new Refusal("not-plain", place.path);
    }
  }

  try {
    return visit(value, { path: "", named: true }, 1);
  } catch (error) {
    if (error instanceof Refusal) throw error;
    // Only a Proxy or another exotic object can make these reads fail.
    throw new Refusal("not-plain", "");
  }
}

/* ---- Step 2: the schema ---- */

type Reader<T> = (value: Plain, path: string) => T;

function asObject(value: Plain, path: string): PlainObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Refusal("wrong-type", path);
  return value as PlainObject;
}

/** Checks the names in one object, and returns readers for its fields. */
function fields(value: Plain, path: string, required: readonly string[], optional: readonly string[] = [], extensions = false) {
  const object = asObject(value, path);
  for (const key of Object.keys(object)) {
    if (!required.includes(key) && !optional.includes(key) && !(extensions && EXTENSION.test(key))) throw new Refusal("unknown-field", path);
  }
  for (const key of required) {
    if (object[key] === undefined) throw new Refusal("missing-field", `${path}/${key}`);
  }
  return {
    has: (key: string): boolean => object[key] !== undefined,
    read: <T>(key: string, reader: Reader<T>): T => {
      const field = object[key];
      if (field === undefined) throw new Refusal("missing-field", `${path}/${key}`);
      return reader(field, `${path}/${key}`);
    },
  };
}

function string(value: Plain, path: string): string {
  if (typeof value !== "string") throw new Refusal("wrong-type", path);
  return value;
}

/** Text of 1 to `most` characters. */
const text = (most: number): Reader<string> => (value, path) => {
  const result = string(value, path);
  const length = codePoints(result);
  if (length < 1 || length > most) throw new Refusal("bad-value", path);
  return result;
};

const matching = (pattern: RegExp, most = Infinity): Reader<string> => (value, path) => {
  const result = string(value, path);
  if (!pattern.test(result) || codePoints(result) > most) throw new Refusal("bad-value", path);
  return result;
};

const list = <T>(reader: Reader<T>, least: number, most: number): Reader<readonly T[]> => (value, path) => {
  if (!Array.isArray(value)) throw new Refusal("wrong-type", path);
  const items = value as readonly Plain[];
  if (items.length < least || items.length > most) throw new Refusal("bad-value", path);
  return Object.freeze(items.map((item, index) => reader(item, `${path}/${index}`)));
};

const label = text(80);
const sentence = text(200);
const name = matching(/^[a-z][a-z0-9.-]{0,59}$/u);
const settingName = matching(/^[a-z][a-z0-9_]{0,39}$/u);
const settingValue = matching(/^[a-z0-9][a-z0-9_-]{0,39}$/u);
const behaviourId = matching(/^[a-z][a-z0-9-]{0,39}$/u);
const dateText = matching(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u);
const address = matching(/^https:\/\/[^\s]+$/u, 300);

const version: Reader<typeof CARD_VERSION> = (value, path) => {
  const result = string(value, path);
  if (result === CARD_VERSION) return CARD_VERSION;
  throw new Refusal(/^behaviour-card\/[0-9]+\.[0-9]+$/.test(result) ? "unsupported-version" : "bad-value", path);
};

const role: Reader<BehaviourCard["role"]> = (value, path) => {
  const result = string(value, path);
  if (!isRole(result)) throw new Refusal("bad-value", path);
  return result;
};

const source: Reader<Source> = (value, path) => {
  const { read } = fields(value, path, ["url", "quote"]);
  return Object.freeze({ url: read("url", address), quote: read("quote", sentence) });
};

const signing: Reader<Signing | null> = (value, path) => {
  if (value === null) return null;
  const { read } = fields(value, path, ["scheme", "body_format", "source"]);
  return Object.freeze({ scheme: read("scheme", name), body_format: read("body_format", name), source: read("source", source) });
};

const settingValues: Reader<readonly string[]> = (value, path) => {
  const values = list(settingValue, 2, 8)(value, path);
  if (new Set(values).size !== values.length) throw new Refusal("bad-value", path);
  return values;
};

const setting: Reader<Setting> = (value, path) => {
  const { has, read } = fields(value, path, ["name", "label", "values", "where_to_check"], ["default"]);
  return Object.freeze({
    name: read("name", settingName),
    label: read("label", label),
    values: read("values", settingValues),
    ...(has("default") ? { default: read("default", settingValue) } : {}),
    where_to_check: read("where_to_check", sentence),
  });
};

const when: Reader<When> = (value, path) => {
  if (value === "always") return value;
  if (typeof value === "string") throw new Refusal("bad-value", path);
  const { read } = fields(value, path, ["setting", "equals"]);
  return Object.freeze({ setting: read("setting", settingName), equals: read("equals", settingValue) });
};

const behaviour: Reader<Behaviour> = (value, path) => {
  const { read } = fields(value, path, ["id", "summary", "when", "rewrite", "source"]);
  return Object.freeze({
    id: read("id", behaviourId),
    summary: read("summary", sentence),
    when: read("when", when),
    rewrite: read("rewrite", (item, place) => (item === null ? null : name(item, place))),
    source: read("source", source),
  });
};

function readCard(value: Plain): BehaviourCard {
  // Version first. Every other rule here is about version 0.1 only.
  const claimed = asObject(value, "")["card"];
  if (claimed !== undefined) version(claimed, "/card");

  const { has, read } = fields(
    value,
    "",
    ["card", "vendor", "product", "product_version", "reviewed", "role", "settings", "behaviours", "not_documented"],
    ["signing"],
    true,
  );
  return Object.freeze({
    card: read("card", version),
    vendor: read("vendor", label),
    product: read("product", label),
    product_version: read("product_version", label),
    reviewed: read("reviewed", dateText),
    role: read("role", role),
    ...(has("signing") ? { signing: read("signing", signing) } : {}),
    settings: read("settings", list(setting, 0, 20)),
    behaviours: read("behaviours", list(behaviour, 0, 40)),
    not_documented: read("not_documented", list(label, 0, 20)),
  });
}

/* ---- Step 3: rules beyond the schema ---- */

function checkText(value: Plain | BehaviourCard | undefined, path: string): void {
  if (typeof value === "string") {
    if (hasHiddenCharacters(value)) throw new Refusal("bad-text", path);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value) as [string, Plain][]) checkText(item, `${path}/${key}`);
  }
}

function checkUnique(names: readonly string[], place: (index: number) => string): void {
  const seen = new Set<string>();
  names.forEach((item, index) => {
    if (seen.has(item)) throw new Refusal("duplicate-id", place(index));
    seen.add(item);
  });
}

function checkDate(date: string, now: number, path: string): void {
  const read = new Date(`${date}T00:00:00.000Z`);
  // 30 February either fails to parse or comes back as another day.
  if (Number.isNaN(read.getTime()) || read.toISOString().slice(0, 10) !== date) throw new Refusal("bad-date", path);
  const tomorrow = new Date(now + ONE_DAY).toISOString().slice(0, 10);
  if (date > tomorrow) throw new Refusal("bad-date", path);
}

function checkSource(item: Source, path: string): void {
  if (!checkAddress(item.url).ok) throw new Refusal("bad-url", `${path}/url`);
}

function checkRules(card: BehaviourCard, now: number): void {
  checkText(card, "");
  checkDate(card.reviewed, now, "/reviewed");
  if (card.signing) checkSource(card.signing.source, "/signing/source");

  checkUnique(card.settings.map((item) => item.name), (index) => `/settings/${index}/name`);
  card.settings.forEach((item, index) => {
    if (item.default !== undefined && !item.values.includes(item.default)) throw new Refusal("unknown-setting", `/settings/${index}/default`);
  });

  checkUnique(card.behaviours.map((item) => item.id), (index) => `/behaviours/${index}/id`);
  card.behaviours.forEach((item, index) => {
    checkSource(item.source, `/behaviours/${index}/source`);
    const condition = item.when;
    if (condition === "always") return;
    const named = card.settings.find((candidate) => candidate.name === condition.setting);
    if (!named) throw new Refusal("unknown-setting", `/behaviours/${index}/when/setting`);
    if (!named.values.includes(condition.equals)) throw new Refusal("unknown-setting", `/behaviours/${index}/when/equals`);
  });
}

/**
 * Returns a new frozen card that holds only known fields, or the first rule it breaks.
 * It never returns the refused value, and no card can make it throw.
 *
 * @throws RangeError when `now` is not a usable time, which is a mistake in the caller.
 */
export function validateCard(value: unknown, { now }: ValidateOptions): CardResult {
  if (Number.isNaN(new Date(now + ONE_DAY).getTime())) throw new RangeError("validateCard: now is not a valid time");
  try {
    const card = readCard(copyPlain(value));
    checkRules(card, now);
    return { ok: true, card };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, code: error.code, path: error.path };
    throw error;
  }
}
