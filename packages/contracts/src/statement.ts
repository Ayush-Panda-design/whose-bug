/**
 * What the engine reads instead of a receipt or a raw card. Only statements.ts, in the
 * main site, makes one. There is no field for model text, so rule 2 holds by type.
 */
import type { BehaviourCard } from "./card.js";

/** docs/ARCHITECTURE.md, section 8, plus `no-desk` for a component without one. */
export const NO_STATEMENT_REASONS = [
  "declined",
  "unreachable",
  "bridge-failed",
  "timed-out",
  "not-a-desk",
  "invalid-card",
  "unsupported-version",
  "changed-during-case",
  "not-asked",
  "no-desk",
] as const;

export type NoStatementReason = (typeof NO_STATEMENT_REASONS)[number];

export type Statement =
  | {
      readonly status: "stated";
      readonly component: string;
      readonly deskOrigin: string;
      /** SHA-256 of the first card read from this desk in this case. */
      readonly cardDigest: string;
      readonly readAt: number;
      readonly card: BehaviourCard;
    }
  | {
      readonly status: "none";
      readonly component: string;
      readonly deskOrigin: string | null;
      readonly reason: NoStatementReason;
    };
