/**
 * Which desks a case may contact: checking addresses, binding them to the network's link
 * slots, and removing what the runtime would let a desk do without asking.
 */
import { checkAddress } from "@whose-bug/contracts";
import type { AddressReason } from "@whose-bug/contracts";

export interface Desk {
  /** The folder of the desk's manifest, then its network name. No query, fragment or final slash. */
  readonly url: string;
  readonly origin: string;
  readonly host: string;
}

export type DeskProblem = AddressReason | "no-network" | "same-site" | "too-many" | "none";

export type ChosenDesks =
  | { readonly ok: true; readonly desks: readonly Desk[] }
  | { readonly ok: false; readonly code: "bad-address"; readonly reason: DeskProblem; readonly index: number };

export interface ChooseOptions {
  readonly limit: number;
  /** Also allows desks on this computer. Only for a page that is on this computer itself. */
  readonly allowLocal: boolean;
}

/** Checks what a visitor typed. One bad address refuses the whole list, and nothing is contacted. */
export function chooseDesks(addresses: readonly string[], { limit, allowLocal }: ChooseOptions): ChosenDesks {
  const refuse = (reason: DeskProblem, index: number): ChosenDesks => ({ ok: false, code: "bad-address", reason, index });
  if (addresses.length === 0) return refuse("none", 0);
  if (addresses.length > limit) return refuse("too-many", limit);

  const desks: Desk[] = [];
  for (const [index, address] of addresses.entries()) {
    const checked = checkAddress(address, { allowLocal });
    if (!checked.ok) return refuse(checked.reason, index);
    const url = new URL(checked.url);
    const path = url.pathname.replace(/\/+$/, "");
    if (path === "" || url.search !== "" || url.hash !== "") return refuse("no-network", index);
    const desk = { url: url.origin + path, origin: checked.origin, host: checked.host };
    // The page tells desks apart by site, and so does the runtime's consent.
    if (desks.some((other) => other.origin === desk.origin)) return refuse("same-site", index);
    desks.push(desk);
  }
  return { ok: true, desks };
}

/* ---- The parts of the runtime that this file uses. ---- */

export interface Agent {
  tools?: unknown;
}

export interface Network {
  readonly linkSlots: ReadonlySet<string>;
  readonly config: { readonly tools?: unknown };
  setLink(slot: string, url: string): void;
  findFrontMan(): string;
  getAgentSpec(name: string): Agent | null;
  classifyTool(reference: unknown): { readonly kind: string; readonly spec?: unknown };
}

export interface Session {
  readonly network: Network;
  bundleUrl?: unknown;
}

/**
 * Gives each desk a slot, and takes every other slot away from the front agent. An unbound
 * slot would make the runtime ask the visitor for an address (B2).
 */
export function bindDesks(network: Network, desks: readonly Desk[]): void {
  const slots = [...network.linkSlots];
  if (desks.length > slots.length) throw new Error("slots-missing: the network has fewer slots than desks");
  const bound = new Set<unknown>();
  for (const [index, desk] of desks.entries()) {
    const slot = slots[index] as string;
    network.setLink(slot, desk.url);
    bound.add(slot);
  }
  const front = network.getAgentSpec(network.findFrontMan());
  if (!front || !Array.isArray(front.tools)) throw new Error("no-front-agent: the network has no front agent with tools");
  front.tools = front.tools.filter((tool) => !(typeof tool === "string" && network.linkSlots.has(tool)) || bound.has(tool));
}

/** A toolbox entry that names one of the site's own actions. Any other one is a REST tool. */
function isSiteAction(spec: unknown): boolean {
  if (typeof spec !== "object" || spec === null) return false;
  const { toolbox, args } = spec as { toolbox?: unknown; args?: { url?: unknown } | null };
  return typeof toolbox === "string" && toolbox.startsWith("website_") && !args?.url;
}

/**
 * Removes the tools of a desk's agents that reach the network, or run code, without a consent
 * card and without `actions.execute` (B18, B19). What stays is under our control: agents, the
 * desk's own actions, and other networks, for which the runtime asks consent.
 *
 * It keeps a list of what is allowed, so a kind of tool that a later runtime adds is removed.
 * Returns how many were removed.
 */
export function removeUncontrolledTools(session: Session): number {
  const { network } = session;
  let removed = 0;
  for (const entry of Array.isArray(network.config.tools) ? (network.config.tools as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const agent = entry as Agent;
    if (!Array.isArray(agent.tools)) continue;
    const kept = agent.tools.filter((tool) => {
      const { kind, spec } = network.classifyTool(tool);
      return kind === "agent" || kind === "remote" || kind === "link" || kind === "missing" || (kind === "toolbox" && isSiteAction(spec));
    });
    removed += agent.tools.length - kept.length;
    agent.tools = kept;
  }
  session.bundleUrl = null;
  return removed;
}

const LINK_PREFIX = "nsdeploy-link-v1::";

/** The runtime saves each desk's address on disk and uses it again (B12). A case leaves nothing. */
export function forgetLinks(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith(LINK_PREFIX)) storage.removeItem(key);
}
