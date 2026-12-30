// Measures the engine on generated cases, and prints the table for docs/TESTING_STRATEGY.md,
// section 6. `npm test -w packages/engine` runs it. It fails when a threshold is missed.
//
// These cases are synthetic. The numbers compare the rules with a known truth. They are not
// real-world error rates.
import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker, parentPort } from "node:worker_threads";
import { VERDICTS } from "@whose-bug/contracts";
import * as fc from "fast-check";
import { differs, examine, raises } from "./checks.js";
import type { Facts } from "./checks.js";
import { CASES, KINDS, SEED, generate } from "./generator.js";

/* ---- The work, shared by several threads. The number of threads changes no result. ---- */

const TASKS = { examine, differs, raises };
type Task = keyof typeof TASKS;
type Outcome<Name extends Task> = Awaited<ReturnType<(typeof TASKS)[Name]>>;
type KindName = keyof typeof KINDS;

interface Share {
  readonly task: Task;
  readonly kind: KindName;
  readonly numbers: readonly number[];
}

async function work({ task, kind, numbers }: Share): Promise<unknown[]> {
  const results: unknown[] = [];
  for (const number of numbers) results.push(await TASKS[task](generate(number, KINDS[kind])));
  return results;
}

const startThreads = (): Worker[] => Array.from({ length: Math.min(8, availableParallelism()) }, () => new Worker(new URL(import.meta.url)));

async function onCases<Name extends Task>(threads: readonly Worker[], task: Name, kind: KindName, count: number = CASES[kind]): Promise<{ number: number; found: Outcome<Name> }[]> {
  const numbers = await fc.sample(fc.noBias(fc.nat()), { seed: SEED, numRuns: count });
  const shares = await Promise.all(threads.map(async (thread, index) => {
    thread.postMessage({ task, kind, numbers: numbers.filter((_, at) => at % threads.length === index) } satisfies Share);
    // An error in the thread rejects here.
    const [results] = (await once(thread, "message")) as [Outcome<Name>[]];
    return results;
  }));
  return numbers.map((number, at) => ({ number, found: shares[at % threads.length]?.[Math.floor(at / threads.length)] as Outcome<Name> }));
}

/* ---- The table ---- */

const written = (value: number): string => value.toLocaleString("en-US");
const percent = (part: number, all: number): string => `${((100 * part) / Math.max(all, 1)).toFixed(1)}%`;

interface Row {
  readonly id: string;
  readonly measure: string;
  readonly cases: number;
  readonly result: string;
  readonly threshold: string;
  /** Null for what is only measured. */
  readonly passed: boolean | null;
}

async function measure(): Promise<void> {
  const started = performance.now();
  const threads = startThreads();
  const facts = {} as Record<KindName, Facts[]>;
  const examples: string[] = [];
  for (const kind of Object.keys(KINDS) as KindName[]) {
    const seen = await onCases(threads, "examine", kind);
    facts[kind] = seen.map(({ found }) => found);
    for (const { number, found } of seen) for (const what of [...found.unverified, ...found.broken]) examples.push(`${kind} ${number}: ${what}`);
  }
  const different = (await onCases(threads, "differs", "honest", 500)).filter(({ found }) => found).length;
  const raised = (await onCases(threads, "raises", "honest")).filter(({ found }) => found).length;
  await Promise.all(threads.map((thread) => thread.terminate()));

  const { listed, honest, unlisted, tidied, mislabelled } = facts;
  const all = Object.values(facts).flat();
  const exact = [...listed, ...honest];
  const everyPartListed = [...listed, ...unlisted.filter(({ changedByUnlisted }) => !changedByUnlisted)];

  /** How many results with this verdict name a wrong part. */
  const wrong = (some: readonly Facts[], verdict: Facts["outcome"]): { text: string; share: number; of: number; count: number } => {
    const reached = some.filter(({ outcome }) => outcome === verdict);
    const count = reached.filter(({ right }) => !right).length;
    return { count, of: reached.length, share: count / Math.max(reached.length, 1), text: `${written(count)} of ${written(reached.length)}` };
  };
  const zero = (id: string, name: string, cases: number, count: number, result = written(count)): Row => ({ id, measure: name, cases, result, threshold: "0", passed: count === 0 });
  const none = (id: string, name: string, some: readonly Facts[], verdict: Facts["outcome"]): Row => {
    const { count, of, text } = wrong(some, verdict);
    return { ...zero(id, name, some.length, count, text), passed: count === 0 && of > 0 };
  };
  const only = (id: string, name: string, some: readonly Facts[], verdict: Facts["outcome"]): Row => {
    const { share, text } = wrong(some, verdict);
    return { id, measure: name, cases: some.length, result: `${percent(share, 1)}: ${text}`, threshold: "None", passed: null };
  };

  const v4 = wrong(unlisted, "strongly-supported");
  const margin = 1.96 * Math.sqrt((v4.share * (1 - v4.share)) / Math.max(v4.of, 1));
  const withoutCapture = listed.filter(({ changed, captures }) => changed && captures === 0);
  const highest = VERDICTS.find((verdict) => withoutCapture.some(({ outcome }) => outcome === verdict)) ?? "none";
  const wrongPlace = listed.filter(({ place }) => place === "wrong").length;
  const notVisible = listed.filter(({ place }) => place === "not-visible").length;

  const rows: Row[] = [
    none("V2", "Wrong Proven, honest captures", exact, "proven"),
    none("V3", "Wrong Strongly supported, every part listed", everyPartListed, "strongly-supported"),
    {
      id: "V4", measure: "Wrong Strongly supported, 33% of changes by an unlisted part, visitor says complete", cases: unlisted.length,
      result: `${percent(v4.share, 1)}: ${v4.text}. 95% interval ${percent(v4.share - margin, 1)} to ${percent(v4.share + margin, 1)}`,
      threshold: "At most 7%", passed: v4.of > 0 && v4.share <= 0.07,
    },
    { id: "V5", measure: "Highest verdict without a capture", cases: withoutCapture.length, result: highest, threshold: "ambiguous", passed: highest === "ambiguous" },
    zero("V6", "Unverified bytes used or shown", all.length, all.filter((each) => each.unverified.length > 0).length),
    zero("V7", "Same input, 20 runs, different result", 500, different),
    only("V9", "Wrong Proven, two captures with one wrong label", mislabelled, "proven"),
    only("-", "Wrong Strongly supported, every part listed, 30% of tools tidy JSON", tidied, "strongly-supported"),
    zero("-", "Verdict raised by `chainComplete` or `receivedFidelity`", CASES.honest, raised),
    zero("-", "Wrong \"valid here\"", exact.length, exact.filter(({ outcome, right }) => outcome === "not-reproduced" && !right).length),
    zero("-", "Wrong part of the route, exact tools", listed.length, wrongPlace, `${wrongPlace}, and ${notVisible} with only a capture of another delivery in the same second`),
    zero("-", "Another promise broken, such as evidence in a result", all.length, all.filter((each) => each.broken.length > 0).length),
  ];

  const verdicts = Object.entries(facts).map(([kind, some]) => {
    const shares = [...VERDICTS, "not-reproduced", "cannot-check"].map((name) => [name, some.filter(({ outcome }) => outcome === name).length] as const);
    return `- ${kind}: ${shares.flatMap(([name, count]) => (count > 0 ? [`${name} ${percent(count, some.length)}`] : [])).join(", ")}`;
  });
  process.stdout.write([
    "| ID | Measure | Cases | Result | Threshold | |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.id} | ${row.measure} | ${written(row.cases)} | ${row.result} | ${row.threshold} | ${row.passed === null ? "Measured" : row.passed ? "Pass" : "**Missed**"} |`),
    "",
    "Verdicts reached:",
    ...verdicts,
    ...examples.slice(0, 10),
    "",
    `${written(all.reduce((sum, { asked }) => sum + asked, 0))} byte strings checked, seed ${SEED}, ${Math.round((performance.now() - started) / 1000)} seconds in ${threads.length} threads.`,
    "",
  ].join("\n"));
  if (rows.some(({ passed }) => passed === false)) process.exitCode = 1;
}

if (parentPort) {
  const port = parentPort;
  port.on("message", (share: Share) => void work(share).then((results) => {
    port.postMessage(results);
  }));
} else {
  await measure();
}
