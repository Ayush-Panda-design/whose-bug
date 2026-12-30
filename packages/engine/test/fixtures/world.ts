// Builds a case the way the vault worker does, so that every test goes through the real oracle.
import { readFileSync } from "node:fs";
import { SCHEMES } from "@whose-bug/contracts";
import type { Behaviour, BehaviourCard, Capture, CaseResult, Fidelity, KeyForm, SettingChoice, Statement } from "@whose-bug/contracts";
import { createOracle, importKeys, investigate, keyFormsOf, readHeaders } from "@whose-bug/engine";
import type { CaseInput, Oracle } from "@whose-bug/engine";
import { OFFICIAL, bytes, decodedKey, standardHeaders } from "../sign.js";
import type { Pair } from "../sign.js";

const example = (name: string): BehaviourCard =>
  JSON.parse(readFileSync(new URL(`../../../../../docs/contracts/examples/${name}.json`, import.meta.url), "utf8")) as BehaviourCard;

export const PAYLARK = example("paylark");
export const GATELANE = example("gatelane");
export const HOSTWELL: BehaviourCard = { ...GATELANE, vendor: "Hostwell", product: "Runtime", role: "host", settings: [], behaviours: [] };

export const stated = (card: BehaviourCard): Statement => ({
  status: "stated", component: card.vendor, deskOrigin: `https://${card.vendor.toLowerCase()}.example`, cardDigest: "0".repeat(64), readAt: 0, card,
});
export const none = (component: string): Statement => ({ status: "none", component, deskOrigin: null, reason: "no-desk" });

export const behaviour = (id: string, rewrite: string | null, when: Behaviour["when"] = "always"): Behaviour => ({
  id, summary: "Example.", when, rewrite, source: { url: "https://desk.example/docs", quote: "Example." },
});
export const withBehaviours = (card: BehaviourCard, ...behaviours: Behaviour[]): Statement => stated({ ...card, behaviours });

/** What Paylark signs in the samples, and the same after Gatelane's body logging. Both written by hand. */
export const SIGNED = '{"id":"evt_1","name":"Zoë","amount":12.50}';
export const RECEIVED = String.raw`{"id": "evt_1", "name": "Zo\u00eb", "amount": 12.50}`;

export const LOGGING_ON: SettingChoice = { component: "Gatelane", name: "body_logging", value: "on" };

export const capture = (component: string, side: Capture["side"], body: string | Uint8Array, more: Partial<Capture> = {}): Capture => ({
  component, side, bytes: typeof body === "string" ? bytes(body) : body, tool: "tap", deliveryId: OFFICIAL.id, timestamp: OFFICIAL.timestamp, ...more,
});

export interface World {
  readonly signed: string | Uint8Array;
  readonly received: string | Uint8Array;
  /** Made from `signed` when absent. */
  readonly headers: readonly Pair[] | null;
  readonly secrets: readonly string[];
  readonly fidelity: Fidelity;
  readonly receivedAt: number | null;
  readonly senderCopy: string | Uint8Array | null;
  readonly captures: readonly Capture[];
  readonly components: readonly Statement[];
  readonly settings: readonly SettingChoice[];
  readonly chainComplete: CaseInput["chainComplete"];
  readonly toleranceSeconds: number;
  readonly applicationUses: KeyForm | null;
}

/** The first sample in docs/BLUEPRINT.md: the sender's copy, the received body, and no capture. */
export const SAMPLE_1: World = {
  signed: SIGNED,
  received: RECEIVED,
  headers: null,
  secrets: [OFFICIAL.secret],
  fidelity: "raw",
  receivedAt: null,
  senderCopy: SIGNED,
  captures: [],
  components: [stated(PAYLARK), stated(GATELANE), stated(HOSTWELL)],
  settings: [LOGGING_ON],
  chainComplete: "yes",
  toleranceSeconds: 300,
  applicationUses: null,
};
export const SAMPLE_2: World = { ...SAMPLE_1, captures: [capture("Gatelane", "entry", SIGNED)] };
export const SAMPLE_3: World = { ...SAMPLE_1, captures: [capture("Gatelane", "entry", SIGNED), capture("Gatelane", "exit", RECEIVED)] };
export const SAMPLE_4: World = { ...SAMPLE_1, signed: '{"b":1,"a":2}', received: '{"a":2,"b":1}', senderCopy: null };

const toBytes = (body: string | Uint8Array): Uint8Array => (typeof body === "string" ? bytes(body) : body);

export async function prepare(world: World): Promise<{ input: CaseInput; matches: Oracle }> {
  const delivery = readHeaders(world.headers ?? standardHeaders(decodedKey(OFFICIAL.secret), toBytes(world.signed)));
  const keys = await importKeys(world.secrets);
  const headers = delivery.ok ? delivery.headers : [];
  const input: CaseInput = {
    delivery,
    keyForms: keyFormsOf(delivery.ok ? delivery.headers : SCHEMES.map((scheme) => ({ scheme })), keys),
    applicationUses: world.applicationUses,
    toleranceSeconds: world.toleranceSeconds,
    received: toBytes(world.received),
    receivedFidelity: world.fidelity,
    receivedAt: world.receivedAt,
    senderCopy: world.senderCopy === null ? null : toBytes(world.senderCopy),
    captures: world.captures,
    components: world.components,
    chainComplete: world.chainComplete,
    settings: world.settings,
  };
  return { input, matches: createOracle(headers, keys) };
}

export async function run(world: World): Promise<CaseResult> {
  const { input, matches } = await prepare(world);
  return investigate(input, matches);
}
