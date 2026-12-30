// Reads the browser policies from docs/SECURITY_MODEL.md, section 4. That table is their only
// source, so the tests, the local server and the live check cannot drift from the document.
import { readFileSync } from "node:fs";

const ROWS = { mainPage: "Main page", vaultWorker: "Vault worker script", sandboxWorker: "The runtime's sandbox worker script" };

export function documentedPolicies(text = readFileSync(new URL("../docs/SECURITY_MODEL.md", import.meta.url), "utf8")) {
  const policies = {};
  for (const [key, label] of Object.entries(ROWS)) {
    const row = text.split(/\r?\n/).find((line) => line.startsWith(`| ${label} |`));
    const policy = row && /`([^`]+)`/.exec(row)?.[1];
    if (!policy) throw new Error(`docs/SECURITY_MODEL.md, section 4, has no policy for "${label}"`);
    policies[key] = policy;
  }
  // The table defines these two by what they leave out of the main page's policy. No desk of
  // ours calls another site, so its page needs no frames.
  const without = (directive) => policies.mainPage.split("; ").filter((part) => !part.startsWith(directive)).join("; ");
  return { ...policies, deskPage: without("frame-src"), bridge: without("frame-ancestors") };
}

/**
 * The same policy for sites on this computer. `https:` does not cover `http://localhost`, so local
 * responses also allow that, in the two directives a desk needs and nowhere else.
 */
export function forLocalSites(policy) {
  return policy
    .split("; ")
    .map((part) => (/^(?:connect|frame)-src .*https:/.test(part) ? `${part} http://localhost:*` : part))
    .join("; ");
}
