import assert from "node:assert/strict";
import { test } from "node:test";
import type { KeyForm } from "@whose-bug/contracts";
import { checkTimestamp, createOracle, importKeys, keyFormsOf, readHeaders, schemeOf, usualKeyForm } from "@whose-bug/engine";
import type { CaseInput, DeliveryHeader } from "@whose-bug/engine";
import { OFFICIAL, bytes, decodedKey, standardHeaders, standardSignature, stripeHeaders, stripeSignature, textKey } from "./sign.js";
import type { Pair } from "./sign.js";

const BODY = bytes(OFFICIAL.body);
const OTHER = "whsec_C2FVsBQIhrscChlQIMV+b5sSYspob7oD";
const STANDARD_1: KeyForm = "standard-webhooks.v1/secret-1/decoded";
const STRIPE_1: KeyForm = "timestamp-body.v1/secret-1/text";

async function matches(headers: readonly Pair[], secrets: readonly string[], body = BODY): Promise<readonly KeyForm[]> {
  const delivery = readHeaders(headers);
  if (!delivery.ok) throw new Error(delivery.reason);
  return createOracle(delivery.headers, await importKeys(secrets))(body);
}

const problem = (headers: readonly Pair[]): string => {
  const delivery = readHeaders(headers);
  return delivery.ok ? "ok" : delivery.reason;
};

/* ---- Standard Webhooks, from the official library's own tests ---- */

const official: Pair[] = [
  ["webhook-id", OFFICIAL.id],
  ["webhook-timestamp", OFFICIAL.timestamp],
  ["webhook-signature", OFFICIAL.signature],
];

test("the official Standard Webhooks vector passes, with and without the prefix", async () => {
  assert.deepEqual(await matches(official, [OFFICIAL.secret]), [STANDARD_1]);
  assert.deepEqual(await matches(official, [OFFICIAL.secret.slice("whsec_".length)]), [STANDARD_1]);
});

test("one changed byte, ID or timestamp fails", async () => {
  assert.deepEqual(await matches(official, [OFFICIAL.secret], bytes(OFFICIAL.body.replace("4", "5"))), []);
  for (const index of [0, 1]) {
    const changed = official.map(([name, value], at): Pair => [name, at === index ? value.replace(/.$/, "7") : value]);
    assert.deepEqual(await matches(changed, [OFFICIAL.secret]), []);
  }
});

test("the right signature is found among others, and broken ones are skipped", async () => {
  const others = "v1,Ceo5qEr07ixe2NLpvHk3FH9bwy/WavXrAFQ/9tdO6mc= v2,Ceo5qEr07ixe2NLpvHk3FH9bwy/WavXrAFQ/9tdO6mc=";
  const headers = (value: string): Pair[] => [...official.slice(0, 2), ["webhook-signature", value]];
  assert.deepEqual(await matches(headers(`${others} v1 v1,not-base64! ${OFFICIAL.signature} v1,`), [OFFICIAL.secret]), [STANDARD_1]);
  assert.deepEqual(await matches(headers(others), [OFFICIAL.secret]), []);
});

test("header names may be in any case, and copied spaces do not matter", async () => {
  const headers = official.map(([name, value]): Pair => [` ${name.toUpperCase()} `, ` ${value}\r\n`]).reverse();
  assert.deepEqual(await matches(headers, [`${OFFICIAL.secret}\n`]), [STANDARD_1]);
});

/* ---- Stripe-style. Made with Node's HMAC: its libraries' tests hold no fixed signature. ---- */

test("a Stripe-style header passes with the whole secret as text, under any header name", async () => {
  const headers = stripeHeaders(textKey(OFFICIAL.secret), BODY);
  assert.deepEqual(await matches(headers, [OFFICIAL.secret]), [STRIPE_1]);
  assert.deepEqual(await matches([["content-type", "application/json"], ["Stripe-Signature", headers[0]?.[1] ?? ""]], [OFFICIAL.secret]), [STRIPE_1]);
});

test("several v1 entries and an old v0 are read, and capital hex is no match", async () => {
  const good = stripeSignature(textKey(OFFICIAL.secret), OFFICIAL.timestamp, BODY);
  const header = (rest: string): Pair[] => [["x-signature", `t=${OFFICIAL.timestamp},${rest}`]];
  assert.deepEqual(await matches(header(`v1=${"0".repeat(64)},${good},v0=${"1".repeat(64)}`), [OFFICIAL.secret]), [STRIPE_1]);
  assert.deepEqual(await matches(header(good.toUpperCase().replace("V1", "v1")), [OFFICIAL.secret]), []);
});

/* ---- Keys ---- */

test("the prefix trap: each scheme signed with the other's key form is found and named", async () => {
  assert.deepEqual(await matches(standardHeaders(textKey(OFFICIAL.secret), BODY), [OFFICIAL.secret]), ["standard-webhooks.v1/secret-1/text"]);
  assert.deepEqual(await matches(stripeHeaders(decodedKey(OFFICIAL.secret), BODY), [OFFICIAL.secret]), ["timestamp-body.v1/secret-1/decoded"]);
});

test("with two secrets, the one that signed is named, and both while one replaces the other", async () => {
  assert.deepEqual(await matches(standardHeaders(decodedKey(OTHER), BODY), [OFFICIAL.secret, OTHER]), ["standard-webhooks.v1/secret-2/decoded"]);
  const both = [decodedKey(OFFICIAL.secret), decodedKey(OTHER)].map((key) => standardSignature(key, OFFICIAL.id, OFFICIAL.timestamp, BODY));
  const headers: Pair[] = [...official.slice(0, 2), ["webhook-signature", both.join(" ")]];
  assert.deepEqual(await matches(headers, [OFFICIAL.secret, OTHER]), [STANDARD_1, "standard-webhooks.v1/secret-2/decoded"]);
});

test("a delivery with both kinds of header is checked in both ways", async () => {
  const headers = [...standardHeaders(decodedKey(OTHER), BODY), ...stripeHeaders(textKey(OFFICIAL.secret), BODY)];
  assert.deepEqual(await matches(headers, [OFFICIAL.secret]), [STRIPE_1]);
});

test("keys cannot be exported, and an empty secret makes none", async () => {
  const keys = await importKeys([OFFICIAL.secret, "", "  ", "whsec_"]);
  // "whsec_" is empty when decoded, and still text.
  assert.deepEqual(keys.map(({ secret, encoding }) => `${secret} ${encoding}`), ["1 decoded", "1 text", "4 text"]);
  for (const { key } of keys) {
    assert.equal(key.extractable, false);
    await assert.rejects(crypto.subtle.exportKey("raw", key));
  }
});

test("a secret that is not Base64 has only the text form", async () => {
  const [header] = [{ scheme: "timestamp-body.v1", id: null, timestamp: "1" }] as const;
  assert.deepEqual(keyFormsOf([header], await importKeys(["whsec_not_base64!"])), [STRIPE_1]);
  assert.deepEqual([usualKeyForm("standard-webhooks.v1"), usualKeyForm("timestamp-body.v1")], [STANDARD_1, STRIPE_1]);
  assert.deepEqual([schemeOf(STANDARD_1), schemeOf(STRIPE_1)], ["standard-webhooks.v1", "timestamp-body.v1"]);
});

/* ---- Headers that cannot be used ---- */

test("what is wrong with the headers is named", () => {
  const [id, timestamp, signature] = official as [Pair, Pair, Pair];
  assert.equal(problem([]), "missing-header");
  assert.equal(problem([["content-type", "application/json"]]), "missing-header");
  for (const missing of [id, timestamp, signature]) assert.equal(problem(official.filter((pair) => pair !== missing)), "missing-header");
  assert.equal(problem([id, timestamp, ["webhook-signature", "v1a,Zm9v"]]), "unsupported-scheme");
  assert.equal(problem([id, timestamp, ["webhook-signature", "v2a,Zm9v"]]), "unsupported-scheme");
  assert.equal(problem([["x-signature", "t=1614265330,v0=abc"]]), "unsupported-scheme");
  assert.equal(problem([id, ["webhook-timestamp", "yesterday"], signature]), "bad-timestamp");
  assert.equal(problem([["x-signature", "t=soon,v1=abc"]]), "bad-timestamp");
  assert.equal(problem([id, timestamp, ["webhook-signature", `v1a,Zm9v ${OFFICIAL.signature}`]]), "ok");
});

/* ---- Timestamps ---- */

const at = (seconds: number): number => (Number(OFFICIAL.timestamp) + seconds) * 1000;
const standard: DeliveryHeader = { scheme: "standard-webhooks.v1", id: OFFICIAL.id, timestamp: OFFICIAL.timestamp };
const stripe: DeliveryHeader = { scheme: "timestamp-body.v1", id: null, timestamp: OFFICIAL.timestamp };

test("Standard Webhooks refuses too old and too new, and the limit itself is still in range", () => {
  assert.deepEqual(checkTimestamp(standard, at(300), 300), { status: "in-range", ageSeconds: 300 });
  assert.deepEqual(checkTimestamp(standard, at(301), 300), { status: "too-old", ageSeconds: 301 });
  assert.deepEqual(checkTimestamp(standard, at(-300), 300), { status: "in-range", ageSeconds: -300 });
  assert.deepEqual(checkTimestamp(standard, at(-301), 300), { status: "too-new", ageSeconds: -301 });
  assert.deepEqual(checkTimestamp(standard, at(412), 600), { status: "in-range", ageSeconds: 412 });
});

test("Stripe-style refuses too old only, and a tolerance of 0 means that nobody checks", () => {
  assert.deepEqual(checkTimestamp(stripe, at(301), 300), { status: "too-old", ageSeconds: 301 });
  assert.deepEqual(checkTimestamp(stripe, at(-9000), 300), { status: "in-range", ageSeconds: -9000 });
  assert.deepEqual(checkTimestamp(stripe, at(9000), 0), { status: "not-evaluated", ageSeconds: 9000 });
  assert.deepEqual(checkTimestamp(standard, at(1), 0), { status: "too-old", ageSeconds: 1 });
});

test("without a time of arrival, the timestamp is not evaluated", () => {
  assert.deepEqual(checkTimestamp(standard, null, 300), { status: "not-evaluated", ageSeconds: null });
});

/* ---- Rule: the engine never receives a secret ---- */

test("CaseInput has exactly the documented fields, and none for a secret", () => {
  type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
  // This line stops compiling when a field is added. A field for a secret or a key must never be.
  const exact: Same<
    keyof CaseInput,
    | "delivery" | "keyForms" | "applicationUses" | "toleranceSeconds" | "received" | "receivedFidelity" | "receivedAt"
    | "senderCopy" | "captures" | "components" | "chainComplete" | "settings"
  > = true;
  const noSignature: Same<keyof DeliveryHeader, "scheme" | "id" | "timestamp"> = true;
  assert.deepEqual([exact, noSignature], [true, true]);
});
