// Runs the engine on generated cases, and compares what it says with what really happened.
import { REASON_CODES, VERDICTS } from "@whose-bug/contracts";
import type { CaseResult, KeyForm, RoutePoint, Verdict } from "@whose-bug/contracts";
import { investigate } from "@whose-bug/engine";
import type { CaseInput, Oracle } from "@whose-bug/engine";
import { prepare } from "./fixtures/world.js";
import type { GeneratedCase } from "./generator.js";
import { decodedKey, standardSignature, stripeSignature, textKey } from "./sign.js";

/** The answers that the engine's own oracle should give, worked out with Node's HMAC. */
export function independentOracle({ world, truth }: GeneratedCase): Oracle {
  const { scheme, id, timestamp, signatures } = truth.header;
  const keys = world.secrets.flatMap((secret, index) => [
    { form: `${scheme}/secret-${index + 1}/decoded` as KeyForm, key: decodedKey(secret) },
    { form: `${scheme}/secret-${index + 1}/text` as KeyForm, key: textKey(secret) },
  ]);
  return (candidate) =>
    Promise.resolve(keys.flatMap(({ form, key }) => {
      const signature = id === null ? stripeSignature(key, timestamp, candidate) : standardSignature(key, id, timestamp, candidate);
      return signatures.includes(signature) ? [form] : [];
    }));
}

interface Observed {
  readonly result: CaseResult;
  /** How many byte strings the engine asked about. */
  readonly asked: number;
  /** Those that matched a signature. The engine may use and show no others. */
  readonly matched: readonly Uint8Array[];
}

async function observe(input: CaseInput, matches: Oracle): Promise<Observed> {
  const matched: Uint8Array[] = [];
  let asked = 0;
  const result = await investigate(input, async (candidate) => {
    asked += 1;
    const forms = await matches(candidate);
    if (forms.length > 0) matched.push(candidate);
    return forms;
  });
  return { result, asked, matched };
}

/** Whether what the result claims is true. A result that claims nothing cannot be wrong. */
function isRight({ truth }: GeneratedCase, { state, kind, component }: CaseResult): boolean {
  const asUsed = truth.signedWith.includes(truth.used);
  if (state === "not-reproduced") return truth.intact && asUsed && !truth.outOfTime;
  if (kind === "configuration") return truth.intact && truth.signedWith.length > 0 && !asUsed;
  if (kind === "timing") return truth.intact && asUsed && truth.outOfTime;
  return component === null || truth.changedInside.has(component);
}

const same = (a: Uint8Array, b: Uint8Array): boolean => Buffer.from(a).equals(Buffer.from(b));

/** Each sentence that is true. They say what is wrong. */
const those = (checks: readonly (readonly [holds: boolean, what: string])[]): string[] => checks.flatMap(([holds, what]) => (holds ? [what] : []));

/** V6: every way in which a result could use or show bytes without a matching signature. */
function unverified({ world, truth }: GeneratedCase, { result, matched }: Observed): string[] {
  const { signedBytes, difference, findings, tests } = result;
  const received = world.received as Uint8Array;
  const found = those([
    [matched.some((each) => !same(each, truth.signed)), "bytes matched that were never signed"],
    [signedBytes === null && (difference !== null || findings.body !== "unknown" || findings.location.kind !== "unknown"), "something is said about a change without signed bytes"],
    [signedBytes === null && tests.some(({ test }) => test === "rewrite" || test === "two-rewrites"), "a rewrite was tried on bytes that are not known to be signed"],
    [signedBytes !== null && matched.length === 0, "signed bytes are reported without a match"],
    [signedBytes !== null && signedBytes.length !== truth.signed.length, "the length is not that of the signed bytes"],
    [signedBytes !== null && [...signedBytes.keyForms].sort().join() !== [...truth.signedWith].sort().join(), "the key forms are not the ones that signed"],
    [signedBytes !== null && (findings.body === "intact") !== truth.intact, "intact or changed is wrong"],
  ]);
  if (!difference) return found;
  const { start, signedEnd, receivedEnd } = difference;
  return found.concat(those([
    [start > signedEnd || start > receivedEnd, "the difference ends before it starts"],
    [!same(truth.signed.slice(0, start), received.slice(0, start)) || !same(truth.signed.slice(signedEnd), received.slice(receivedEnd)), "the parts outside the difference are not the same"],
    [start < Math.min(truth.signed.length, received.length) && truth.signed[start] === received[start], "the difference starts too early"],
  ]));
}

/** What every result must keep, whatever the case. */
function broken({ world, truth }: GeneratedCase, { result, matched }: Observed): string[] {
  const { state, verdict, kind, component, reasons, nextStep, tests } = result;
  const names = world.components.map((each) => each.component);
  const text = JSON.stringify(result);
  const evidence = [truth.marker, ...truth.header.signatures, ...world.secrets, ...world.secrets.map((secret) => secret.slice(6))];

  const given = tests.flatMap((each) => (each.test === "capture" ? [{ outcome: each.outcome, capture: world.captures[each.index] }] : []));
  // The rules use neither of two copies that disagree about one place, even when one of them is signed.
  const notUsed = given.filter(({ outcome }) => outcome === "set-aside").map(({ capture }) => capture?.bytes);
  const usable = given.filter(({ outcome }) => outcome === "valid" || outcome === "invalid");
  const has = (side: "entry" | "exit"): boolean => usable.some(({ capture }) => capture?.component === nextStep?.component && capture?.side === side);

  return those([
    [evidence.some((each) => text.includes(each)), "evidence is in the result"],
    [state === "cannot-check", "a case that can be checked was not"],
    [(state === "verdict") !== (verdict !== null), "the state and the verdict disagree"],
    [(component !== null) !== (verdict === "strongly-supported" || kind === "component"), "a component is named without the verdict for it, or the reverse"],
    [component !== null && !names.includes(component), "the named component is not listed"],
    [reasons.length === 0, "no reason is given"],
    [REASON_CODES.filter((code) => reasons.includes(code)).join() !== reasons.join(), "the reasons are not in their order"],
    [result.signedBytes === null && matched.some((each) => !notUsed.includes(each)), "signed bytes were found and not reported"],
    // The next step never asks for what is already there and usable.
    [nextStep !== null && (verdict === "proven" || state !== "verdict"), "a next step follows a case that is settled"],
    [nextStep?.code === "sender-log" && world.senderCopy !== null, "asks for the sender's copy again"],
    [nextStep?.code === "raw-body" && world.fidelity === "raw", "asks for the raw body again"],
    [nextStep?.code === "entry-capture" && (has("entry") || !names.includes(nextStep.component ?? "")), "asks for an entry capture again, or of nothing"],
    [nextStep?.code === "exit-capture" && (has("exit") || !has("entry")), "asks for an exit capture again, or without an entry capture"],
    [nextStep?.code === "same-tool-captures" && !(has("entry") && has("exit")), "asks for one tool without two captures"],
  ]);
}

/**
 * Whether the body is intact where a segment starts, and changed where it ends. This is only
 * certain with exact tools and right labels. When every usable capture is from another delivery
 * of the same second, a Stripe-style header does not show it.
 */
function placeOf({ world, truth }: GeneratedCase, { findings: { location }, tests }: CaseResult): "right" | "wrong" | "not-visible" {
  if (location.kind !== "segment") return "right";
  const body = (point: RoutePoint): Uint8Array => {
    if (point.at === "sender") return truth.signed;
    if (point.at === "application") return world.received as Uint8Array;
    const index = world.components.findIndex(({ component }) => component === point.component);
    return truth.at[2 * index + (point.side === "entry" ? 0 : 1)] ?? new Uint8Array();
  };
  if (same(body(location.from), truth.signed) && !same(body(location.to), truth.signed)) return "right";
  const used = tests.flatMap((each) => (each.test === "capture" && (each.outcome === "valid" || each.outcome === "invalid") ? [world.captures[each.index]] : []));
  return used.every((capture) => capture?.deliveryId === "evt_other") ? "not-visible" : "wrong";
}

export interface Facts {
  readonly outcome: Verdict | "not-reproduced" | "cannot-check";
  readonly right: boolean;
  readonly place: ReturnType<typeof placeOf>;
  readonly unverified: readonly string[];
  readonly broken: readonly string[];
  readonly asked: number;
  /** About the case, not the result. */
  readonly changed: boolean;
  readonly changedByUnlisted: boolean;
  readonly captures: number;
}

export async function examine(made: GeneratedCase): Promise<Facts> {
  const { input } = await prepare(made.world);
  const observed = await observe(input, independentOracle(made));
  const { result, asked } = observed;
  return {
    outcome: result.state === "verdict" && result.verdict ? result.verdict : (result.state as "not-reproduced" | "cannot-check"),
    right: isRight(made, result),
    place: placeOf(made, result),
    unverified: unverified(made, observed),
    broken: broken(made, observed),
    asked,
    changed: !made.truth.intact,
    changedByUnlisted: made.truth.changedElsewhere,
    captures: made.world.captures.length,
  };
}

/** V7: whether 20 runs on the same input give more than one result. */
export async function differs(made: GeneratedCase): Promise<boolean> {
  const { input } = await prepare(made.world);
  const texts = new Set<string>();
  for (let run = 0; run < 20; run += 1) texts.add(JSON.stringify((await observe(input, independentOracle(made))).result));
  return texts.size !== 1;
}

/** Whether the visitor could get a stronger verdict by claiming less than "complete" and "raw". */
export async function raises(made: GeneratedCase): Promise<boolean> {
  const { input } = await prepare(made.world);
  const oracle = independentOracle(made);
  /** For each answer about the list, the strength with each answer about the body. Higher is stronger, and the best answers come first. */
  const grid = await Promise.all((["yes", "unsure", "no"] as const).map((chainComplete) =>
    Promise.all((["raw", "unknown", "parsed"] as const).map(async (receivedFidelity) => {
      const { verdict } = await investigate({ ...input, chainComplete, receivedFidelity }, oracle);
      return verdict === null ? 0 : VERDICTS.length - VERDICTS.indexOf(verdict);
    }))));
  return grid.some((row) => row.some((strength, fidelity) => strength > (grid[0]?.[fidelity] ?? 0) || strength > (row[0] ?? 0)));
}
