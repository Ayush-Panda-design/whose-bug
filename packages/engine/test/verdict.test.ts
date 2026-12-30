import assert from "node:assert/strict";
import { test } from "node:test";
import { REASON_CODES } from "@whose-bug/contracts";
import type { CaseResult } from "@whose-bug/contracts";
import { outOfTime } from "@whose-bug/engine";
import { FIXED_CASES } from "./fixtures/cases.js";
import { GATELANE, HOSTWELL, PAYLARK, RECEIVED, SAMPLE_1, SAMPLE_2, SAMPLE_3, SAMPLE_4, SIGNED, behaviour, run, stated, withBehaviours } from "./fixtures/world.js";
import { OFFICIAL, bytes } from "./sign.js";

const outcome = ({ state, verdict, kind }: CaseResult): string => (state === "verdict" ? [verdict, kind].filter(Boolean).join(" ") : state);

for (const { name, world, ...expected } of FIXED_CASES) {
  test(`fixed case: ${name}`, async () => {
    const result = await run(world);
    assert.deepEqual(
      {
        outcome: outcome(result),
        component: result.component,
        reasons: result.reasons,
        next: result.nextStep && [result.nextStep.code, result.nextStep.component].filter(Boolean).join(" "),
      },
      { ...expected, reasons: REASON_CODES.filter((code) => expected.reasons.includes(code)) },
    );
  });
}

test("there are at least 40 fixed cases, each with its own name", () => {
  assert.ok(FIXED_CASES.length >= 40);
  assert.equal(new Set(FIXED_CASES.map(({ name }) => name)).size, FIXED_CASES.length);
});

test("sample 3 in full: findings, bytes, difference and every test tried", async () => {
  const { findings, signedBytes, difference, tests, missing } = await run(SAMPLE_3);
  assert.deepEqual(findings, {
    signature: "invalid",
    timestamp: { status: "not-evaluated", ageSeconds: null },
    configuration: [],
    body: "changed",
    location: { kind: "component", component: "Gatelane" },
  });
  assert.deepEqual(signedBytes, { source: "sender-copy", keyForms: ["standard-webhooks.v1/secret-1/decoded"], length: bytes(SIGNED).length });
  // The first difference is the space after the first colon. Both end with 12.50}.
  assert.deepEqual(difference, { start: 6, signedEnd: bytes(SIGNED).length - 6, receivedEnd: RECEIVED.length - 6 });
  assert.deepEqual(tests, [
    { test: "received", outcome: "invalid" },
    { test: "sender-copy", outcome: "valid" },
    { test: "capture", index: 0, outcome: "valid", reason: null },
    { test: "capture", index: 1, outcome: "invalid", reason: null },
    { test: "rewrite", step: { component: "Gatelane", behaviour: "body-logging", rewrite: "json.spaced-ascii" }, outcome: "fits" },
  ]);
  assert.deepEqual(missing, ["received-at"]);
});

test("the location is a segment when captures only narrow it, and unknown without any", async () => {
  assert.deepEqual((await run(SAMPLE_1)).findings.location, { kind: "unknown" });
  assert.deepEqual((await run({ ...SAMPLE_2, chainComplete: "no" })).findings.location, {
    kind: "segment", from: { at: "capture", component: "Gatelane", side: "entry" }, to: { at: "application" },
  });
  // Unknown signed bytes could also mean a wrong secret, so a failing capture shows no place.
  assert.deepEqual((await run({ ...SAMPLE_3, secrets: ["whsec_AAAA"], senderCopy: null })).findings, {
    signature: "invalid", timestamp: { status: "not-evaluated", ageSeconds: null }, configuration: [], body: "unknown", location: { kind: "unknown" },
  });
});

test("missing evidence is listed", async () => {
  const bare = await run({ ...SAMPLE_4, fidelity: "unknown", chainComplete: "unsure", settings: [], components: [stated(GATELANE), { status: "none", component: "x", deskOrigin: null, reason: "declined" }] });
  assert.deepEqual(bare.missing, ["sender-copy", "received-at", "raw-body", "captures", "statements", "settings", "complete-list"]);
});

test("the timestamp of a changed body is still reported", async () => {
  const late = await run({ ...SAMPLE_2, receivedAt: (Number(OFFICIAL.timestamp) + 412) * 1000 });
  assert.deepEqual(late.findings.timestamp, { status: "too-old", ageSeconds: 412 });
  assert.equal(late.verdict, "strongly-supported");
});

test("cleared components are not tried, and what is tried says how it went", async () => {
  const { tests } = await run({
    ...SAMPLE_2,
    components: [
      withBehaviours(PAYLARK, behaviour("never-tried", "json.spaced-ascii")),
      withBehaviours(GATELANE, behaviour("fits", "json.spaced-ascii"), behaviour("off", "json.spaced", { setting: "body_logging", equals: "off" }), behaviour("same", "json.compact")),
      withBehaviours(HOSTWELL, behaviour("other", "json.spaced"), behaviour("unknown", "xml.tidy"), behaviour("harmless", null)),
    ],
  });
  const rewrites = tests.flatMap((each) => (each.test === "rewrite" ? [`${each.step.behaviour}: ${each.outcome}`] : each.test === "two-rewrites" ? [each.steps.map((step) => step.behaviour).join(" + ")] : []));
  assert.deepEqual(rewrites, ["fits: fits", "off: switched-off", "same: changes-nothing", "other: does-not-fit", "unknown: not-testable"]);
});

test("a card with 40 behaviours on every part stays quick, and lists at most 20 pairs", async () => {
  const many = Array.from({ length: 40 }, (_, index) => behaviour(`b${index}`, index % 2 === 0 ? "json.spaced" : "json.spaced-ascii"));
  const { tests, verdict } = await run({ ...SAMPLE_1, components: [PAYLARK, GATELANE, HOSTWELL].map((card) => withBehaviours(card, ...many)) });
  assert.equal(verdict, "ambiguous");
  assert.equal(tests.filter((each) => each.test === "two-rewrites").length, 20);
});

test("a case that ran out of time cannot be checked", () => {
  const { state, verdict, reasons, findings } = outOfTime();
  assert.deepEqual([state, verdict, reasons, findings.signature], ["cannot-check", null, ["out-of-time"], "not-checked"]);
});
