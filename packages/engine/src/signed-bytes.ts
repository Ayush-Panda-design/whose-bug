/**
 * Finds the bytes that were signed. docs/VERIFICATION.md, section 4.
 *
 * A candidate is only a guess until its HMAC equals a signature in the header. Only
 * `SignedBody.confirm` makes a `SignedBody`, so by type no guess can be shown or used.
 */
import { isKnownSenderFormat } from "@whose-bug/contracts";
import type { KeyForm, SenderFormat, Statement } from "@whose-bug/contracts";
import { MAX_CANDIDATES, joinBytes, sameBytes } from "./bytes.js";
import { STYLES } from "./formats.js";
import type { StyleName } from "./formats.js";
import { addBom, lfToCrlf, rebuild } from "./rewrites.js";
import type { Oracle } from "./types.js";

export class SignedBody {
  private constructor(
    readonly bytes: Uint8Array,
    readonly keyForms: readonly KeyForm[],
  ) {}

  static async confirm(bytes: Uint8Array, matches: Oracle): Promise<SignedBody | null> {
    const keyForms = await matches(bytes);
    return keyForms.length > 0 ? new SignedBody(bytes, keyForms) : null;
  }
}

type Undo = (bytes: Uint8Array) => Uint8Array | null;

const LF = 0x0a;
const CR = 0x0d;

/** Each undoes one text rewrite of the vocabulary, in its order. */
const UNDO_TEXT: readonly Undo[] = [
  (bytes) => (bytes.at(-1) === LF ? bytes.slice(0, -1) : null),
  (bytes) => joinBytes(bytes, Uint8Array.of(LF)),
  (bytes) => joinBytes(bytes, Uint8Array.of(CR, LF)),
  lfToCrlf,
  addBom,
];

/** The format that the sender's own card names, if this release knows it. */
export function documentedFormat(statements: readonly Statement[]): SenderFormat | null {
  for (const statement of statements) {
    const format = statement.status === "stated" ? statement.card.signing?.body_format : undefined;
    if (format !== undefined && isKnownSenderFormat(format)) return format;
  }
  return null;
}

/**
 * What the sender could have signed, likeliest first, without repeats and at most 64.
 *
 * Every JSON rewrite is undone by writing the values again in each known format. That finds
 * the signed bytes only if no value, key or order was lost. A copy from the sender's log that
 * is not signed itself, often because the log shows it tidied, gives a few more to try.
 */
export function* recoveryCandidates(received: Uint8Array, format: SenderFormat | null, senderCopy: Uint8Array | null): Generator<Uint8Array, void, undefined> {
  const names = (Object.keys(STYLES) as StyleName[]).sort((a, b) => Number(b === format) - Number(a === format));
  const undo: Undo[] = [...names.map((name): Undo => (bytes) => rebuild(name, bytes)), ...UNDO_TEXT];
  const seen: Uint8Array[] = senderCopy ? [received, senderCopy] : [received];
  const known = seen.length;

  function* once(from: Uint8Array): Generator<Uint8Array, void, undefined> {
    for (const step of undo) {
      const candidate = step(from);
      if (!candidate || seen.some((other) => sameBytes(other, candidate))) continue;
      if (seen.length - known === MAX_CANDIDATES) return;
      seen.push(candidate);
      yield candidate;
    }
  }

  const oneStep = [...once(received)];
  yield* oneStep;
  if (senderCopy) yield* once(senderCopy);
  for (const from of oneStep) yield* once(from);
}

export interface Recovery {
  readonly body: SignedBody | null;
  /** How many candidates were tried. */
  readonly tried: number;
}

export async function recover(candidates: Iterable<Uint8Array>, matches: Oracle): Promise<Recovery> {
  let tried = 0;
  for (const candidate of candidates) {
    tried += 1;
    const body = await SignedBody.confirm(candidate, matches);
    if (body) return { body, tried };
  }
  return { body: null, tried };
}
