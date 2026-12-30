/**
 * Decides what the evidence shows. This file is docs/VERIFICATION.md, section 5, in code:
 * change that document first. Where evidence is missing, the weaker verdict is the right one.
 */
import { MISSING_EVIDENCE, REASON_CODES } from "@whose-bug/contracts";
import type { CaseResult, Difference, Findings, Location, MissingEvidence, NextStepCode, ReasonCode, SignedBytes, TestTried, Verdict } from "@whose-bug/contracts";
import { MAX_BODY_BYTES } from "./bytes.js";
import { entryOf, exitOf, readCaptures, segment } from "./captures.js";
import type { CaptureReading } from "./captures.js";
import { activity, explain } from "./explanations.js";
import type { Explanations } from "./explanations.js";
import { readJsonBytes } from "./rewrites.js";
import { checkTimestamp, schemeOf, usualKeyForm } from "./signature.js";
import { SignedBody, documentedFormat, recover, recoveryCandidates } from "./signed-bytes.js";
import type { CaseInput, DeliveryHeader, Oracle } from "./types.js";

type NextStep = NonNullable<CaseResult["nextStep"]>;

const NOTHING_FOUND: Findings = {
  signature: "not-checked",
  timestamp: { status: "not-evaluated", ageSeconds: null },
  configuration: [],
  body: "unknown",
  location: { kind: "unknown" },
};

/** Always in the order of the list of codes, and each once. */
const inOrder = <Code extends string>(list: readonly Code[], codes: Iterable<Code>): Code[] => {
  const given = new Set(codes);
  return list.filter((code) => given.has(code));
};

const cannotCheck = (reasons: readonly ReasonCode[], tests: readonly TestTried[] = [], findings = NOTHING_FOUND): CaseResult => ({
  state: "cannot-check", verdict: null, kind: null, component: null, findings, signedBytes: null, difference: null,
  reasons: inOrder(REASON_CODES, reasons), tests, missing: [], nextStep: null,
});

/** For a case that took too long. The engine has no clock, so only the vault worker can know. */
export const outOfTime = (): CaseResult => cannotCheck(["out-of-time"]);

/** A limit of the JSON reader that one of these bodies is over, or null. */
function overLimit(bodies: readonly (Uint8Array | null)[]): ReasonCode | null {
  for (const body of bodies) {
    const read = body && readJsonBytes(body);
    if (read && !read.ok && read.reason !== "not-json") return read.reason;
  }
  return null;
}

function differenceOf(signed: Uint8Array, received: Uint8Array): Difference {
  const shorter = Math.min(signed.length, received.length);
  let start = 0;
  while (start < shorter && signed[start] === received[start]) start += 1;
  let same = 0;
  while (same < shorter - start && signed[signed.length - 1 - same] === received[received.length - 1 - same]) same += 1;
  return { start, signedEnd: signed.length - same, receivedEnd: received.length - same };
}

function missingEvidence(input: CaseInput, usableCaptures: number): MissingEvidence[] {
  const unconfirmed = input.components.some((statement) =>
    statement.status === "stated" &&
    statement.card.behaviours.some((behaviour) => behaviour.rewrite !== null && activity(statement.component, behaviour, input.settings) === "unconfirmed"));
  const missing: Record<MissingEvidence, boolean> = {
    "sender-copy": input.senderCopy === null,
    "received-at": input.receivedAt === null,
    "raw-body": input.receivedFidelity !== "raw",
    "captures": usableCaptures === 0,
    "statements": input.components.some(({ status }) => status === "none"),
    "settings": unconfirmed,
    "complete-list": input.chainComplete !== "yes",
  };
  return MISSING_EVIDENCE.filter((item) => missing[item]);
}

/** The received bytes are signed, so no body changed. */
function signedAsReceived(input: CaseInput, headers: readonly DeliveryHeader[], body: SignedBody, tests: readonly TestTried[]): CaseResult {
  const expected = input.applicationUses === null ? headers.map(({ scheme }) => usualKeyForm(scheme)) : [input.applicationUses];
  const used = body.keyForms.find((form) => expected.includes(form));
  const scheme = [used, ...body.keyForms].flatMap((form) => (form === undefined ? [] : [schemeOf(form)]))[0];
  const header = headers.find((each) => each.scheme === scheme) ?? headers[0];
  const timestamp = header ? checkTimestamp(header, input.receivedAt, input.toleranceSeconds) : NOTHING_FOUND.timestamp;
  const late = timestamp.status === "too-old" || timestamp.status === "too-new" ? timestamp.status : null;

  const kind = used === undefined ? "configuration" : late ? "timing" : null;
  return {
    state: kind ? "verdict" : "not-reproduced",
    verdict: kind ? "proven" : null,
    kind,
    component: null,
    findings: { signature: "valid", timestamp, configuration: body.keyForms, body: "intact", location: { kind: "unknown" } },
    signedBytes: { source: "received", keyForms: body.keyForms, length: body.bytes.length },
    difference: null,
    reasons: inOrder(REASON_CODES, [used === undefined ? "valid-another-way" : "valid-as-used", ...(late ? [late] : [])]),
    tests,
    missing: input.receivedAt === null ? ["received-at"] : [],
    nextStep: null,
  };
}

interface Evidence {
  readonly input: CaseInput;
  readonly reading: CaptureReading;
  /** Null when the signed bytes are unknown. */
  readonly found: Explanations | null;
}

/** The parts of an explanation that can be true if the captures are. */
function possibleFits({ reading, found }: Evidence): { readonly single: readonly number[]; readonly double: readonly number[] } {
  const inTime = (fits: Explanations["single"] | undefined): number[] =>
    (fits ?? []).filter(({ component }) => exitOf(component) <= reading.changedAt).map(({ component }) => component);
  return { single: inTime(found?.single), double: inTime(found?.double) };
}

/** No listed component has any of its inside between the last intact place and the first changed one. */
const outsideEveryComponent = ({ input, reading }: Evidence): boolean =>
  !input.components.some((_, component) => entryOf(component) >= reading.intactAt && exitOf(component) <= reading.changedAt);

/** The first row of the table that matches, and whose item is not already supplied. */
function nextStep(evidence: Evidence): NextStep | null {
  const { input, reading, found } = evidence;
  const step = (code: NextStepCode, component: number | null = null): NextStep => ({ code, component: component === null ? null : (input.components[component]?.component ?? null) });
  if (!found && input.senderCopy === null) return step("sender-log");

  // Where an entry capture would say something new. At the sender it would only show what was signed.
  const open = input.components.flatMap((statement, component) => {
    const isSender = statement.status === "stated" && statement.card.role === "sender";
    return !isSender && entryOf(component) > reading.intactAt && entryOf(component) < reading.changedAt ? [component] : [];
  });
  const { single, double } = possibleFits(evidence);
  const [only] = single;
  if (only !== undefined && single.length === 1 && double.length === 0 && open.includes(only)) return step("entry-capture", only);

  const arrivedAt = reading.intactAt >= 0 && reading.intactAt % 2 === 0 ? reading.intactAt / 2 : null;
  if (arrivedAt !== null && !reading.points.has(exitOf(arrivedAt))) return step("exit-capture", arrivedAt);
  if (reading.notComparable !== null) return step("same-tool-captures", reading.notComparable);
  if (input.receivedFidelity !== "raw") return step("raw-body");

  const splits = open.filter((component) => single.includes(component) || double.includes(component)).at(-1) ?? open[Math.floor(open.length / 2)];
  if (splits !== undefined) return step("entry-capture", splits);
  return found && outsideEveryComponent(evidence) ? step("missing-part") : null;
}

/** What to say about a change that is not Proven or Strongly supported. */
function heldBack(evidence: Evidence): ReasonCode[] {
  const { input, reading, found } = evidence;
  const { single, double } = possibleFits(evidence);
  const arrivalShown = single.some((component) => entryOf(component) === reading.intactAt);
  const unconfirmed = [...(found?.single ?? []), ...(found?.double ?? [])].some(({ confirmed }) => !confirmed);
  const fits = single.length + double.length;
  const checks: [ReasonCode, boolean][] = [
    ["captures-narrow-the-change", found !== null && reading.points.size > 0],
    ["documented-rewrite-fits", single.length > 0],
    ["signed-bytes-unknown", found === null],
    ["no-rewrite-fits", found !== null && found.single.length + found.double.length === 0],
    ["several-rewrites-fit", fits > 1],
    ["only-two-rewrites-fit", single.length === 0 && double.length > 0],
    ["fits-only-after-the-change", found !== null && fits === 0 && found.single.length + found.double.length > 0],
    ["arrival-not-shown", single.length > 0 && !arrivalShown],
    ["setting-not-confirmed", unconfirmed],
    ["received-not-raw", input.receivedFidelity !== "raw"],
    ["chain-not-complete", input.chainComplete !== "yes"],
    ["statement-missing", found !== null && !found.allStated],
    ["behaviour-not-testable", found !== null && !found.allTestable],
    ["captures-from-two-tools", reading.notComparable !== null],
    ["outside-listed-components", found !== null && outsideEveryComponent(evidence)],
  ];
  return checks.flatMap(([code, holds]) => (holds ? [code] : []));
}

/**
 * The component whose documented behaviour is the only explanation, or null. Every rule for
 * Strongly supported is one line here, and all of them must hold.
 */
function stronglySupported({ input, reading, found }: Evidence): number | null {
  if (!found) return null; // 1. The signed bytes are known, and differ.
  if (input.receivedFidelity !== "raw") return null; // 2
  const component = input.components.findIndex((_, each) => entryOf(each) === reading.intactAt);
  if (component < 0) return null; // 3. The last intact place is the entry of this component.
  const [fit, ...others] = found.single;
  if (fit?.component !== component || !fit.confirmed) return null; // 4
  if (others.length > 0 || found.double.length > 0) return null; // 5
  if (!found.allStated || !found.allTestable) return null; // 6
  return input.chainComplete === "yes" ? component : null; // 7
}

function decide(evidence: Evidence): { readonly verdict: Verdict; readonly component: number | null; readonly reasons: readonly ReasonCode[] } {
  const { input, reading, found } = evidence;
  if (!found) return { verdict: "not-proven", component: null, reasons: heldBack(evidence) };
  const alsoFits: ReasonCode[] = found.single.some(({ component }) => component === reading.provenInside) ? ["documented-rewrite-fits"] : [];
  if (reading.provenInside !== null && input.receivedFidelity === "raw") {
    return { verdict: "proven", component: reading.provenInside, reasons: ["changed-between-captures", ...alsoFits] };
  }
  const strong = stronglySupported(evidence);
  if (strong !== null) return { verdict: "strongly-supported", component: strong, reasons: ["intact-on-arrival", "documented-rewrite-fits"] };
  const explained = found.single.length + found.double.length > 0 || reading.points.size > 0;
  return { verdict: explained ? "ambiguous" : "not-proven", component: null, reasons: heldBack(evidence) };
}

export async function investigate(input: CaseInput, matches: Oracle): Promise<CaseResult> {
  const { delivery, received, senderCopy, captures } = input;
  const tooLarge = [received, ...(senderCopy ? [senderCopy] : []), ...captures.map((capture) => capture.bytes)].some((body) => body.length > MAX_BODY_BYTES);
  const stopped: ReasonCode[] = [...(input.keyForms.length === 0 ? ["missing-secret" as const] : []), ...(tooLarge ? ["body-too-large" as const] : [])];
  if (!delivery.ok) return cannotCheck([delivery.reason, ...stopped]);
  if (stopped.length > 0) return cannotCheck(stopped);
  const { headers } = delivery;

  const tests: TestTried[] = [];
  const asReceived = await SignedBody.confirm(received, matches);
  tests.push({ test: "received", outcome: asReceived ? "valid" : "invalid" });
  if (asReceived) return signedAsReceived(input, headers, asReceived, tests);

  const timestamp = checkTimestamp(headers[0], input.receivedAt, input.toleranceSeconds);
  const failed: Findings = { ...NOTHING_FOUND, signature: "invalid", timestamp };
  const limit = overLimit([received, senderCopy]);
  if (limit) return cannotCheck([limit], tests, failed);

  // Where the signed bytes can come from, in order.
  const fromSender = senderCopy && (await SignedBody.confirm(senderCopy, matches));
  if (senderCopy) tests.push({ test: "sender-copy", outcome: fromSender ? "valid" : "invalid" });
  const names = input.components.map(({ component }) => component);
  const reading = await readCaptures(captures, names, headers, matches);
  tests.push(...reading.tests);
  let signed = fromSender ?? reading.signed;
  let source: SignedBytes["source"] = fromSender ? "sender-copy" : "capture";
  if (!signed) {
    const { body, tried } = await recover(recoveryCandidates(received, documentedFormat(input.components), senderCopy), matches);
    tests.push({ test: "recovery", candidates: tried, outcome: body ? "found" : "not-found" });
    signed = body;
    source = "recovery";
  }
  const signedLimit = signed && overLimit([signed.bytes]);
  if (signedLimit) return cannotCheck([signedLimit], tests, failed);

  // Components that a capture has cleared are not suspects.
  const firstSuspect = Math.ceil(reading.intactAt / 2);
  const found = signed && explain(signed.bytes, received, input.components, input.settings, firstSuspect);
  if (found) tests.push(...found.tests);

  const evidence: Evidence = { input, reading, found };
  const { verdict, component, reasons } = decide(evidence);
  const name = component === null ? null : (names[component] ?? null);
  const location: Location = !signed ? { kind: "unknown" } : name === null ? segment(reading, names) : { kind: "component", component: name };
  const json = readJsonBytes(received);
  return {
    state: "verdict",
    verdict,
    kind: verdict === "proven" ? "component" : null,
    component: name,
    findings: { ...failed, body: signed ? "changed" : "unknown", location },
    signedBytes: signed && { source, keyForms: signed.keyForms, length: signed.bytes.length },
    difference: signed && differenceOf(signed.bytes, received),
    reasons: inOrder(REASON_CODES, [
      ...reasons,
      ...reading.reasons,
      ...(timestamp.status === "too-old" || timestamp.status === "too-new" ? [timestamp.status] : []),
      ...(senderCopy && !fromSender ? ["sender-copy-not-signed" as const] : []),
      ...(json === null ? ["body-not-utf8" as const] : json.ok ? [] : ["body-not-json" as const]),
    ]),
    tests,
    missing: missingEvidence(input, reading.points.size),
    nextStep: verdict === "proven" ? null : nextStep(evidence),
  };
}
