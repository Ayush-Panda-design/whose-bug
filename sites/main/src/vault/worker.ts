/**
 * The vault. It alone holds the evidence, and it runs the engine. docs/ARCHITECTURE.md, section 4.
 *
 * Its script's own response header, `default-src 'none'; script-src 'self'`, keeps it off the
 * network. What it posts back is codes, numbers, positions and names, and for the evidence
 * view a part of a body of at most 4 KB. It never posts a secret or a key.
 */
import { SCHEMES } from "@whose-bug/contracts";
import type { CaseResult, KeyForm, LoadReply, LoadRequest, RunRequest, ScanRequest, VaultCode, VaultContract, WindowRequest } from "@whose-bug/contracts";
import { createOracle, importKeys, investigate, keyFormsOf, outOfTime, readHeaders } from "@whose-bug/engine";
import type { CaseInput, Oracle } from "@whose-bug/engine";
import { MAX_SCAN_LENGTH, holdsEvidence, printOf } from "./scan.js";
import type { SecretPrint } from "./scan.js";

const MAX_WINDOW = 4096;
const MAX_COMPONENTS = 6;
const TIME_LIMIT_MS = 5000;
const PAUSE_AFTER_MS = 25;

interface Held {
  readonly caseId: string;
  /** Everything that came with `load`, except the secrets. */
  readonly evidence: Omit<LoadRequest, "caseId" | "secrets" | "headers">;
  readonly delivery: CaseInput["delivery"];
  readonly keyForms: readonly KeyForm[];
  readonly matches: Oracle;
  readonly texts: readonly string[];
  readonly prints: readonly SecretPrint[];
  /** Set only to bytes whose signature matched. */
  signed: Uint8Array | null;
}

/** Carries a code and nothing else, because an error's text can end up anywhere. */
class Refused extends Error {
  constructor(readonly code: VaultCode | "out-of-time") {
    super(code);
  }
}

let held: Held | null = null;
/** Goes up with each `load` and `clear`, so that a slow `load` cannot bring old evidence back. */
let turn = 0;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string => typeof value === "string";
const isBytesOrNull = (value: unknown): boolean => value === null || value instanceof Uint8Array;
const isList = (value: unknown, check: (each: unknown) => boolean): boolean => Array.isArray(value) && value.every(check);

const isLoad = (message: Record<string, unknown>): boolean =>
  isText(message["caseId"]) &&
  message["received"] instanceof Uint8Array &&
  ["raw", "parsed", "unknown"].includes(message["receivedFidelity"] as string) &&
  (message["receivedAt"] === null || Number.isFinite(message["receivedAt"])) &&
  isList(message["headers"], (pair) => isList(pair, isText) && (pair as unknown[]).length === 2) &&
  isList(message["secrets"], isText) &&
  isBytesOrNull(message["senderCopy"]) &&
  isList(message["captures"], (each) =>
    isObject(each) && each["bytes"] instanceof Uint8Array && ["entry", "exit"].includes(each["side"] as string) &&
    [each["component"], each["tool"], each["deliveryId"], each["timestamp"]].every(isText));

function isRun(message: Record<string, unknown>): boolean {
  const { statements, settings, chainComplete, toleranceSeconds, applicationUses } = message;
  if (!isList(statements, (each) => isObject(each) && isText(each["component"]) && (each["status"] === "none" || (each["status"] === "stated" && isObject(each["card"]))))) return false;
  const names = (statements as readonly { component: string }[]).map(({ component }) => component);
  return (
    names.length >= 1 && names.length <= MAX_COMPONENTS && new Set(names).size === names.length &&
    isList(settings, (each) => isObject(each) && [each["component"], each["name"], each["value"]].every(isText)) &&
    ["yes", "no", "unsure"].includes(chainComplete as string) &&
    Number.isFinite(toleranceSeconds) && (toleranceSeconds as number) >= 0 &&
    (applicationUses === null || isText(applicationUses))
  );
}

async function load({ caseId, secrets, headers, ...evidence }: LoadRequest): Promise<LoadReply> {
  held = null;
  turn += 1;
  const mine = turn;
  const delivery = readHeaders(headers);
  const keys = await importKeys(secrets);
  if (mine !== turn) throw new Refused("cleared");
  // Without a usable header, the names still say that a usable secret was given.
  const keyForms = keyFormsOf(delivery.ok ? delivery.headers : SCHEMES.map((scheme) => ({ scheme })), keys);
  const decoder = new TextDecoder();
  const bodies = [evidence.received, ...(evidence.senderCopy ? [evidence.senderCopy] : []), ...evidence.captures.map(({ bytes }) => bytes)];
  held = {
    caseId,
    evidence,
    delivery: delivery.ok ? { ok: true, headers: delivery.headers } : delivery,
    keyForms,
    matches: createOracle(delivery.ok ? delivery.headers : [], keys),
    // The same body often comes several times.
    texts: [...new Set([...bodies.map((body) => decoder.decode(body)), ...headers.map(([, value]) => value)])],
    // From here on, nothing in the worker refers to the secrets' text.
    prints: secrets.map((secret) => printOf(secret.trim())),
    signed: null,
  };
  return {
    lengths: { received: evidence.received.length, senderCopy: evidence.senderCopy?.length ?? null, captures: evidence.captures.map(({ bytes }) => bytes.length) },
    scheme: delivery.ok ? delivery.headers[0].scheme : null,
    keyForms,
  };
}

function find(caseId: unknown): Held {
  if (held?.caseId !== caseId || held === null) throw new Refused("unknown-case");
  return held;
}

/**
 * Lets waiting messages in. Chrome settles crypto calls without doing that, so a run would
 * otherwise hold up a scan or new evidence until its end.
 */
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

async function run(vault: Held, { statements, settings, chainComplete, toleranceSeconds, applicationUses }: RunRequest): Promise<CaseResult> {
  const deadline = performance.now() + TIME_LIMIT_MS;
  const goOn = (): void => {
    if (held !== vault) throw new Refused("cleared");
    if (performance.now() > deadline) throw new Refused("out-of-time");
  };
  vault.signed = null;
  let paused = performance.now();
  const matches: Oracle = async (candidate) => {
    if (performance.now() - paused > PAUSE_AFTER_MS) {
      await pause();
      paused = performance.now();
    }
    goOn();
    const forms = await vault.matches(candidate);
    if (forms.length > 0) vault.signed ??= candidate;
    return forms;
  };
  const { delivery, keyForms, evidence } = vault;
  try {
    const result = await investigate({ ...evidence, delivery, keyForms, components: statements, settings, chainComplete, toleranceSeconds, applicationUses }, matches);
    goOn();
    return result;
  } catch (error) {
    if (error instanceof Refused && error.code === "out-of-time") return outOfTime();
    throw error;
  }
}

function cut(vault: Held, { body, start, length }: WindowRequest): Uint8Array {
  if (![start, length].every(Number.isSafeInteger) || length < 1 || length > MAX_WINDOW) throw new Refused("bad-request");
  const bytes = body === "received" ? vault.evidence.received : vault.signed;
  if (!bytes || start < 0 || start > bytes.length) throw new Refused("out-of-range");
  return bytes.slice(start, start + length);
}

function scan({ text }: ScanRequest): { readonly found: boolean } {
  if (text.length > MAX_SCAN_LENGTH) throw new Refused("bad-request");
  return { found: held !== null && holdsEvidence(text, held.texts, held.prints) };
}

type Reply = VaultContract[keyof VaultContract]["reply"];

async function answer(message: Record<string, unknown>): Promise<Reply> {
  const need = (valid: boolean): void => {
    if (!valid) throw new Refused("bad-request");
  };
  // Each request's shape is checked right before it is used as that type.
  const request: unknown = message;
  switch (message["type"]) {
    case "load":
      need(isLoad(message));
      return load(request as LoadRequest);
    case "run": {
      const vault = find(message["caseId"]);
      need(isRun(message));
      return run(vault, request as RunRequest);
    }
    case "window": {
      const vault = find(message["caseId"]);
      need(message["body"] === "received" || message["body"] === "signed");
      return cut(vault, request as WindowRequest);
    }
    case "scan":
      need(isText(message["text"]));
      return scan(request as ScanRequest);
    case "clear":
      held = null;
      turn += 1;
      return null;
    default:
      throw new Refused("unknown-message");
  }
}

addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  if (!isObject(data) || typeof data["id"] !== "number") return;
  const { id } = data;
  answer(data).then(
    (value) => {
      postMessage({ id, ok: true, value });
    },
    (error: unknown) => {
      // Only a code. The error itself could quote the evidence.
      postMessage({ id, ok: false, code: error instanceof Refused ? error.code : "vault-failed" });
    },
  );
});
