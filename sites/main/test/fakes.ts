import type { Desk, Network } from "../src/investigation/desks.js";

export const desk = (host: string, name = "acme_desk"): Desk => ({ url: `https://${host}/${name}`, origin: `https://${host}`, host });

type Entry = Readonly<Record<string, unknown>> & { readonly name: string; tools?: unknown };

/** Classifies as the runtime does: docs/REQUIREMENTS.md, section 3, and vendor kernel.js. */
export function fakeNetwork(entries: readonly Entry[], slots: readonly string[] = []): Network & { readonly links: Map<string, string> } {
  const links = new Map<string, string>();
  const find = (name: unknown): Entry | undefined => entries.find((entry) => entry.name === name);
  return {
    links,
    linkSlots: new Set(slots),
    config: { tools: entries },
    setLink: (slot, url) => { links.set(slot, url); },
    findFrontMan: () => entries[0]?.name ?? "",
    getAgentSpec: (name) => find(name) ?? null,
    classifyTool(reference) {
      if (typeof reference !== "string" || /\/mcp$/.test(reference)) return { kind: "mcp" };
      if (/^(?:https?:\/\/|\/)/.test(reference)) return { kind: "remote" };
      const spec = find(reference);
      if (!spec) return { kind: slots.includes(reference) ? "link" : "missing" };
      return { kind: "class" in spec ? "coded" : "toolbox" in spec ? "toolbox" : "agent", spec };
    },
  };
}

export class FakeStorage implements Storage {
  readonly #items = new Map<string, string>();
  get length(): number { return this.#items.size; }
  key(index: number): string | null { return [...this.#items.keys()][index] ?? null; }
  getItem(key: string): string | null { return this.#items.get(key) ?? null; }
  setItem(key: string, value: string): void { this.#items.set(key, value); }
  removeItem(key: string): void { this.#items.delete(key); }
  clear(): void { this.#items.clear(); }
}
