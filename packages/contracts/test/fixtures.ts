import { readFileSync, readdirSync } from "node:fs";
import type { CardCode } from "@whose-bug/contracts";

/** The time that every fixture is read at. */
export const NOW = Date.parse("2026-12-31T12:00:00Z");

export const root = new URL("../../../../", import.meta.url);

export const readJson = (path: string): unknown => JSON.parse(readFileSync(new URL(path, root), "utf8"));

export interface InvalidFixture {
  readonly why: string;
  readonly code: CardCode;
  readonly path: string;
  /** False when the schema alone must refuse it too. True for the rules beyond the schema. */
  readonly schemaAccepts: boolean;
  readonly card: unknown;
}

function load(folder: string): Map<string, unknown> {
  const names = readdirSync(new URL(folder, root)).filter((name) => name.endsWith(".json"));
  return new Map(names.map((name) => [name.replace(/\.json$/, ""), readJson(folder + name)]));
}

export const valid = load("packages/contracts/fixtures/valid/");
export const invalid = load("packages/contracts/fixtures/invalid/") as Map<string, InvalidFixture>;

export const examples = new Map(["gatelane", "paylark"].map((name) => [name, readJson(`docs/contracts/examples/${name}.json`)]));

/** A small valid card to change, new each time. */
export function card(changes: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...structuredClone(valid.get("minimal") as Record<string, unknown>), ...changes };
}

/** A valid card whose JSON is exactly this many bytes. */
export function cardOfSize(bytes: number): Record<string, unknown> {
  const empty = Buffer.byteLength(JSON.stringify(card({ "x-padding": "" })));
  return card({ "x-padding": "p".repeat(bytes - empty) });
}

/** A valid card that is exactly this many levels deep. The card itself is level 1. */
export function cardOfDepth(levels: number): Record<string, unknown> {
  let inner: unknown = "bottom";
  for (let level = levels; level > 1; level -= 1) inner = level % 2 === 0 ? [inner] : { inner };
  return card({ "x-nested": inner });
}
