import assert from "node:assert/strict";
import { test } from "node:test";
import type { Capture, TestTried } from "@whose-bug/contracts";
import { SENDER, readCaptures, segment } from "@whose-bug/engine";
import type { CaptureReading, DeliveryHeader, Oracle } from "@whose-bug/engine";
import { bytes, text } from "./sign.js";

const ROUTE = ["Paylark", "Gatelane", "Hostwell"];
const STANDARD: DeliveryHeader = { scheme: "standard-webhooks.v1", id: "msg_1", timestamp: "100" };
const STRIPE: DeliveryHeader = { scheme: "timestamp-body.v1", id: null, timestamp: "100" };

/** In these tests the body `signed` is the only one with a valid signature. */
const oracle: Oracle = (candidate) => Promise.resolve(text(candidate) === "signed" ? ["standard-webhooks.v1/secret-1/decoded"] : []);

type Side = Capture["side"];
const capture = (component: string, side: Side, body: string, more: Partial<Capture> = {}): Capture => ({
  component, side, bytes: bytes(body), tool: "tap", deliveryId: "msg_1", timestamp: "100", ...more,
});

const read = (captures: readonly Capture[], header = STANDARD): Promise<CaptureReading> => readCaptures(captures, ROUTE, [header], oracle);
const outcomes = ({ tests }: CaptureReading): string[] =>
  tests.map((each) => (each.test === "capture" ? `${each.outcome}${each.reason ? ` ${each.reason}` : ""}` : "?"));

/** The segment as short text, such as `Gatelane entry > application`. */
function between(reading: CaptureReading): string {
  const location = segment(reading, ROUTE);
  if (location.kind !== "segment") return location.kind;
  return [location.from, location.to].map((point) => (point.at === "capture" ? `${point.component} ${point.side}` : point.at)).join(" > ");
}

test("no capture says nothing about the place", async () => {
  const reading = await read([]);
  assert.deepEqual([reading.intactAt, reading.changedAt, reading.signed, reading.provenInside], [SENDER, 6, null, null]);
  assert.equal(between(reading), "unknown");
});

test("both sides of one component, by one tool: the change is inside it", async () => {
  const reading = await read([capture("Gatelane", "exit", "changed"), capture("Gatelane", "entry", "signed")]);
  assert.equal(reading.provenInside, 1);
  assert.equal(between(reading), "Gatelane entry > Gatelane exit");
  assert.deepEqual(outcomes(reading), ["invalid", "valid"]);
  assert.equal(text(reading.signed?.bytes ?? bytes("")), "signed");
});

test("each condition for that: without it, the place is only a segment", async () => {
  const entry = capture("Gatelane", "entry", "signed");
  const exit = capture("Gatelane", "exit", "changed");
  const without: Record<string, Capture[]> = {
    "one tool": [entry, { ...exit, tool: "other" }],
    "a tool's name": [{ ...entry, tool: " " }, { ...exit, tool: "" }],
    "a valid entry": [{ ...entry, bytes: bytes("else") }, exit],
    "an invalid exit": [entry, { ...exit, bytes: bytes("signed") }],
    "one component": [entry, { ...exit, component: "Hostwell" }],
    "both sides": [entry],
  };
  for (const [condition, captures] of Object.entries(without)) assert.equal((await read(captures)).provenInside, null, condition);
  assert.equal((await read(without["one tool"] ?? [])).notComparable, 1);
  assert.equal(between(await read(without["one tool"] ?? [])), "Gatelane entry > Gatelane exit");
  assert.equal((await read(without["one component"] ?? [])).notComparable, null);
  // A label is compared without the spaces around it.
  assert.equal((await read([entry, { ...exit, tool: " tap " }])).provenInside, 1);
});

test("one more pair from a second tool does not hide the good pair", async () => {
  const reading = await read([
    capture("Gatelane", "entry", "signed", { tool: "a" }), capture("Gatelane", "entry", "signed", { tool: "b" }),
    capture("Gatelane", "exit", "changed", { tool: "b" }),
  ]);
  assert.equal(reading.provenInside, 1);
});

test("captures at the outside of two components are a segment", async () => {
  assert.equal(between(await read([capture("Paylark", "exit", "signed"), capture("Hostwell", "exit", "x")])), "Paylark exit > Hostwell exit");
  assert.equal(between(await read([capture("Gatelane", "entry", "signed")])), "Gatelane entry > application");
  assert.equal(between(await read([capture("Gatelane", "exit", "x")])), "sender > Gatelane exit");
  assert.equal(between(await read([capture("Paylark", "exit", "signed"), capture("Gatelane", "entry", "x")])), "Paylark exit > Gatelane entry");
});

test("a valid capture clears everything before it, and an earlier one that fails is set aside", async () => {
  const reading = await read([capture("Paylark", "exit", "tidied"), capture("Gatelane", "entry", "tidied"), capture("Gatelane", "exit", "signed"), capture("Hostwell", "entry", "x")]);
  assert.deepEqual(outcomes(reading), ["set-aside capture-conflict", "set-aside capture-conflict", "valid", "invalid"]);
  assert.equal(between(reading), "Gatelane exit > Hostwell entry");
  assert.deepEqual([...reading.points], [3, 4]);
});

test("two copies of one place that differ are both set aside, even if one is valid", async () => {
  const reading = await read([capture("Gatelane", "entry", "signed"), capture("Gatelane", "entry", "x", { tool: "b" }), capture("Gatelane", "exit", "x")]);
  assert.deepEqual(outcomes(reading), ["set-aside capture-disagreement", "set-aside capture-disagreement", "invalid"]);
  assert.deepEqual([reading.signed, reading.intactAt, reading.provenInside], [null, SENDER, null]);
});

test("a copy that disagreed can no longer clear or contradict another", async () => {
  // The valid one at the Hostwell entry is not used, so the failing one before it stays.
  const reading = await read([capture("Gatelane", "exit", "x"), capture("Hostwell", "entry", "signed"), capture("Hostwell", "entry", "y")]);
  assert.deepEqual(outcomes(reading), ["invalid", "set-aside capture-disagreement", "set-aside capture-disagreement"]);
  assert.equal(between(reading), "sender > Gatelane exit");
});

test("another delivery, or a component that is not listed, is refused with a reason", async () => {
  const reading = await read([
    capture("Gatelane", "entry", "signed", { deliveryId: "msg_2" }), capture("Gatelane", "entry", "signed", { timestamp: "101" }),
    capture("Gatelane", "entry", "signed", { deliveryId: "" }), capture("Nobody", "entry", "signed"),
    capture("Gatelane", "entry", "signed", { deliveryId: " msg_1", timestamp: "100\n" }),
  ]);
  const other = "refused capture-other-delivery";
  assert.deepEqual(outcomes(reading), [other, other, other, "refused capture-unknown-component", "valid"]);
  assert.deepEqual([...reading.points], [2]);
});

test("a Stripe-style header has no ID, so a pair must name the same one", async () => {
  const pair = (first: string, second: string): Capture[] => [
    capture("Gatelane", "entry", "signed", { deliveryId: first }), capture("Gatelane", "exit", "x", { deliveryId: second }),
  ];
  assert.equal((await read(pair("evt_9", "evt_9"), STRIPE)).provenInside, 1);
  assert.equal((await read(pair("evt_9", "evt_8"), STRIPE)).provenInside, null);
  for (const [first, second] of [["", ""], ["evt_9", ""], ["", "evt_9"]] as const) {
    const reading = await read(pair(first, second), STRIPE);
    assert.deepEqual([reading.provenInside, reading.notComparable], [null, 1]);
  }
  assert.deepEqual(outcomes(await read([capture("Gatelane", "entry", "signed", { timestamp: "99" })], STRIPE)), ["refused capture-other-delivery"]);
});

test("without an ID in the header, a signed capture shows which ID is the right one", async () => {
  const other = "refused capture-other-delivery";
  const signed = capture("Gatelane", "entry", "signed", { deliveryId: "evt_9" });
  const of = async (...captures: Capture[]): Promise<[string, string[]]> => {
    const reading = await read(captures, STRIPE);
    return [between(reading), outcomes(reading)];
  };
  // Another delivery neither shows a change nor disagrees with the signed copy.
  assert.deepEqual(await of(signed, capture("Hostwell", "entry", "x", { deliveryId: "evt_8" })), ["Gatelane entry > application", ["valid", other]]);
  assert.deepEqual(await of(capture("Gatelane", "entry", "x", { deliveryId: "evt_8" }), signed), ["Gatelane entry > application", [other, "valid"]]);
  // With nothing signed, they cannot all be from this delivery, and nothing shows which one is.
  const failing = [capture("Gatelane", "entry", "x", { deliveryId: "evt_8" }), capture("Hostwell", "exit", "y", { deliveryId: "evt_9" })];
  assert.deepEqual(await of(...failing), ["unknown", [other, other]]);
  // One that names nothing is no other delivery, and what is signed is this delivery under any name.
  assert.deepEqual(await of(signed, capture("Hostwell", "entry", "x", { deliveryId: " " })), ["Gatelane entry > Hostwell entry", ["valid", "invalid"]]);
  assert.deepEqual(await of(signed, capture("Gatelane", "exit", "signed", { deliveryId: "evt_8" })), ["Gatelane exit > application", ["valid", "valid"]]);
});

test("the order in which captures are given changes nothing but their order in the list", async () => {
  const captures = [capture("Gatelane", "exit", "x"), capture("Hostwell", "entry", "x"), capture("Gatelane", "entry", "signed"), capture("Paylark", "exit", "y")];
  const { tests: forwards, ...first } = await read(captures);
  const { tests: backwards, ...second } = await read([...captures].reverse());
  assert.deepEqual(first, second);
  const plain = (tests: readonly TestTried[]) => tests.map((each) => ({ ...each, index: 0 }));
  assert.deepEqual(plain(forwards), plain(backwards).reverse());
});
