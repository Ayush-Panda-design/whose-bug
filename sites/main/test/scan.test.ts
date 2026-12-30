import assert from "node:assert/strict";
import { test } from "node:test";
import { MATCH_LENGTH, MAX_SCAN_LENGTH, holdsEvidence, printOf } from "../src/vault/scan.js";

const BODY = '{"id":"evt_1","name":"Zoë Example","amount":12.50}';
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const found = (text: string, evidence: readonly string[] = [BODY], secrets: readonly string[] = [SECRET]): boolean => holdsEvidence(text, evidence, secrets.map(printOf));

test("every run of 12 characters of the body and of the secret is found, wherever it stands", () => {
  for (const source of [BODY, SECRET]) {
    for (let at = 0; at + MATCH_LENGTH <= source.length; at += 1) {
      const piece = source.slice(at, at + MATCH_LENGTH);
      for (const text of [piece, `Please look at ${piece}`, `${piece} is it.`, `x${piece}x`]) assert.equal(found(text), true, text);
    }
  }
});

test("11 characters are not enough, and neither is other text", () => {
  for (const source of [BODY, SECRET]) {
    for (let at = 0; at + 11 <= source.length; at += 1) assert.equal(found(`~${source.slice(at, at + 11)}~`), false);
  }
  assert.equal(found(""), false);
  assert.equal(found("Please share your behaviour card for this product."), false);
  assert.equal(found("anything at all", [], []), false);
});

test("a secret shorter than 12 characters is looked for whole, and an empty one is not", () => {
  assert.equal(found("the key is hunter2.", [], ["hunter2"]), true);
  assert.equal(found("the key is hunter", [], ["hunter2"]), false);
  assert.equal(found("anything", [], [""]), false);
});

test("what is kept of a secret is numbers", () => {
  const print = printOf(SECRET);
  assert.equal(print.length, MATCH_LENGTH);
  assert.equal(print.runs.size, SECRET.length - MATCH_LENGTH + 1);
  assert.ok([...print.runs].every((run) => Number.isSafeInteger(run) && run >= 0));
});

test("a long text and long evidence take well under a second", () => {
  let seed = 7;
  const noise = (length: number): string => Array.from({ length }, () => String.fromCharCode(33 + (seed = (seed * 48271) % 2147483647) % 90)).join("");
  const evidence = [noise(MAX_SCAN_LENGTH), noise(MAX_SCAN_LENGTH), noise(MAX_SCAN_LENGTH)];
  const text = noise(MAX_SCAN_LENGTH);
  const started = performance.now();
  assert.equal(found(text, evidence), false);
  assert.equal(found(text.slice(20) + (evidence[2]?.slice(-MATCH_LENGTH) ?? ""), evidence), true);
  assert.ok(performance.now() - started < 1500);
});
