/**
 * The two signature schemes of docs/VERIFICATION.md, section 3. They share a prefix, but
 * neither the key nor the signed content is the same, so nothing here treats one as an
 * option of the other.
 *
 * Only the vault worker calls `importKeys`. The rest of the engine sees an oracle.
 */
import type { KeyEncoding, KeyForm, SchemeName } from "@whose-bug/contracts";
import { encodeUtf8, fromBase64, joinBytes, toBase64, toHex } from "./bytes.js";
import type { Delivery, DeliveryHeader, Oracle } from "./types.js";

export interface SignatureHeader extends DeliveryHeader {
  /** The text of each `v1` signature. */
  readonly signatures: readonly string[];
}

export interface SigningKey {
  /** The secret's place in the visitor's list, from 1. */
  readonly secret: number;
  readonly encoding: KeyEncoding;
  /** Cannot be exported. */
  readonly key: CryptoKey;
}

const PREFIX = "whsec_";
/** The key form that each scheme's own library uses. */
const USUAL: Readonly<Record<SchemeName, KeyEncoding>> = { "standard-webhooks.v1": "decoded", "timestamp-body.v1": "text" };

const TIMESTAMP = /^\d{1,15}$/;

type Found = { readonly kind: "absent" } | { readonly kind: "header"; readonly header: SignatureHeader } | { readonly kind: "asymmetric" } | { readonly kind: "bad-timestamp" };

function standardWebhooks(values: ReadonlyMap<string, readonly string[]>): Found {
  const id = values.get("webhook-id")?.[0];
  const timestamp = values.get("webhook-timestamp")?.[0];
  const entries = (values.get("webhook-signature") ?? []).flatMap((value) => value.split(" ")).filter((entry) => entry !== "");
  if (!id || !timestamp || entries.length === 0) return { kind: "absent" };
  const signatures = entries.filter((entry) => entry.startsWith("v1,")).map((entry) => entry.slice(3));
  if (signatures.length === 0) return { kind: "asymmetric" };
  if (!TIMESTAMP.test(timestamp)) return { kind: "bad-timestamp" };
  return { kind: "header", header: { scheme: "standard-webhooks.v1", id, timestamp, signatures } };
}

/** One header under any name, because each vendor of this style has its own: `t=…,v1=…`. */
function timestampBody(values: ReadonlyMap<string, readonly string[]>): Found {
  for (const value of [...values.values()].flat()) {
    const items = value.split(",").map((item) => {
      const at = item.indexOf("=");
      return at < 0 ? ([item.trim(), ""] as const) : ([item.slice(0, at).trim(), item.slice(at + 1).trim()] as const);
    });
    const timestamp = items.find(([name]) => name === "t")?.[1];
    if (timestamp === undefined || !items.some(([name]) => /^v\d/.test(name))) continue;
    const signatures = items.filter(([name]) => name === "v1").map(([, text]) => text);
    if (signatures.length === 0) return { kind: "asymmetric" };
    if (!TIMESTAMP.test(timestamp)) return { kind: "bad-timestamp" };
    return { kind: "header", header: { scheme: "timestamp-body.v1", id: null, timestamp, signatures } };
  }
  return { kind: "absent" };
}

/** Reads the delivery's headers. Names may be in any case, and the order does not matter. */
export function readHeaders(pairs: readonly (readonly [name: string, value: string])[]): Delivery<SignatureHeader> {
  const values = new Map<string, string[]>();
  for (const [name, value] of pairs) {
    const key = name.trim().toLowerCase();
    values.set(key, [...(values.get(key) ?? []), value.trim()]);
  }
  const found = [standardWebhooks(values), timestampBody(values)];
  const [first, ...others] = found.flatMap((each) => (each.kind === "header" ? [each.header] : []));
  if (first) return { ok: true, headers: [first, ...others] };
  if (found.some(({ kind }) => kind === "asymmetric")) return { ok: false, reason: "unsupported-scheme" };
  return { ok: false, reason: found.some(({ kind }) => kind === "bad-timestamp") ? "bad-timestamp" : "missing-header" };
}

/** The bytes that a delivery's signature covers. */
export function signedContent({ id, timestamp }: DeliveryHeader, body: Uint8Array): Uint8Array {
  return joinBytes(encodeUtf8(id === null ? `${timestamp}.` : `${id}.${timestamp}.`), body);
}

/**
 * Turns each secret into the keys it could stand for. The caller drops the text afterwards.
 * That is not the same as wiping it: JavaScript cannot erase a string.
 */
export async function importKeys(secrets: readonly string[]): Promise<SigningKey[]> {
  const keys: SigningKey[] = [];
  for (const [index, pasted] of secrets.entries()) {
    // Spaces and line ends come from copying. The official library drops them too.
    const text = pasted.trim();
    const forms: [KeyEncoding, Uint8Array | null][] = [
      ["decoded", fromBase64(text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text)],
      ["text", encodeUtf8(text)],
    ];
    for (const [encoding, bytes] of forms) {
      if (!bytes || bytes.length === 0) continue;
      const key = await crypto.subtle.importKey("raw", new Uint8Array(bytes), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      keys.push({ secret: index + 1, encoding, key });
    }
  }
  return keys;
}

const nameOf = (scheme: SchemeName, { secret, encoding }: Pick<SigningKey, "secret" | "encoding">): KeyForm => `${scheme}/secret-${secret}/${encoding}`;

/** Every combination that an oracle made from these would try. */
export const keyFormsOf = (headers: readonly Pick<DeliveryHeader, "scheme">[], keys: readonly SigningKey[]): KeyForm[] =>
  headers.flatMap(({ scheme }) => keys.map((key) => nameOf(scheme, key)));

/** How an application checks a delivery when nobody says otherwise: the first secret, in the scheme's own form. */
export const usualKeyForm = (scheme: SchemeName): KeyForm => nameOf(scheme, { secret: 1, encoding: USUAL[scheme] });

export const schemeOf = (form: KeyForm): SchemeName => (form.startsWith("standard-webhooks.v1/") ? "standard-webhooks.v1" : "timestamp-body.v1");

/** Compares without stopping at the first difference. Good practice, not a security claim: this runs on the visitor's own machine. */
function sameText(a: string, b: string): boolean {
  let different = a.length ^ b.length;
  for (let index = 0; index < a.length; index += 1) different |= a.charCodeAt(index) ^ b.charCodeAt(index % (b.length || 1));
  return different === 0;
}

export function createOracle(headers: readonly SignatureHeader[], keys: readonly SigningKey[]): Oracle {
  return async (candidate) => {
    const forms: KeyForm[] = [];
    for (const header of headers) {
      const content = new Uint8Array(signedContent(header, candidate));
      for (const key of keys) {
        const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key.key, content));
        // The text is compared, as the official libraries do, so another spelling of the same bytes is no match.
        const expected = header.scheme === "standard-webhooks.v1" ? toBase64(mac) : toHex(mac);
        const matching = header.signatures.filter((signature) => sameText(expected, signature));
        if (matching.length > 0) forms.push(nameOf(header.scheme, key));
      }
    }
    return forms;
  };
}

export interface TimestampResult {
  readonly status: "in-range" | "too-old" | "too-new" | "not-evaluated";
  readonly ageSeconds: number | null;
}

/** Compares the signed time with the time of arrival, and never with the current time. */
export function checkTimestamp({ scheme, timestamp }: DeliveryHeader, receivedAt: number | null, toleranceSeconds: number): TimestampResult {
  if (receivedAt === null) return { status: "not-evaluated", ageSeconds: null };
  const ageSeconds = Math.floor(receivedAt / 1000) - Number(timestamp);
  // In Stripe's own library a tolerance of 0 means that the time is not checked at all.
  if (scheme === "timestamp-body.v1" && toleranceSeconds === 0) return { status: "not-evaluated", ageSeconds };
  if (ageSeconds > toleranceSeconds) return { status: "too-old", ageSeconds };
  // Only Standard Webhooks refuses a time in the future.
  if (scheme === "standard-webhooks.v1" && -ageSeconds > toleranceSeconds) return { status: "too-new", ageSeconds };
  return { status: "in-range", ageSeconds };
}
