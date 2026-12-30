/**
 * The shared names. Meanings are in docs/VERIFICATION.md, section 7.
 *
 * A card may use a name that is not listed here. The card is still valid, and
 * that item is shown as "documented, not tested".
 */

/** The only card version this release reads. */
export const CARD_VERSION = "behaviour-card/0.1";

export const REWRITES = [
  "json.compact",
  "json.spaced",
  "json.spaced-ascii",
  "json.js-roundtrip",
  "json.sorted-keys",
  "json.drop-nulls",
  "text.add-trailing-newline",
  "text.strip-trailing-newline",
  "text.crlf-to-lf",
  "text.strip-bom",
] as const;

export const SENDER_FORMATS = ["json.compact", "json.spaced-ascii", "json.compact-ascii-slash"] as const;

export const SCHEMES = ["standard-webhooks.v1", "timestamp-body.v1"] as const;

export const ROLES = ["sender", "gateway", "host", "other"] as const;

export type RewriteName = (typeof REWRITES)[number];
export type SenderFormat = (typeof SENDER_FORMATS)[number];
export type SchemeName = (typeof SCHEMES)[number];
export type Role = (typeof ROLES)[number];

function includes<T extends string>(names: readonly T[], value: string): value is T {
  return (names as readonly string[]).includes(value);
}

export const isKnownRewrite = (name: string): name is RewriteName => includes(REWRITES, name);
export const isKnownSenderFormat = (name: string): name is SenderFormat => includes(SENDER_FORMATS, name);
export const isKnownScheme = (name: string): name is SchemeName => includes(SCHEMES, name);
export const isRole = (name: string): name is Role => includes(ROLES, name);
