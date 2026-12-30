/**
 * Reads JSON without losing anything. The tree keeps the original text of every number and
 * string, the order of keys, keys that appear twice, and all spacing, so writing it back
 * gives the same characters. The built-in reader does none of that.
 *
 * It accepts exactly RFC 8259. A byte order mark is not part of that grammar.
 */
import { MAX_JSON_DEPTH, MAX_JSON_VALUES } from "./bytes.js";

/** Spacing is kept as text. An empty string means none. */
export type JsonValue =
  | { readonly kind: "literal"; readonly text: "true" | "false" | "null" }
  | { readonly kind: "number"; readonly text: string }
  /** `text` holds the quotes and escapes as written. */
  | { readonly kind: "string"; readonly text: string }
  | { readonly kind: "array"; readonly items: readonly JsonItem[]; /** Spacing inside an empty list. */ readonly inside: string }
  | { readonly kind: "object"; readonly members: readonly JsonMember[]; readonly inside: string };

export interface JsonItem {
  readonly before: string;
  readonly value: JsonValue;
  readonly after: string;
}

export interface JsonMember extends JsonItem {
  /** The key as written, with quotes and escapes. `before` is the spacing in front of it. */
  readonly key: string;
  readonly afterKey: string;
  readonly beforeValue: string;
}

/** The whole text: one value, with the spacing around it. */
export type JsonDocument = JsonItem;

export type JsonRead =
  | { readonly ok: true; readonly document: JsonDocument }
  | { readonly ok: false; readonly reason: "not-json" | "json-too-deep" | "json-too-many-values" };

class Refused extends Error {
  constructor(readonly reason: Extract<JsonRead, { ok: false }>["reason"]) {
    // Never the text or the place, because errors can end up anywhere.
    super(reason);
  }
}

const SPACE = /[ \t\n\r]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
// Runs of plain characters are one step each. One step per character could run out of stack on a long string.
const STRING = /"[^"\\\u0000-\u001f]*(?:\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})[^"\\\u0000-\u001f]*)*"/y;
const LITERAL = /true|false|null/y;

class Reader {
  private at = 0;
  private values = 0;

  constructor(private readonly source: string) {}

  document(): JsonDocument {
    const before = this.space();
    const value = this.value(0);
    const after = this.space();
    if (this.at !== this.source.length) throw new Refused("not-json");
    return { before, value, after };
  }

  private match(pattern: RegExp): string | null {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.source)?.[0];
    if (found === undefined) return null;
    this.at += found.length;
    return found;
  }

  private need(pattern: RegExp): string {
    const found = this.match(pattern);
    if (found === null) throw new Refused("not-json");
    return found;
  }

  private space(): string {
    return this.need(SPACE);
  }

  private take(character: string): boolean {
    if (this.source[this.at] !== character) return false;
    this.at += 1;
    return true;
  }

  /** `depth` counts the lists and objects around this value. */
  private value(depth: number): JsonValue {
    this.values += 1;
    if (this.values > MAX_JSON_VALUES) throw new Refused("json-too-many-values");
    switch (this.source.charAt(this.at)) {
      case "{":
        return this.object(depth + 1);
      case "[":
        return this.array(depth + 1);
      case '"':
        return { kind: "string", text: this.need(STRING) };
      case "t":
      case "f":
      case "n":
        return { kind: "literal", text: this.need(LITERAL) as "true" | "false" | "null" };
      default:
        return { kind: "number", text: this.need(NUMBER) };
    }
  }

  private array(depth: number): JsonValue {
    if (depth > MAX_JSON_DEPTH) throw new Refused("json-too-deep");
    this.at += 1;
    const items: JsonItem[] = [];
    let before = this.space();
    if (this.take("]")) return { kind: "array", items, inside: before };
    for (;;) {
      const value = this.value(depth);
      const after = this.space();
      items.push({ before, value, after });
      if (this.take("]")) return { kind: "array", items, inside: "" };
      if (!this.take(",")) throw new Refused("not-json");
      before = this.space();
    }
  }

  private object(depth: number): JsonValue {
    if (depth > MAX_JSON_DEPTH) throw new Refused("json-too-deep");
    this.at += 1;
    const members: JsonMember[] = [];
    let before = this.space();
    if (this.take("}")) return { kind: "object", members, inside: before };
    for (;;) {
      const key = this.need(STRING);
      const afterKey = this.space();
      if (!this.take(":")) throw new Refused("not-json");
      const beforeValue = this.space();
      const value = this.value(depth);
      const after = this.space();
      members.push({ before, key, afterKey, beforeValue, value, after });
      if (this.take("}")) return { kind: "object", members, inside: "" };
      if (!this.take(",")) throw new Refused("not-json");
      before = this.space();
    }
  }
}

export function readJson(source: string): JsonRead {
  try {
    return { ok: true, document: new Reader(source).document() };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reason: error.reason };
    throw error;
  }
}

/** Writes exactly what was read. */
export function writeJson({ before, value, after }: JsonDocument): string {
  return before + writeValue(value) + after;
}

function writeValue(value: JsonValue): string {
  switch (value.kind) {
    case "literal":
    case "number":
    case "string":
      return value.text;
    case "array":
      return `[${value.inside}${value.items.map(writeJson).join(",")}]`;
    case "object":
      return `{${value.inside}${value.members.map((member) => `${member.before}${member.key}${member.afterKey}:${member.beforeValue}${writeValue(member.value)}${member.after}`).join(",")}}`;
  }
}

const ESCAPES: Readonly<Record<string, string>> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };

/** What a string as written means. Half of a surrogate pair stays half. */
export function stringValue(text: string): string {
  const inner = text.slice(1, -1);
  if (!inner.includes("\\")) return inner;
  return inner.replace(/\\(?:u([0-9a-fA-F]{4})|(.))/g, (_, hex: string | undefined, character = "") =>
    hex === undefined ? (ESCAPES[character as string] ?? (character as string)) : String.fromCharCode(Number.parseInt(hex, 16)),
  );
}
