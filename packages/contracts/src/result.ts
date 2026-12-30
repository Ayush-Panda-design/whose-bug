/**
 * What the engine says about a case. Codes, names and positions only: no sentence, and
 * nothing from the evidence. Meanings are in docs/VERIFICATION.md. The main site turns the
 * codes into words.
 */
import type { SchemeName } from "./vocabulary.js";

export const CASE_STATES = ["cannot-check", "not-reproduced", "verdict"] as const;
export type CaseState = (typeof CASE_STATES)[number];

/** From the strongest to the weakest. */
export const VERDICTS = ["proven", "strongly-supported", "ambiguous", "not-proven"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What is Proven. Proven for a configuration says nothing about a component. */
export const VERDICT_KINDS = ["configuration", "timing", "component"] as const;
export type VerdictKind = (typeof VERDICT_KINDS)[number];

/**
 * How a secret's text becomes a key. `decoded` is the Base64 text after `whsec_`, and `text`
 * is the whole string.
 */
export type KeyEncoding = "decoded" | "text";

/** Names a way to check a signature, and never the secret. Secrets are numbered from 1. */
export type KeyForm = `${SchemeName}/secret-${number}/${KeyEncoding}`;

export const REASON_CODES = [
  // The case cannot be checked.
  "missing-header",
  "missing-secret",
  "unsupported-scheme",
  "bad-timestamp",
  "body-too-large",
  "json-too-deep",
  "json-too-many-values",
  "out-of-time",
  // The received bytes are signed.
  "valid-as-used",
  "valid-another-way",
  "too-old",
  "too-new",
  // What supports a verdict about the body.
  "changed-between-captures",
  "intact-on-arrival",
  "documented-rewrite-fits",
  "captures-narrow-the-change",
  // What holds a verdict back.
  "signed-bytes-unknown",
  "no-rewrite-fits",
  "several-rewrites-fit",
  "only-two-rewrites-fit",
  "fits-only-after-the-change",
  "arrival-not-shown",
  "setting-not-confirmed",
  "received-not-raw",
  "chain-not-complete",
  "statement-missing",
  "behaviour-not-testable",
  "captures-from-two-tools",
  "outside-listed-components",
  // What was found about the evidence itself.
  "sender-copy-not-signed",
  "capture-unknown-component",
  "capture-other-delivery",
  "capture-disagreement",
  "capture-conflict",
  "body-not-utf8",
  "body-not-json",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const NEXT_STEPS = ["sender-log", "entry-capture", "exit-capture", "same-tool-captures", "raw-body", "missing-part"] as const;
export type NextStepCode = (typeof NEXT_STEPS)[number];

/** Evidence that was not supplied, or is not good enough to use. */
export const MISSING_EVIDENCE = ["sender-copy", "received-at", "raw-body", "captures", "statements", "settings", "complete-list"] as const;
export type MissingEvidence = (typeof MISSING_EVIDENCE)[number];

/** A place on the route where the body was, or could be, looked at. */
export type RoutePoint =
  | { readonly at: "sender" }
  | { readonly at: "capture"; readonly component: string; readonly side: "entry" | "exit" }
  | { readonly at: "application" };

export type Location =
  | { readonly kind: "unknown" }
  /** The body changed somewhere between these two points. */
  | { readonly kind: "segment"; readonly from: RoutePoint; readonly to: RoutePoint }
  | { readonly kind: "component"; readonly component: string };

export interface Findings {
  /** Of the received bytes. */
  readonly signature: "valid" | "invalid" | "not-checked";
  readonly timestamp: { readonly status: "in-range" | "too-old" | "too-new" | "not-evaluated"; readonly ageSeconds: number | null };
  /** Every key form under which the received bytes are valid. */
  readonly configuration: readonly KeyForm[];
  readonly body: "intact" | "changed" | "unknown";
  readonly location: Location;
}

export interface SignedBytes {
  readonly source: "received" | "sender-copy" | "capture" | "recovery";
  readonly keyForms: readonly KeyForm[];
  readonly length: number;
}

/** The parts that differ. Everything before `start` is the same, and so is everything after the two ends. */
export interface Difference {
  readonly start: number;
  readonly signedEnd: number;
  readonly receivedEnd: number;
}

/** One documented behaviour, named by its card. */
export interface Step {
  readonly component: string;
  readonly behaviour: string;
  readonly rewrite: string;
}

/** One thing that was tried, in a fixed order. */
export type TestTried =
  | { readonly test: "received"; readonly outcome: "valid" | "invalid" }
  | { readonly test: "sender-copy"; readonly outcome: "valid" | "invalid" }
  /** `index` is the capture's place in the list that the visitor gave. */
  | { readonly test: "capture"; readonly index: number; readonly outcome: "valid" | "invalid" | "refused" | "set-aside"; readonly reason: ReasonCode | null }
  | { readonly test: "recovery"; readonly candidates: number; readonly outcome: "found" | "not-found" }
  | { readonly test: "rewrite"; readonly step: Step; readonly outcome: "fits" | "does-not-fit" | "changes-nothing" | "not-testable" | "switched-off" }
  /** Only pairs that fit are listed, and at most 20. */
  | { readonly test: "two-rewrites"; readonly steps: readonly [Step, Step]; readonly outcome: "fits" };

export interface CaseResult {
  readonly state: CaseState;
  /** Set only when `state` is `verdict`. */
  readonly verdict: Verdict | null;
  readonly kind: VerdictKind | null;
  /** Named only when Strongly supported, or Proven for a component. */
  readonly component: string | null;
  readonly findings: Findings;
  readonly signedBytes: SignedBytes | null;
  readonly difference: Difference | null;
  readonly reasons: readonly ReasonCode[];
  readonly tests: readonly TestTried[];
  readonly missing: readonly MissingEvidence[];
  readonly nextStep: { readonly code: NextStepCode; readonly component: string | null } | null;
}
