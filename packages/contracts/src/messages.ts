/**
 * Actions and vault messages. Shapes are from docs/API_CONTRACTS.md, sections 1, 6 and 7.
 *
 * The engine defines its own result, reason, next-step and key-form codes in Phase 2.
 * This package imports nothing, so those types arrive here as parameters.
 */
import type { Source } from "./card.js";
import type { Statement } from "./statement.js";
import type { Role } from "./vocabulary.js";

/* ---- Desk actions, section 1 ---- */

/** The only action the main site ever calls on another site during a case. It takes no input. */
export const CARD_ACTION = "get_behaviour_card";

/** Optional on a desk. It helps a person find a passage, and never affects a verdict. */
export const PASSAGE_ACTION = "find_doc_passage";

export interface PassageRequest {
  /** 1 to 200 characters. */
  readonly question: string;
}

export interface PassageReply {
  /** At most three. */
  readonly passages: readonly Source[];
}

/* ---- Main site actions, section 6. None of them returns evidence. ---- */

/** How the received body was captured. Anything but `raw` can only lower a verdict. */
export type Fidelity = "raw" | "parsed" | "unknown";

export interface CaseBrief {
  readonly components: readonly { readonly name: string; readonly role: Role; readonly desk: string | null }[];
  readonly settings: readonly {
    readonly component: string;
    readonly name: string;
    readonly values: readonly string[];
    /** The value the visitor confirmed, or null. */
    readonly confirmed: string | null;
  }[];
  /** Counts, and yes or no. Never bytes. */
  readonly evidence: { readonly senderCopy: boolean; readonly captures: number; readonly fidelity: Fidelity };
  /** Empty in no-key mode. */
  readonly description: string;
}

/** One value of one setting that a card lists. */
export interface SettingChoice {
  readonly component: string;
  readonly name: string;
  readonly value: string;
}

export interface SuggestSettingsRequest {
  /** At most 20. Only names and values from a valid card count. */
  readonly suggestions: readonly SettingChoice[];
}

export interface SuggestSettingsReply {
  readonly accepted: number;
}

/** The code lists that the engine owns. */
export interface ResultCodes {
  readonly state: string;
  readonly verdict: string;
  readonly kind: string;
  readonly reason: string;
  readonly nextStep: string;
}

export interface ChecksSummary<Codes extends ResultCodes> {
  readonly state: Codes["state"];
  readonly verdict: Codes["verdict"] | null;
  readonly kind: Codes["kind"] | null;
  readonly component: string | null;
  readonly reasons: readonly Codes["reason"][];
  readonly nextStep: Codes["nextStep"] | null;
}

export type RunChecksReply<Codes extends ResultCodes> = ChecksSummary<Codes> | { readonly state: "waiting-for-settings" };

/* ---- Vault messages, section 7 ---- */

export interface Capture {
  readonly component: string;
  readonly side: "entry" | "exit";
  readonly bytes: Uint8Array;
  /** The visitor's label for the tool that made it. Proven needs both sides from one tool. */
  readonly tool: string;
  readonly deliveryId: string;
  /** As written in the delivery's own header or log. */
  readonly timestamp: string;
}

/** Evidence goes in with this message, and with no other. */
export interface LoadRequest {
  readonly caseId: string;
  readonly received: Uint8Array;
  readonly receivedFidelity: Fidelity;
  /** Milliseconds since 1970, or null when the visitor does not know. Never the current time. */
  readonly receivedAt: number | null;
  readonly headers: readonly (readonly [name: string, value: string])[];
  readonly secrets: readonly string[];
  readonly senderCopy: Uint8Array | null;
  readonly captures: readonly Capture[];
}

export interface LoadReply<KeyForm extends string> {
  readonly lengths: { readonly received: number; readonly senderCopy: number | null; readonly captures: readonly number[] };
  readonly scheme: string | null;
  readonly keyForms: readonly KeyForm[];
}

export interface RunRequest {
  readonly caseId: string;
  /** One for each component, in order from the sender to the application. */
  readonly statements: readonly Statement[];
  /** Only values that the visitor confirmed. A setting that is absent is unknown. */
  readonly settings: readonly SettingChoice[];
  /** The visitor's statement. It can lower a verdict, never raise one. */
  readonly chainComplete: "yes" | "no" | "unsure";
  readonly toleranceSeconds: number;
}

export interface WindowRequest {
  readonly caseId: string;
  /** `signed` exists only when the signed bytes are known. */
  readonly body: "received" | "signed";
  readonly start: number;
  /** At most 4,096. */
  readonly length: number;
}

export interface ScanRequest {
  /** Outgoing text, at most 256 KB. */
  readonly text: string;
}

/** Every message, with what goes in and what comes out. No reply holds a secret, a key or a whole body. */
export interface VaultContract<Result, KeyForm extends string> {
  readonly load: { readonly request: LoadRequest; readonly reply: LoadReply<KeyForm> };
  readonly run: { readonly request: RunRequest; readonly reply: Result };
  readonly window: { readonly request: WindowRequest; readonly reply: Uint8Array };
  readonly scan: { readonly request: ScanRequest; readonly reply: { readonly found: boolean } };
  readonly clear: { readonly request: object; readonly reply: null };
}

export type VaultMessageType = keyof VaultContract<unknown, string>;

/** What the page posts to the worker. The reply carries the same `id`. */
export type VaultRequest = {
  [Type in VaultMessageType]: { readonly id: number; readonly type: Type } & VaultContract<unknown, string>[Type]["request"];
}[VaultMessageType];

/** What the worker posts back, once for each request. */
export type VaultReply<Value, Code extends string> =
  | { readonly id: number; readonly ok: true; readonly value: Value }
  | { readonly id: number; readonly ok: false; readonly code: Code };
