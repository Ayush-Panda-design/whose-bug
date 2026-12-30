/**
 * Looks for evidence in text that is about to leave the page. docs/SECURITY_MODEL.md, section 2.
 *
 * It finds any 12 or more characters in a row that also occur in the evidence. It does not
 * find evidence that was encoded, shortened or put in another case.
 *
 * A secret is kept only as numbers, because the worker drops its text after importing the
 * keys. Bodies stay in the worker anyway, so a match in one is checked against its text.
 */

export const MATCH_LENGTH = 12;
/** In characters. */
export const MAX_SCAN_LENGTH = 256 * 1024;

// Two hashes of 32 bits. Together they give a number of 53 bits, which stays exact.
const BASES = [0x2c1b3c6d, 0x297a2d39] as const;

/** Calls `visit` with a number for each run of `length` characters. The same characters always give the same number. */
function eachRun(text: string, length: number, visit: (hash: number, start: number) => boolean): boolean {
  if (length === 0 || text.length < length) return false;
  const [baseA, baseB] = BASES;
  let leadA = 1;
  let leadB = 1;
  for (let index = 0; index < length; index += 1) {
    leadA = Math.imul(leadA, baseA);
    leadB = Math.imul(leadB, baseB);
  }
  let a = 0;
  let b = 0;
  for (let index = 0; index < text.length; index += 1) {
    const added = text.charCodeAt(index);
    const removed = index < length ? 0 : text.charCodeAt(index - length);
    a = (Math.imul(a, baseA) + added - Math.imul(removed, leadA)) | 0;
    b = (Math.imul(b, baseB) + added - Math.imul(removed, leadB)) | 0;
    if (index >= length - 1 && visit((a >>> 0) * 2 ** 21 + (b >>> 11), index - length + 1)) return true;
  }
  return false;
}

/** What is left of a secret: a number for each run in it. One shorter than 12 characters is a single run. */
export interface SecretPrint {
  readonly length: number;
  readonly runs: ReadonlySet<number>;
}

export function printOf(secret: string): SecretPrint {
  const length = Math.min(MATCH_LENGTH, secret.length);
  const runs = new Set<number>();
  eachRun(secret, length, (hash) => {
    runs.add(hash);
    return false;
  });
  return { length, runs };
}

/** Whether `text` holds a part of the evidence. */
export function holdsEvidence(text: string, evidence: readonly string[], secrets: readonly SecretPrint[]): boolean {
  if (secrets.some(({ length, runs }) => eachRun(text, length, (hash) => runs.has(hash)))) return true;
  const outgoing = new Set<number>();
  eachRun(text, MATCH_LENGTH, (hash) => {
    outgoing.add(hash);
    return false;
  });
  if (outgoing.size === 0) return false;
  return evidence.some((each) => eachRun(each, MATCH_LENGTH, (hash, start) => outgoing.has(hash) && text.includes(each.slice(start, start + MATCH_LENGTH))));
}
