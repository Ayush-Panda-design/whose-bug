// What must hold for any case, on 1,000 generated ones. measure.ts runs many more, and prints numbers.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { investigate } from "@whose-bug/engine";
import { differs, examine, independentOracle, raises } from "./checks.js";
import { prepare } from "./fixtures/world.js";
import { KINDS, SEED, generate } from "./generator.js";
import type { GeneratedCase } from "./generator.js";

const forCases = (kind: keyof typeof KINDS, numRuns: number, check: (made: GeneratedCase) => Promise<void>): Promise<void> =>
  // A smaller number is not a simpler case, so there is nothing to shrink.
  fc.assert(fc.property(fc.noShrink(fc.noBias(fc.nat())), (number) => check(generate(number, KINDS[kind]))), { seed: SEED, numRuns });

test("with every part listed and exact tools, nothing that a result says is wrong", async () => {
  await forCases("listed", 500, async (made) => {
    const { right, place, unverified, broken } = await examine(made);
    assert.deepEqual({ right, unverified, broken }, { right: true, unverified: [], broken: [] });
    assert.notEqual(place, "wrong");
  });
});

test("with honest captures, tidying tools and unlisted parts, only Strongly supported can be wrong", async () => {
  await forCases("honest", 500, async (made) => {
    const { outcome, right, unverified, broken } = await examine(made);
    assert.deepEqual({ unverified, broken }, { unverified: [], broken: [] });
    assert.ok(right || outcome === "strongly-supported", `wrong: ${outcome}`);
  });
});

test("the engine's own oracle and Node's HMAC lead to the same result", async () => {
  await forCases("honest", 200, async (made) => {
    const { input, matches } = await prepare(made.world);
    assert.deepEqual(await investigate(input, matches), await investigate(input, independentOracle(made)));
  });
});

test("claiming less than a complete list or a raw body never gives a stronger verdict", async () => {
  await forCases("honest", 200, async (made) => {
    assert.equal(await raises(made), false);
  });
});

test("the same input gives the same result 20 times", async () => {
  await forCases("honest", 50, async (made) => {
    assert.equal(await differs(made), false);
  });
});
