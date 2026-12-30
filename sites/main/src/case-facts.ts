/**
 * What the page knows about the case, without any evidence. Agents read this through
 * `get_case_brief`. Phase 4 replaces the fixed sample with the visitor's own case.
 */
import type { CaseBrief } from "@whose-bug/contracts";

export function caseBrief(): CaseBrief {
  return {
    components: [
      { name: "Payment service", role: "sender", desk: null },
      { name: "API gateway", role: "gateway", desk: null },
      { name: "Application", role: "other", desk: null },
    ],
    settings: [],
    evidence: { senderCopy: false, captures: 0, fidelity: "unknown" },
    description: "",
  };
}
