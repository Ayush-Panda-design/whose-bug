// Fixed cases. Every expected line is reasoned from docs/VERIFICATION.md, section 5, never copied from a run.
import type { NextStepCode, ReasonCode } from "@whose-bug/contracts";
import { OFFICIAL, bytes, decodedKey, standardHeaders, stripeHeaders, textKey } from "../sign.js";
import type { Pair } from "../sign.js";
import { GATELANE, HOSTWELL, LOGGING_ON, PAYLARK, RECEIVED, SAMPLE_1, SAMPLE_2, SAMPLE_3, SAMPLE_4, SIGNED, behaviour, capture, none, stated, withBehaviours } from "./world.js";
import type { World } from "./world.js";

export interface FixedCase {
  readonly name: string;
  readonly world: World;
  /** The verdict and its kind, or the case status. */
  readonly outcome: string;
  readonly component: string | null;
  readonly reasons: readonly ReasonCode[];
  readonly next: string | null;
}

const next = (code: NextStepCode, component?: string): string => (component ? `${code} ${component}` : code);
const make = (name: string, world: World, outcome: string, component: string | null, reasons: readonly ReasonCode[], step: string | null = null): FixedCase => ({
  name, world, outcome, component, reasons, next: step,
});

const body = bytes(SIGNED);
const second = "whsec_C2FVsBQIhrscChlQIMV+b5sSYspob7oD";
const arrival = (seconds: number): number => (Number(OFFICIAL.timestamp) + seconds) * 1000;
/** A body that arrives as it was signed. */
const intact: World = { ...SAMPLE_1, received: SIGNED, senderCopy: null };
const stripe: World = { ...intact, headers: stripeHeaders(textKey(OFFICIAL.secret), body) };
const official = standardHeaders(decodedKey(OFFICIAL.secret), body);
const replaceHeader = (at: number, value: string): Pair[] => official.map(([name, old], index): Pair => [name, index === at ? value : old]);

const entry = capture("Gatelane", "entry", SIGNED);
const exit = capture("Gatelane", "exit", RECEIVED);
const paylark = stated(PAYLARK);
const gatelane = stated(GATELANE);
const hostwell = stated(HOSTWELL);

export const FIXED_CASES: readonly FixedCase[] = [
  /* ---- Case status ---- */
  make("no signature header", { ...intact, headers: [["content-type", "application/json"]] }, "cannot-check", null, ["missing-header"]),
  make("no secret", { ...intact, secrets: [" "] }, "cannot-check", null, ["missing-secret"]),
  make("no header and no secret", { ...intact, headers: [], secrets: [] }, "cannot-check", null, ["missing-header", "missing-secret"]),
  make("only an asymmetric signature", { ...intact, headers: replaceHeader(2, "v1a,Zm9v") }, "cannot-check", null, ["unsupported-scheme"]),
  make("a timestamp that is no number", { ...intact, headers: replaceHeader(1, "today") }, "cannot-check", null, ["bad-timestamp"]),
  make("a body over 256 KB", { ...intact, received: "x".repeat(262_145) }, "cannot-check", null, ["body-too-large"]),
  make("a capture over 256 KB", { ...SAMPLE_1, captures: [capture("Gatelane", "entry", "x".repeat(262_145))] }, "cannot-check", null, ["body-too-large"]),
  make("a body with 65 levels", { ...intact, received: "[".repeat(65) + "]".repeat(65) }, "cannot-check", null, ["json-too-deep"]),
  make("a body with more than 20,000 values", { ...intact, received: `[${"0,".repeat(20_000)}0]` }, "cannot-check", null, ["json-too-many-values"]),
  make("a signed body with more than 20,000 values", { ...SAMPLE_1, signed: `[${"0,".repeat(20_000)}0]`, senderCopy: `[${"0,".repeat(20_000)}0]` }, "cannot-check", null, ["json-too-many-values"]),

  make("valid, with no time of arrival", intact, "not-reproduced", null, ["valid-as-used"]),
  make("valid and in time", { ...intact, receivedAt: arrival(300) }, "not-reproduced", null, ["valid-as-used"]),
  make("valid, Stripe-style", stripe, "not-reproduced", null, ["valid-as-used"]),
  make("valid and empty", { ...intact, signed: "", received: "" }, "not-reproduced", null, ["valid-as-used"]),
  make("valid at the size limit, and not JSON", { ...intact, signed: "x".repeat(262_144), received: "x".repeat(262_144) }, "not-reproduced", null, ["valid-as-used"]),
  make("valid with the second secret, which the application uses",
    { ...intact, secrets: [second, OFFICIAL.secret], applicationUses: "standard-webhooks.v1/secret-2/decoded" }, "not-reproduced", null, ["valid-as-used"]),
  make("Stripe-style accepts a time in the future", { ...stripe, receivedAt: arrival(-9000) }, "not-reproduced", null, ["valid-as-used"]),
  make("old, within the visitor's own limit", { ...intact, receivedAt: arrival(412), toleranceSeconds: 600 }, "not-reproduced", null, ["valid-as-used"]),

  /* ---- Proven: configuration ---- */
  make("signed with the second secret", { ...intact, secrets: [second, OFFICIAL.secret] }, "proven configuration", null, ["valid-another-way"]),
  make("Standard Webhooks, signed with the whole secret as text", { ...intact, headers: standardHeaders(textKey(OFFICIAL.secret), body) }, "proven configuration", null, ["valid-another-way"]),
  make("Stripe-style, signed with the decoded secret", { ...intact, headers: stripeHeaders(decodedKey(OFFICIAL.secret), body) }, "proven configuration", null, ["valid-another-way"]),
  make("signed the usual way, but the application uses another", { ...intact, applicationUses: "standard-webhooks.v1/secret-1/text" }, "proven configuration", null, ["valid-another-way"]),
  make("another secret and too old: the first row that matches wins", { ...intact, secrets: [second, OFFICIAL.secret], receivedAt: arrival(301) }, "proven configuration", null, ["valid-another-way", "too-old"]),

  /* ---- Proven: timing ---- */
  make("too old", { ...intact, receivedAt: arrival(412) }, "proven timing", null, ["valid-as-used", "too-old"]),
  make("too old, Stripe-style", { ...stripe, receivedAt: arrival(301) }, "proven timing", null, ["valid-as-used", "too-old"]),
  make("too new", { ...intact, receivedAt: arrival(-301) }, "proven timing", null, ["valid-as-used", "too-new"]),

  /* ---- Proven: component, and each of its conditions ---- */
  make("sample 3: both sides by one tool", SAMPLE_3, "proven component", "Gatelane", ["changed-between-captures", "documented-rewrite-fits"]),
  make("proven without any card, copy or complete list",
    { ...SAMPLE_3, senderCopy: null, components: [none("Paylark"), none("Gatelane")], settings: [], chainComplete: "no" }, "proven component", "Gatelane", ["changed-between-captures"]),
  make("proven, Stripe-style",
    { ...SAMPLE_3, headers: stripeHeaders(textKey(OFFICIAL.secret), body) }, "proven component", "Gatelane", ["changed-between-captures", "documented-rewrite-fits"]),
  make("proven, and also too old", { ...SAMPLE_3, receivedAt: arrival(400) }, "proven component", "Gatelane", ["too-old", "changed-between-captures", "documented-rewrite-fits"]),
  make("(a) no entry capture", { ...SAMPLE_3, captures: [exit] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "arrival-not-shown"], next("entry-capture", "Gatelane")),
  make("(b) two tools, and nothing documented", { ...SAMPLE_3, captures: [entry, { ...exit, tool: "log" }], components: [paylark, none("Gatelane"), hostwell] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits", "statement-missing", "captures-from-two-tools"], next("same-tool-captures", "Gatelane")),
  make("(c) the entry capture is from another delivery", { ...SAMPLE_3, captures: [{ ...entry, deliveryId: "msg_other" }, exit] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "arrival-not-shown", "capture-other-delivery"], next("entry-capture", "Gatelane")),
  make("(c) Stripe-style: the exit capture names another delivery than the signed one",
    { ...SAMPLE_3, headers: stripeHeaders(textKey(OFFICIAL.secret), body), captures: [entry, { ...exit, deliveryId: "evt_other" }] }, "strongly-supported", "Gatelane",
    ["intact-on-arrival", "documented-rewrite-fits", "capture-other-delivery"], next("exit-capture", "Gatelane")),
  make("(d) the entry capture is not valid", { ...SAMPLE_3, captures: [{ ...entry, bytes: bytes(RECEIVED) }, exit] }, "ambiguous", null,
    ["captures-narrow-the-change", "fits-only-after-the-change"], null),
  make("(e) the exit capture is valid", { ...SAMPLE_3, captures: [entry, { ...exit, bytes: body }] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits"], next("entry-capture", "Hostwell")),
  make("(f) the received body is not raw", { ...SAMPLE_3, fidelity: "parsed" }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "received-not-raw"], next("raw-body")),

  /* ---- Strongly supported, and each of its conditions ---- */
  make("sample 2: the body was intact on arrival", SAMPLE_2, "strongly-supported", "Gatelane", ["intact-on-arrival", "documented-rewrite-fits"], next("exit-capture", "Gatelane")),
  make("strong, with a behaviour that is always on", { ...SAMPLE_2, components: [paylark, withBehaviours(GATELANE, behaviour("log", "json.spaced-ascii")), hostwell], settings: [] },
    "strongly-supported", "Gatelane", ["intact-on-arrival", "documented-rewrite-fits"], next("exit-capture", "Gatelane")),
  make("strong, although a part before it has no statement", { ...SAMPLE_2, components: [none("Paylark"), gatelane, hostwell] },
    "strongly-supported", "Gatelane", ["intact-on-arrival", "documented-rewrite-fits"], next("exit-capture", "Gatelane")),
  make("strong, with an unknown rewrite that is switched off",
    { ...SAMPLE_2, components: [paylark, stated({ ...GATELANE, behaviours: [...GATELANE.behaviours, behaviour("x", "xml.tidy", { setting: "body_logging", equals: "off" })] }), hostwell] },
    "strongly-supported", "Gatelane", ["intact-on-arrival", "documented-rewrite-fits"], next("exit-capture", "Gatelane")),
  make("1. the signed bytes are unknown", { ...SAMPLE_4, captures: [capture("Gatelane", "entry", "tidied")] }, "not-proven", null,
    ["signed-bytes-unknown"], next("sender-log")),
  make("2. the received body may not be raw", { ...SAMPLE_2, fidelity: "unknown" }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "received-not-raw"], next("exit-capture", "Gatelane")),
  make("3. sample 1: nothing shows the arrival", SAMPLE_1, "ambiguous", null, ["documented-rewrite-fits", "arrival-not-shown"], next("entry-capture", "Gatelane")),
  make("3. an exit capture before it is not an entry capture at it", { ...SAMPLE_1, captures: [capture("Paylark", "exit", SIGNED)] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "arrival-not-shown"], next("entry-capture", "Gatelane")),
  make("4. the setting is not confirmed", { ...SAMPLE_2, settings: [] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "setting-not-confirmed"], next("exit-capture", "Gatelane")),
  make("4. the setting is confirmed as off", { ...SAMPLE_2, settings: [{ ...LOGGING_ON, value: "off" }] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits"], next("exit-capture", "Gatelane")),
  make("4. two answers for one setting are no answer", { ...SAMPLE_2, settings: [LOGGING_ON, { ...LOGGING_ON, value: "off" }] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "setting-not-confirmed"], next("exit-capture", "Gatelane")),
  make("5. another component does the same", { ...SAMPLE_2, components: [paylark, gatelane, withBehaviours(HOSTWELL, behaviour("escape", "json.spaced-ascii"))] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "several-rewrites-fit"], next("exit-capture", "Gatelane")),
  make("5. two others in a row do the same",
    { ...SAMPLE_2, components: [paylark, stated({ ...GATELANE, behaviours: [...GATELANE.behaviours, behaviour("space", "json.spaced")] }), hostwell] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "several-rewrites-fit"], next("exit-capture", "Gatelane")),
  make("6. a later part has no statement", { ...SAMPLE_2, components: [paylark, gatelane, none("Hostwell")] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "statement-missing"], next("exit-capture", "Gatelane")),
  make("6. a later part has an unknown rewrite", { ...SAMPLE_2, components: [paylark, gatelane, withBehaviours(HOSTWELL, behaviour("x", "xml.tidy"))] }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "behaviour-not-testable"], next("exit-capture", "Gatelane")),
  make("7. the visitor is not sure that the list is complete", { ...SAMPLE_2, chainComplete: "unsure" }, "ambiguous", null,
    ["documented-rewrite-fits", "captures-narrow-the-change", "chain-not-complete"], next("exit-capture", "Gatelane")),

  /* ---- Ambiguous in other ways ---- */
  make("two parts could each have done it", { ...SAMPLE_1, components: [paylark, gatelane, withBehaviours(HOSTWELL, behaviour("escape", "json.spaced-ascii"))] }, "ambiguous", null,
    ["documented-rewrite-fits", "several-rewrites-fit", "arrival-not-shown"], next("entry-capture", "Hostwell")),
  make("only two in a row fit",
    { ...SAMPLE_1, received: `${RECEIVED}\n`, components: [paylark, gatelane, withBehaviours(HOSTWELL, behaviour("line", "text.add-trailing-newline"))] }, "ambiguous", null,
    ["only-two-rewrites-fit"], next("entry-capture", "Gatelane")),
  make("nothing documented fits, but a capture shows where", { ...SAMPLE_1, received: "changed", captures: [exit] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits", "body-not-json"], next("entry-capture", "Gatelane")),
  make("the body changed between two listed parts", { ...SAMPLE_1, received: "changed", captures: [capture("Gatelane", "exit", SIGNED), capture("Hostwell", "entry", "changed")] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits", "outside-listed-components", "body-not-json"], next("missing-part")),
  make("a capture that a later one contradicts", { ...SAMPLE_1, captures: [{ ...entry, bytes: bytes("tidied") }, { ...exit, bytes: body }] }, "ambiguous", null,
    ["captures-narrow-the-change", "no-rewrite-fits", "capture-conflict"], next("entry-capture", "Hostwell")),
  make("two copies of one place that differ", { ...SAMPLE_1, captures: [entry, { ...entry, bytes: bytes("else"), tool: "log" }] }, "ambiguous", null,
    ["documented-rewrite-fits", "arrival-not-shown", "capture-disagreement"], next("entry-capture", "Gatelane")),
  make("a capture of a part that is not listed", { ...SAMPLE_1, captures: [{ ...entry, component: "Edgeworth" }] }, "ambiguous", null,
    ["documented-rewrite-fits", "arrival-not-shown", "capture-unknown-component"], next("entry-capture", "Gatelane")),

  /* ---- Not proven ---- */
  make("sample 4: sorted keys and no sender's copy", SAMPLE_4, "not-proven", null, ["signed-bytes-unknown"], next("sender-log")),
  make("the sender's copy is not signed either", { ...SAMPLE_4, senderCopy: '{"a":2,"b":3}' }, "not-proven", null,
    ["signed-bytes-unknown", "sender-copy-not-signed"], next("entry-capture", "Hostwell")),
  make("nothing explains the change", { ...SAMPLE_1, received: '{"id":"evt_2"}' }, "not-proven", null, ["no-rewrite-fits"], next("entry-capture", "Hostwell")),
  make("nothing explains the change, and the body was parsed", { ...SAMPLE_1, received: '{"id":"evt_2"}', fidelity: "parsed" }, "not-proven", null,
    ["no-rewrite-fits", "received-not-raw"], next("raw-body")),
  make("a wrong secret looks like unknown bytes", { ...intact, secrets: [second] }, "not-proven", null, ["signed-bytes-unknown"], next("sender-log")),

  /* ---- Bodies that are easy to get wrong ---- */
  ...([
    ["a byte order mark was removed", `\ufeff${SIGNED}`, SIGNED, "text.strip-bom", []],
    ["line ends were changed", '{\r\n"a":1}\r\n', '{\n"a":1}\n', "text.crlf-to-lf", []],
    ["a final line end was removed", `${SIGNED}\n`, SIGNED, "text.strip-trailing-newline", []],
    ["a final line end was added", SIGNED, `${SIGNED}\n`, "text.add-trailing-newline", []],
    ["a line end was added to an empty body", "", "\n", "text.add-trailing-newline", ["body-not-json"]],
    ["duplicate keys were merged", '{"a":1,"a":2}', '{"a":2}', "json.js-roundtrip", []],
    ["a large number lost digits", '{"n":12345678901234567890}', '{"n":12345678901234567000}', "json.js-roundtrip", []],
    ["keys were sorted", '{"b":1,"a":2}', '{"a":2,"b":1}', "json.sorted-keys", []],
    ["empty fields were dropped", '{"a":null,"b":[null]}', '{"b":[null]}', "json.drop-nulls", []],
    ["spaces were removed", '{"a": 1}', '{"a":1}', "json.compact", []],
    ["spaces were added", '{"a":"é"}', '{"a": "é"}', "json.spaced", []],
    ["a key named __proto__ stays a key", '{"b":1,"__proto__":{"x":2}}', '{"__proto__":{"x":2},"b":1}', "json.sorted-keys", []],
  ] as const).map(([name, signed, received, rewrite, more]) =>
    make(name, { ...SAMPLE_2, signed, received, senderCopy: signed, captures: [capture("Gatelane", "entry", signed)], components: [paylark, withBehaviours(GATELANE, behaviour("x", rewrite)), hostwell] },
      "strongly-supported", "Gatelane", ["intact-on-arrival", "documented-rewrite-fits", ...more], next("exit-capture", "Gatelane"))),
  make("a body that is not UTF-8", { ...SAMPLE_1, signed: Uint8Array.of(0xff, 0x0a), received: Uint8Array.of(0xff), senderCopy: null,
    components: [paylark, withBehaviours(GATELANE, behaviour("x", "text.strip-trailing-newline")), hostwell] }, "ambiguous", null,
  ["documented-rewrite-fits", "arrival-not-shown", "body-not-utf8"], next("entry-capture", "Gatelane")),
];
