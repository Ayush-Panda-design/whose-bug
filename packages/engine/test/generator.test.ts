// The generator itself, before anyone trusts what it says about the engine. Nothing here runs the engine.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { REWRITES } from "@whose-bug/contracts";
import type { RewriteName } from "@whose-bug/contracts";
import { BODY, JSON_REWRITES, TEXT_REWRITES } from "./fixtures/rewrites.js";
import { CHANGES, KINDS, generate } from "./generator.js";
import type { GeneratedCase, Kind } from "./generator.js";

const cases = (kind: Kind, count: number): GeneratedCase[] => Array.from({ length: count }, (_, number) => generate(number, kind));
const share = (count: number, all: number, expected: number): void => {
  assert.ok(Math.abs(count / all - expected) < 0.03, `${count} of ${all}, expected a share of about ${expected}`);
};

test("the generator imports nothing from the engine", () => {
  const importsOf = (name: string): string[] =>
    [...readFileSync(new URL(`../../test/${name}`, import.meta.url), "utf8").matchAll(/\bimport\b\s*(type\b)?[^;]*?["']([^"']+)["']/g)].map(([, type, from]) => (type ? `type ${from ?? ""}` : (from ?? "")));
  assert.deepEqual(importsOf("generator.ts"), ["@whose-bug/contracts", "type @whose-bug/contracts", "type ./fixtures/world.js", "./sign.js", "type ./sign.js"]);
  assert.deepEqual(importsOf("sign.ts"), ["node:crypto"]);
});

test("its rewrites give the bytes written by hand", () => {
  const change = (name: RewriteName, source: string): string => CHANGES[name](Buffer.from(source, "utf8")).toString("utf8");
  for (const [name, expected] of Object.entries(JSON_REWRITES) as [RewriteName, string][]) assert.equal(change(name, BODY), expected, name);
  for (const [name, before, after] of TEXT_REWRITES) assert.equal(change(name, before), after, `${name} of ${JSON.stringify(before)}`);
  // What is not strict JSON stays as it is.
  for (const name of Object.keys(JSON_REWRITES) as RewriteName[]) for (const source of ["", "a=1", '\ufeff{"b":1, "a":null}']) assert.equal(change(name, source), source);
});

test("a number and a kind always give the same case", () => {
  for (const kind of Object.values(KINDS)) assert.deepEqual(generate(7, kind), generate(7, kind));
  assert.notDeepEqual(generate(7, KINDS.listed).world.received, generate(8, KINDS.listed).world.received);
});

test("every case agrees with its own truth", () => {
  for (const kind of Object.values(KINDS)) {
    for (const { number, world, truth } of cases(kind, 500)) {
      const same = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean => Buffer.from(a ?? []).equals(Buffer.from(b ?? []));
      assert.equal(truth.intact, same(world.received as Uint8Array, truth.signed), String(number));
      assert.ok(same(truth.at[0], truth.signed));
      assert.equal(truth.at.length, 2 * world.components.length);
      for (const [index, { component }] of world.components.entries()) assert.equal(truth.changedInside.has(component), !same(truth.at[2 * index], truth.at[2 * index + 1]));
      if (truth.changedInside.size === 0 && !truth.changedElsewhere) assert.ok(truth.intact);
    }
  }
});

test("with every part listed, no other part makes a change", () => {
  for (const { world, truth } of [...cases(KINDS.listed, 1000), ...cases(KINDS.tidied, 500)]) if (world.fidelity === "raw") assert.equal(truth.changedElsewhere, false);
});

test("V4 asks one clear question: one change, a third of them by an unlisted part, and one entry capture", () => {
  const all = cases(KINDS.unlisted, 2000);
  for (const { world, truth } of all) {
    assert.equal(truth.changedInside.size + Number(truth.changedElsewhere), 1);
    assert.deepEqual([world.captures.map(({ side }) => side), world.chainComplete, world.fidelity], [["entry"], "yes", "raw"]);
    assert.ok(world.components.every(({ status }) => status === "stated"));
  }
  share(all.filter(({ truth }) => truth.changedElsewhere).length, all.length, 0.33);
});

test("the other kinds hold what they promise", () => {
  const listed = cases(KINDS.listed, 3000);
  // 15% without any change, and a few in which what ran changed nothing.
  const intact = listed.filter(({ truth }) => truth.intact).length / listed.length;
  assert.ok(intact > 0.15 && intact < 0.35, String(intact));
  assert.ok(listed.some(({ truth }) => truth.changedInside.size > 1));
  // Each rewrite is the only change in many cases.
  for (const name of REWRITES) {
    const alone = listed.filter(({ world, truth }) => truth.changedInside.size === 1 && Buffer.from(CHANGES[name](Buffer.from(truth.signed))).equals(Buffer.from(world.received as Uint8Array)));
    assert.ok(alone.length > 10, `${name}: ${alone.length}`);
  }
  for (const { world } of cases(KINDS.mislabelled, 500)) assert.equal(world.captures.length, 2);
});
