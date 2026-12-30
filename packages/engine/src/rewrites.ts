/** The fixed vocabulary of changes, bytes in and bytes out. A desk can name one, and can never send code. */
import type { RewriteName } from "@whose-bug/contracts";
import { decodeUtf8, encodeUtf8, joinBytes } from "./bytes.js";
import { STYLES, writeStyled } from "./formats.js";
import type { StyleName } from "./formats.js";
import { readJson, stringValue } from "./lossless-json.js";
import type { JsonItem, JsonMember, JsonRead, JsonValue } from "./lossless-json.js";

const LF = 0x0a;
const CR = 0x0d;
const BOM = Uint8Array.of(0xef, 0xbb, 0xbf);

/** The same bytes are read once. The entry goes away with the bytes. */
const readBefore = new WeakMap<Uint8Array, JsonRead | null>();

/** Null means that the bytes are not UTF-8. */
export function readJsonBytes(bytes: Uint8Array): JsonRead | null {
  const known = readBefore.get(bytes);
  if (known !== undefined) return known;
  const text = decodeUtf8(bytes);
  const read = text === null ? null : readJson(text);
  readBefore.set(bytes, read);
  return read;
}

const plain = (value: JsonValue): JsonItem => ({ before: "", value, after: "" });
const member = ({ key }: JsonMember, value: JsonValue): JsonMember => ({ ...plain(value), key, afterKey: "", beforeValue: "" });

/** Changes every value from the inside out. */
function mapValues(value: JsonValue, change: (value: JsonValue) => JsonValue): JsonValue {
  switch (value.kind) {
    case "array":
      return change({ ...value, items: value.items.map((item) => plain(mapValues(item.value, change))) });
    case "object":
      return change({ ...value, members: value.members.map((each) => member(each, mapValues(each.value, change))) });
    case "literal":
    case "number":
    case "string":
      return change(value);
  }
}

const changeMembers = (value: JsonValue, change: (members: readonly JsonMember[]) => readonly JsonMember[]): JsonValue =>
  value.kind === "object" ? { ...value, members: change(value.members) } : value;

const sortKeys = (value: JsonValue): JsonValue =>
  changeMembers(value, (members) => {
    const keyed = members.map((each) => ({ each, name: stringValue(each.key) }));
    // `<` compares UTF-16 code units. Keys that appear twice stay in their order.
    return keyed.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map(({ each }) => each);
  });

const dropNulls = (value: JsonValue): JsonValue =>
  changeMembers(value, (members) => members.filter((each) => !(each.value.kind === "literal" && each.value.text === "null")));

/** A key that a JavaScript object keeps as an array index, before all others and in number order. */
const isIndex = (key: string): boolean => /^(?:0|[1-9]\d{0,9})$/.test(key) && Number(key) < 4_294_967_295;

/** What `JSON.stringify(JSON.parse(text))` does to numbers, repeated keys and the order of keys. */
function javaScriptValue(value: JsonValue): JsonValue {
  if (value.kind === "number") {
    const number = Number(value.text);
    // JSON.stringify writes null for a number that is too large, and 0 for minus zero.
    return Number.isFinite(number) ? { kind: "number", text: String(number) } : { kind: "literal", text: "null" };
  }
  return changeMembers(value, (members) => {
    // A Map keeps a repeated key at its first place, with its last value, as an object does.
    const last = new Map(members.map((each) => [stringValue(each.key), each]));
    const names = [...last.keys()];
    const ordered = [...names.filter(isIndex).sort((a, b) => Number(a) - Number(b)), ...names.filter((name) => !isIndex(name))];
    return ordered.flatMap((name) => last.get(name) ?? []);
  });
}

function json(change: (value: JsonValue) => JsonValue, style: StyleName) {
  return (bytes: Uint8Array): Uint8Array | null => {
    const read = readJsonBytes(bytes);
    return read?.ok ? encodeUtf8(writeStyled(change(read.document.value), STYLES[style])) : null;
  };
}

const same = (value: JsonValue): JsonValue => value;

function stripNewline(bytes: Uint8Array): Uint8Array {
  if (bytes.at(-1) !== LF) return bytes;
  return bytes.slice(0, bytes.at(-2) === CR ? -2 : -1);
}

const REWRITES: Readonly<Record<RewriteName, (bytes: Uint8Array) => Uint8Array | null>> = {
  "json.compact": json(same, "json.compact"),
  "json.spaced": json(same, "json.spaced"),
  "json.spaced-ascii": json(same, "json.spaced-ascii"),
  "json.js-roundtrip": json((value) => mapValues(value, javaScriptValue), "json.compact"),
  "json.sorted-keys": json((value) => mapValues(value, sortKeys), "json.compact"),
  "json.drop-nulls": json((value) => mapValues(value, dropNulls), "json.compact"),
  "text.add-trailing-newline": (bytes) => joinBytes(bytes, Uint8Array.of(LF)),
  "text.strip-trailing-newline": stripNewline,
  "text.crlf-to-lf": (bytes) => bytes.filter((byte, index) => !(byte === CR && bytes[index + 1] === LF)),
  "text.strip-bom": (bytes) => (BOM.every((byte, index) => bytes[index] === byte) ? bytes.slice(BOM.length) : bytes),
};

/** The bytes after the rewrite, or null when it does not apply because they are not strict JSON. */
export const applyRewrite = (name: RewriteName, bytes: Uint8Array): Uint8Array | null => REWRITES[name](bytes);

/** Writes the same values in another format, to rebuild what a sender could have written. Null when it is not JSON. */
export const rebuild = (style: StyleName, bytes: Uint8Array): Uint8Array | null => json(same, style)(bytes);

/* ---- Undoing the text rewrites. The result is only ever a candidate. ---- */

export const addBom = (bytes: Uint8Array): Uint8Array => joinBytes(BOM, bytes);

/** Puts a carriage return before every line feed that has none. */
export function lfToCrlf(bytes: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (const [index, byte] of bytes.entries()) {
    if (byte === LF && bytes[index - 1] !== CR) out.push(CR);
    out.push(byte);
  }
  return Uint8Array.from(out);
}
