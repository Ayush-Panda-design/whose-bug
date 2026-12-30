// Builders for throwaway sites: a caller with four link slots, and desks that behave or misbehave.
import { readFileSync } from "node:fs";
import type { Files } from "../support/test-site.js";

const harness = readFileSync(new URL("../support/harness.js", import.meta.url), "utf8");
const bridgePage = readFileSync(new URL("../../../vendor/skills/agentify-website/templates/bridge/action-bridge.html", import.meta.url), "utf8");

export const SLOTS = ["desk_1", "desk_2", "desk_3", "desk_4"] as const;
const json = (value: unknown): string => JSON.stringify(value);

type Tool = string | Readonly<Record<string, unknown>>;

const agent = (name: string, tools: readonly Tool[]) => ({
  name,
  function: { description: `Test agent ${name}.`, parameters: { type: "object", properties: { request: { type: "string" } }, required: ["request"] } },
  instructions: `You are ${name}.`,
  tools,
});
const siteAction = (action: string) => ({ name: `website_${action}`, toolbox: `website_${action}` });

export interface CallerOptions {
  /** The front agent's tools. Default: the four slots. */
  readonly tools?: readonly Tool[];
  /** More entries for the network's list, such as further agents. */
  readonly entries?: readonly Readonly<Record<string, unknown>>[];
  readonly peerPolicy?: Readonly<Record<string, unknown>>;
  readonly router?: Readonly<Record<string, unknown>>;
  readonly slots?: readonly string[];
  /** Source of the page's own action module. */
  readonly actions?: string;
  readonly agentTools?: readonly string[];
}

export function callerSite(options: CallerOptions = {}): () => Files {
  const slots = options.slots ?? SLOTS;
  const network = {
    llm_config: { model_name: "test-model" },
    max_steps: 60,
    link_slots: Object.fromEntries(slots.map((slot) => [slot, { description: slot }])),
    tools: [agent("lead", options.tools ?? slots), ...(options.entries ?? [])],
  };
  const manifest = {
    brand: "Caller",
    networks: [{ name: "caller", front_man: "lead", hocon: "./caller.network.json" }],
    llm_router: options.router ?? { base_url: "browser://mock", mock: true, byok_router: "https://model.invalid/v1" },
    allowed_peers: [],
    peer_policy: options.peerPolicy ?? { mode: "open", deny_origins: [] },
    deployment: { mode: "static" },
    ...(options.actions === undefined ? {} : { actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: options.agentTools ?? [] } }),
  };
  return () => ({
    "/": `<!doctype html><meta charset="utf-8"><title>Caller</title><div id="app"></div><script type="module" src="/harness.js"></script>`,
    "/harness.js": harness,
    "/agent-manifest.json": json(manifest),
    "/caller.network.json": json(network),
    "/links.json": json({ version: 1, networks: { caller: {} } }),
    ...(options.actions === undefined ? {} : { "/site-actions.js": options.actions }),
  });
}

/** One shared action, as the source of a `register` call. */
const shared = (name: string, effect: string, result: string): string =>
  `actions.register({ name: ${json(name)}, description: "Test action.", effect: ${json(effect)}, availability: "bridge", callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: async () => (${result}) });`;

export interface DeskOptions {
  readonly card?: unknown;
  readonly tools?: readonly Tool[];
  readonly entries?: readonly Readonly<Record<string, unknown>>[];
  /** A second action the desk shares, which its agent may call. */
  readonly also?: { readonly name: string; readonly effect: string };
  /** Replaces the published files, for example to break one. */
  readonly files?: Files;
  readonly manifest?: Readonly<Record<string, unknown>>;
}

export const DESK_NETWORK = "test_desk";
export const TEST_CARD = { card: "behaviour-card/0.1", vendor: "Test desk" };

export function deskSite(options: DeskOptions | ((origin: string) => DeskOptions) = {}): (origin: string) => Files {
  return (origin) => {
    const settings = typeof options === "function" ? options(origin) : options;
    const names = ["get_behaviour_card", ...(settings.also ? [settings.also.name] : [])];
    const network = {
      llm_config: { model_name: "test-model" },
      peer_policy: { mode: "open" },
      tools: [agent("clerk", settings.tools ?? names.map((name) => `website_${name}`)), ...names.map(siteAction), ...(settings.entries ?? [])],
    };
    return {
      "/agent-manifest.json": json({
        brand: "Test desk",
        networks: [{ name: DESK_NETWORK, front_man: "clerk", hocon: `./${DESK_NETWORK}.network.json` }],
        llm_router: { base_url: "https://model.invalid/v1", byok_router: "https://model.invalid/v1" },
        peer_policy: { mode: "open", deny_origins: [] },
        actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: names },
        ...settings.manifest,
      }),
      [`/${DESK_NETWORK}.network.json`]: json(network),
      "/links.json": json({ version: 1, networks: { [DESK_NETWORK]: {} } }),
      "/bridge/action-bridge.html": bridgePage,
      "/bridge/agent-manifest.json": json({ networks: [{ name: DESK_NETWORK }], actions: { version: 1, module: "./bridge-actions.js" } }),
      "/bridge/bridge-actions.js": `export function registerActions(actions) {
        ${shared("get_behaviour_card", "read", json(settings.card ?? TEST_CARD))}
        ${settings.also ? shared(settings.also.name, settings.also.effect, `{ done: true }`) : ""}
      }`,
      ...settings.files,
    };
  };
}

export { agent };
