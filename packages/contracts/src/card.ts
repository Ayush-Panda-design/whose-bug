/**
 * The behaviour card, version 0.1.
 *
 * The fields are defined once, in docs/contracts/behaviour-card.schema.json. These
 * types follow it. Meanings that the schema cannot say are in docs/API_CONTRACTS.md,
 * section 2.
 */
import type { CARD_VERSION, Role } from "./vocabulary.js";

export interface Source {
  readonly url: string;
  /** Exact words from the page at `url`. The page cannot check them. */
  readonly quote: string;
}

export interface Signing {
  /** A name from SCHEMES, or a name this release does not know. */
  readonly scheme: string;
  /** A name from SENDER_FORMATS, or a name this release does not know. */
  readonly body_format: string;
  readonly source: Source;
}

export interface Setting {
  readonly name: string;
  readonly label: string;
  readonly values: readonly string[];
  readonly default?: string;
  readonly where_to_check: string;
}

export type When = "always" | { readonly setting: string; readonly equals: string };

export interface Behaviour {
  readonly id: string;
  readonly summary: string;
  readonly when: When;
  /**
   * A name from REWRITES, or a name this release does not know, which is shown and
   * never tested. `null` means documented as not changing the body.
   */
  readonly rewrite: string | null;
  readonly source: Source;
}

export interface BehaviourCard {
  readonly card: typeof CARD_VERSION;
  readonly vendor: string;
  readonly product: string;
  readonly product_version: string;
  /** A date, as YYYY-MM-DD. */
  readonly reviewed: string;
  /** Self-declared. A mismatch with the chosen slot is shown, not corrected. */
  readonly role: Role;
  /** `null` means this product does not sign. Absent means the card does not say. */
  readonly signing?: Signing | null;
  readonly settings: readonly Setting[];
  readonly behaviours: readonly Behaviour[];
  readonly not_documented: readonly string[];
}
