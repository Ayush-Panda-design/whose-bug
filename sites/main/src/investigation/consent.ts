/** Decides about each contact with another site. Nothing is fetched before "allow" (B4). */

/** The only text that a desk ever gets in a case. docs/SECURITY_MODEL.md, section 1. */
export const CASE_REQUEST = "Please share your behaviour card for this product.";

export interface ContactRequest {
  readonly kind: string;
  /** A host such as `desk.example`, not an origin. */
  readonly peerOrigin: string;
  readonly requestText: string;
}

export type ConsentCode = "declined" | "blocked-origin" | "blocked-text" | "case-closed";

export interface ConsentOptions<Desk> {
  readonly desks: readonly Desk[];
  /** False once the case is over. A late contact is then refused. */
  readonly isOpen: () => boolean;
  readonly askVisitor: (desk: Desk, text: string) => Promise<boolean>;
  readonly onRefused: (code: ConsentCode, host: string) => void;
}

/**
 * The runtime's consent hook for one case. It answers "allow" or "decline", and never
 * "always", which the runtime would remember for the host.
 */
export function caseConsent<Desk extends { readonly host: string }>({ desks, isOpen, askVisitor, onRefused }: ConsentOptions<Desk>) {
  return async ({ kind, peerOrigin, requestText }: ContactRequest): Promise<"allow" | "decline"> => {
    const refuse = (code: ConsentCode): "decline" => {
      onRefused(code, peerOrigin);
      return "decline";
    };
    if (!isOpen()) return refuse("case-closed");
    const desk = desks.find(({ host }) => host === peerOrigin);
    if (kind !== "network" || !desk) return refuse("blocked-origin");
    if (requestText !== CASE_REQUEST) return refuse("blocked-text");
    if (!(await askVisitor(desk, requestText))) return refuse("declined");
    // The case may have ended while the card was open.
    return isOpen() ? "allow" : refuse("case-closed");
  };
}
