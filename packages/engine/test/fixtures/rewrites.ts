// Bytes written by hand. The engine and the generator are both checked against them.
import type { RewriteName } from "@whose-bug/contracts";

/** One body with something for every JSON rewrite to do. */
export const BODY = String.raw`{ "b" : 1.50,"a":"caf\u00e9 / \/ é","10":null, "9":[1e2 ,null,{"z":null,"B":-0}],"a":"\ud83d\ude00","n":12345678901234567890 }` + "\n";

export const JSON_REWRITES: Readonly<Record<Extract<RewriteName, `json.${string}`>, string>> = {
  "json.compact": '{"b":1.50,"a":"café / / é","10":null,"9":[1e2,null,{"z":null,"B":-0}],"a":"😀","n":12345678901234567890}',
  "json.spaced": '{"b": 1.50, "a": "café / / é", "10": null, "9": [1e2, null, {"z": null, "B": -0}], "a": "😀", "n": 12345678901234567890}',
  "json.spaced-ascii": String.raw`{"b": 1.50, "a": "caf\u00e9 / / \u00e9", "10": null, "9": [1e2, null, {"z": null, "B": -0}], "a": "\ud83d\ude00", "n": 12345678901234567890}`,
  "json.js-roundtrip": '{"9":[100,null,{"z":null,"B":0}],"10":null,"b":1.5,"a":"😀","n":12345678901234567000}',
  "json.sorted-keys": '{"10":null,"9":[1e2,null,{"B":-0,"z":null}],"a":"café / / é","a":"😀","b":1.50,"n":12345678901234567890}',
  "json.drop-nulls": '{"b":1.50,"a":"café / / é","9":[1e2,null,{"B":-0}],"a":"😀","n":12345678901234567890}',
};

export const TEXT_REWRITES: readonly (readonly [name: RewriteName, before: string, after: string])[] = [
  ["text.add-trailing-newline", "a", "a\n"],
  ["text.add-trailing-newline", "a\n", "a\n\n"],
  ["text.strip-trailing-newline", "a\n\n", "a\n"],
  ["text.strip-trailing-newline", "a\r\n", "a"],
  ["text.strip-trailing-newline", "a\r", "a\r"],
  ["text.strip-trailing-newline", "a", "a"],
  ["text.crlf-to-lf", "a\r\nb\rc\n\r\r\n", "a\nb\rc\n\r\n"],
  ["text.strip-bom", "\ufeffa\ufeff", "a\ufeff"],
  ["text.strip-bom", "a", "a"],
];
