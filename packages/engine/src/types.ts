/** What goes into the engine. What comes out is in the contracts package, in result.ts. */
import type { Capture, Fidelity, KeyForm, ReasonCode, SchemeName, SettingChoice, Statement } from "@whose-bug/contracts";

/** What a delivery's own headers say, without the signatures. */
export interface DeliveryHeader {
  readonly scheme: SchemeName;
  /** Null for a scheme whose header holds no ID. */
  readonly id: string | null;
  /** As written in the header, because these characters are signed. */
  readonly timestamp: string;
}

export type HeaderProblem = Extract<ReasonCode, "missing-header" | "unsupported-scheme" | "bad-timestamp">;

/** One entry for each supported scheme that the headers hold. */
export type Delivery<Header extends DeliveryHeader = DeliveryHeader> =
  | { readonly ok: true; readonly headers: readonly [Header, ...Header[]] }
  | { readonly ok: false; readonly reason: HeaderProblem };

/**
 * Says under which key forms the header's signatures match these bytes. An empty list means
 * none. It returns all of them, because a header can hold one signature for each of two secrets.
 */
export type Oracle = (candidate: Uint8Array) => Promise<readonly KeyForm[]>;

/**
 * docs/VERIFICATION.md, section 2. There is no field for a secret, and there must never be
 * one: the vault worker keeps the keys, and gives the engine an oracle.
 */
export interface CaseInput {
  readonly delivery: Delivery;
  /** The names of what the oracle can try. Empty when no usable secret was given. */
  readonly keyForms: readonly KeyForm[];
  readonly applicationUses: KeyForm | null;
  readonly toleranceSeconds: number;
  readonly received: Uint8Array;
  readonly receivedFidelity: Fidelity;
  /** Milliseconds since 1970, or null. Never the current time. */
  readonly receivedAt: number | null;
  readonly senderCopy: Uint8Array | null;
  readonly captures: readonly Capture[];
  /** One for each component, in order from the sender to the application. One to six, with different names. */
  readonly components: readonly Statement[];
  readonly chainComplete: "yes" | "no" | "unsure";
  readonly settings: readonly SettingChoice[];
}
