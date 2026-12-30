import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { MAX_JSON_DEPTH, MAX_JSON_VALUES, decodeUtf8, encodeUtf8, readJson, stringValue, writeJson } from "@whose-bug/engine";
import { bytes } from "./sign.js";

/** Read then write. Null when it is not JSON. */
function again(source: string): string | null {
  const read = readJson(source);
  return read.ok ? writeJson(read.document) : null;
}

const native = (source: string): boolean => {
  try {
    JSON.parse(source);
    return true;
  } catch {
    return false;
  }
};

test("read then write returns the same text", () => {
  for (const source of [
    "{}", "[]", "{ }", "[\n]", "null", " true ", '""', "0", "-0", "-0.0", "1.0", "1e5", "1E+05", "12.50",
    "123456789012345678901234567890.123456789012345678901234567890", "1e400", `1${"0".repeat(5000)}`,
    '{"a":1,"a":2, "b" :\t[1 , 2,\r\n3 ] ,"":{"\\u0061":"\\/\\u00e9é\\ud83d\\ude00😀\\ud800"}}\n',
    '{"__proto__":{"x":1},"constructor":2,"10":1,"9":2}',
    '"\u2028\u2029\u007f"',
  ]) assert.equal(again(source), source);
});

test("bytes survive too, with text that is not ASCII", () => {
  const body = bytes('{ "naïve" : "Zoë 😀 日本" }\r\n');
  assert.deepEqual(encodeUtf8(again(decodeUtf8(body) ?? "") ?? ""), body);
});

test("what is not JSON is refused, as the built-in reader does", () => {
  for (const source of [
    "", " ", "{", "}", "[1,]", "[,1]", "[1 2]", '{"a":1,}', '{"a"}', '{"a":}', "{a:1}", "{'a':1}", '{"a":1}}', "[1]x", "01", "1.", ".5", "+1", "-",
    "1e", "0x10", "NaN", "Infinity", "undefined", "tru", "nullx", '"', '"\\x"', '"\\u12"', '"a\nb"', '"a\tb"', "// x\n1", "/* */1", "\ufeff{}", "\u00a01", "\u000b1",
  ]) {
    assert.equal(native(source), false, JSON.stringify(source));
    assert.deepEqual(readJson(source), { ok: false, reason: "not-json" }, JSON.stringify(source));
  }
});

test("any text: the same answer as the built-in reader, and nothing is lost", async () => {
  const spaced = fc.tuple(fc.json({ maxDepth: 4 }), fc.constantFrom("", " ", "\n", "\r\n\t")).map(([json, space]) => `${space}${json.replace(/,"/g, `,${space}"`)}${space}`);
  const damaged = fc.tuple(fc.json({ maxDepth: 3 }), fc.nat(), fc.constantFrom("", ",", '"', "}", "\\", "0", "e")).map(([json, at, extra]) => {
    const place = at % (json.length + 1);
    return json.slice(0, place) + extra + json.slice(place + 1);
  });
  await fc.assert(
    fc.property(fc.oneof(spaced, damaged, fc.string()), (source) => {
      assert.equal(again(source), native(source) ? source : null);
    }),
    { seed: 20261230, numRuns: 3000 },
  );
});

test("limits: 64 levels and 20,000 values are read, and one more is refused", () => {
  const nested = (depth: number) => "[".repeat(depth) + "]".repeat(depth);
  assert.equal(again(nested(MAX_JSON_DEPTH)), nested(MAX_JSON_DEPTH));
  assert.deepEqual(readJson(nested(MAX_JSON_DEPTH + 1)), { ok: false, reason: "json-too-deep" });
  assert.deepEqual(readJson('{"a":'.repeat(100_000)), { ok: false, reason: "json-too-deep" });
  // The list itself is one value.
  const list = (length: number) => `[${Array(length).fill("0").join(",")}]`;
  assert.equal(readJson(list(MAX_JSON_VALUES - 1)).ok, true);
  assert.deepEqual(readJson(list(MAX_JSON_VALUES)), { ok: false, reason: "json-too-many-values" });
});

test("one string can fill the whole body, with or without escapes", () => {
  for (const source of [`"${"x".repeat(262_142)}"`, `"${"\\u00e9".repeat(43_690)}"`, `"${"\\n".repeat(131_071)}"`]) assert.equal(again(source), source);
  assert.deepEqual(readJson(`"${"\\n".repeat(131_071)}`), { ok: false, reason: "not-json" });
});

test("a string's meaning is the one the built-in reader gives", async () => {
  const written = fc.array(fc.oneof(fc.constantFrom("\\n", "\\/", "\\\\", '\\"', "\\u00e9", "\\uD83D\\ude00", "\\ud800", "\\b\\f\\r\\t", "/", "é"), fc.stringMatching(/^[ -!#-[\]-~]*$/)));
  await fc.assert(
    fc.property(written, (parts) => {
      const text = `"${parts.join("")}"`;
      assert.equal(stringValue(text), JSON.parse(text));
    }),
    { seed: 20261230, numRuns: 1000 },
  );
});

test("an error never holds any of the text", () => {
  const read = readJson('{"secret-marker": oops}');
  assert.equal(JSON.stringify(read).includes("marker"), false);
});
