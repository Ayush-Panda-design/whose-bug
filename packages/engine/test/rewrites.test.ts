import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { REWRITES } from "@whose-bug/contracts";
import type { RewriteName } from "@whose-bug/contracts";
import { STYLES, addBom, applyRewrite, lfToCrlf, rebuild } from "@whose-bug/engine";
import type { StyleName } from "@whose-bug/engine";
import { bytes, text } from "./sign.js";

const change = (name: RewriteName, source: string): string | null => {
  const out = applyRewrite(name, bytes(source));
  return out && text(out);
};

/** One body with something for every rewrite to do. Every expected line below was written by hand. */
const BODY = String.raw`{ "b" : 1.50,"a":"caf\u00e9 / \/ é","10":null, "9":[1e2 ,null,{"z":null,"B":-0}],"a":"\ud83d\ude00","n":12345678901234567890 }` + "\n";

const EXPECTED: Readonly<Record<Extract<RewriteName, `json.${string}`>, string>> = {
  "json.compact": '{"b":1.50,"a":"café / / é","10":null,"9":[1e2,null,{"z":null,"B":-0}],"a":"😀","n":12345678901234567890}',
  "json.spaced": '{"b": 1.50, "a": "café / / é", "10": null, "9": [1e2, null, {"z": null, "B": -0}], "a": "😀", "n": 12345678901234567890}',
  "json.spaced-ascii": String.raw`{"b": 1.50, "a": "caf\u00e9 / / \u00e9", "10": null, "9": [1e2, null, {"z": null, "B": -0}], "a": "\ud83d\ude00", "n": 12345678901234567890}`,
  "json.js-roundtrip": '{"9":[100,null,{"z":null,"B":0}],"10":null,"b":1.5,"a":"😀","n":12345678901234567000}',
  "json.sorted-keys": '{"10":null,"9":[1e2,null,{"B":-0,"z":null}],"a":"café / / é","a":"😀","b":1.50,"n":12345678901234567890}',
  "json.drop-nulls": '{"b":1.50,"a":"café / / é","9":[1e2,null,{"B":-0}],"a":"😀","n":12345678901234567890}',
};

for (const [name, expected] of Object.entries(EXPECTED) as [RewriteName, string][]) {
  test(`${name} gives the bytes written by hand`, () => {
    assert.equal(change(name, BODY), expected);
    // Doing it twice changes nothing more.
    assert.equal(change(name, expected), expected);
  });
}

test("the text rewrites change exactly one thing", () => {
  assert.equal(change("text.add-trailing-newline", "a"), "a\n");
  assert.equal(change("text.add-trailing-newline", "a\n"), "a\n\n");
  assert.equal(change("text.strip-trailing-newline", "a\n\n"), "a\n");
  assert.equal(change("text.strip-trailing-newline", "a\r\n"), "a");
  assert.equal(change("text.strip-trailing-newline", "a\r"), "a\r");
  assert.equal(change("text.strip-trailing-newline", "a"), "a");
  assert.equal(change("text.crlf-to-lf", "a\r\nb\rc\n\r\r\n"), "a\nb\rc\n\r\n");
  assert.equal(change("text.strip-bom", "\ufeffa\ufeff"), "a\ufeff");
  assert.equal(change("text.strip-bom", "a"), "a");
});

test("every name in the vocabulary is a rewrite, and none changes its input", () => {
  for (const name of REWRITES) {
    const input = bytes(BODY);
    applyRewrite(name, input);
    assert.deepEqual(input, bytes(BODY), name);
  }
});

test("text rewrites work on any bytes, and JSON ones do not apply to what is not strict JSON", () => {
  const broken = Uint8Array.of(0x22, 0xff, 0x22, 0x0a);
  assert.deepEqual(applyRewrite("text.strip-trailing-newline", broken), broken.slice(0, 3));
  for (const name of REWRITES.filter((each) => each.startsWith("json."))) {
    assert.equal(applyRewrite(name, broken), null, name);
    for (const source of ["", "\ufeff{}", "{,}", "a=1&b=2"]) assert.equal(change(name, source), null, `${name} ${source}`);
  }
  for (const name of REWRITES.filter((each) => each.startsWith("text."))) assert.ok(applyRewrite(name, new Uint8Array()));
});

test("sorting is by UTF-16 code unit, so an emoji comes before a private-use letter", () => {
  assert.equal(change("json.sorted-keys", '{"\ue000":1,"😀":2,"a":3,"Z":4,"":5}'), '{"":5,"Z":4,"a":3,"😀":2,"\ue000":1}');
});

test("control characters, line separators and half pairs are written as JavaScript writes them", () => {
  const source = String.raw`"\u0000\u001F\u007f\b\f\n\r\t\"\\\u2028\ud800"`;
  assert.equal(change("json.compact", source), JSON.stringify(JSON.parse(source)));
  assert.equal(change("json.spaced-ascii", source), String.raw`"\u0000\u001f` + "\u007f" + String.raw`\b\f\n\r\t\"\\\u2028\ud800"`);
});

test("the four formats differ only in spacing and escapes", () => {
  const source = '{"u":"https://x.test/é","l":[1.0,true]}';
  const expected: Record<StyleName, string> = {
    "json.compact": source,
    "json.spaced": '{"u": "https://x.test/é", "l": [1.0, true]}',
    "json.spaced-ascii": String.raw`{"u": "https://x.test/\u00e9", "l": [1.0, true]}`,
    "json.compact-ascii-slash": String.raw`{"u":"https:\/\/x.test\/\u00e9","l":[1.0,true]}`,
  };
  for (const from of Object.values(expected)) {
    for (const style of Object.keys(STYLES) as StyleName[]) assert.equal(text(rebuild(style, bytes(from)) ?? bytes("")), expected[style]);
  }
});

test("json.js-roundtrip is what a real JavaScript engine does", async () => {
  // Keys that JavaScript treats in a special way, and numbers that it cannot hold.
  const key = fc.constantFrom("a", "b", "2", "10", "01", "-1", "4294967294", "4294967295", "4294967296", "__proto__", "constructor", "é", "");
  const number = fc.constantFrom("0", "-0", "1.0", "1e3", "1E-7", "1e21", "1e400", "-1e400", "0.1", "12345678901234567890", "5e-324", "1e-400", "100000000000000000000");
  const { value } = fc.letrec<{ value: string }>((tie) => ({
    value: fc.oneof(
      { maxDepth: 3 },
      number,
      fc.constantFrom("null", "true", '"x"', '"\\u00e9"', '"\\/"'),
      fc.array(tie("value"), { maxLength: 4 }).map((items) => `[ ${items.join(" , ")} ]`),
      fc.array(fc.tuple(key, tie("value")), { maxLength: 6 }).map((members) => `{${members.map(([name, each]) => `${JSON.stringify(name)} : ${each}`).join(",")}}`),
    ),
  }));
  await fc.assert(
    fc.property(value, (source) => {
      assert.equal(change("json.js-roundtrip", source), JSON.stringify(JSON.parse(source)));
    }),
    { seed: 20261230, numRuns: 2000 },
  );
});

test("undoing a text rewrite gives something that the rewrite turns back", () => {
  assert.equal(text(lfToCrlf(bytes("a\nb\r\nc\r"))), "a\r\nb\r\nc\r");
  assert.equal(text(addBom(bytes("a"))), "\ufeffa");
  assert.deepEqual(applyRewrite("text.strip-bom", addBom(bytes("a"))), bytes("a"));
});
