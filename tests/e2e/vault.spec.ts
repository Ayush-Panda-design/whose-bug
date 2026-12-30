// The vault worker and its client, on the published site, in a real browser.
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import type { BehaviourCard, CaseResult, LoadRequest, RunRequest, Statement } from "@whose-bug/contracts";
import type { Vault } from "../../sites/main/src/vault/client.js";

const MAIN = "http://localhost:9100";
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const ID = "msg_p5jXN8AQM9LWM0D4loKWxJek";
const TIMESTAMP = "1614265330";
const SIGNED = '{"id":"evt_1","name":"Zoë MARKERBODY","amount":12.50}';
const RECEIVED = String.raw`{"id": "evt_1", "name": "Zo\u00eb MARKERBODY", "amount": 12.50}`;

const card = (name: string): BehaviourCard => JSON.parse(readFileSync(new URL(`../../docs/contracts/examples/${name}.json`, import.meta.url), "utf8")) as BehaviourCard;
const stated = (each: BehaviourCard): Statement => ({ status: "stated", component: each.vendor, deskOrigin: "https://desk.example", cardDigest: "0".repeat(64), readAt: 0, card: each });

const headersFor = (body: string): [string, string][] => [
  ["webhook-id", ID],
  ["webhook-timestamp", TIMESTAMP],
  ["webhook-signature", `v1,${createHmac("sha256", Buffer.from(SECRET.slice(6), "base64")).update(`${ID}.${TIMESTAMP}.${body}`).digest("base64")}`],
];

/** Like a load request, with text in place of bytes, because only plain values can go into a page. */
interface Evidence {
  readonly received: string;
  readonly senderCopy: string | null;
  readonly headers: [string, string][];
  readonly secrets: string[];
  readonly captures: { component: string; side: "entry" | "exit"; text: string }[];
}
const incident: Evidence = { received: RECEIVED, senderCopy: SIGNED, headers: headersFor(SIGNED), secrets: [SECRET], captures: [] };
const question: RunRequest = {
  caseId: "case",
  statements: [stated(card("paylark")), stated(card("gatelane"))],
  settings: [{ component: "Gatelane", name: "body_logging", value: "on" }],
  chainComplete: "yes",
  toleranceSeconds: 300,
  applicationUses: null,
};

interface Lab {
  readonly vault: Vault;
  /** Every message that any worker sent to the page, as text. */
  readonly sent: string[];
  load(evidence: Evidence): ReturnType<Vault["load"]>;
}
declare global {
  var lab: Lab;
}

/** Opens the site, and puts the real client on the page, with a record of all that the worker posts. */
async function openLab(page: Page): Promise<void> {
  await page.goto(MAIN);
  await page.evaluate(async ({ id, timestamp }) => {
    const sent: string[] = [];
    const Original = globalThis.Worker;
    globalThis.Worker = class extends Original {
      constructor(address: string | URL, options?: WorkerOptions) {
        super(address, options);
        this.addEventListener("message", ({ data }: MessageEvent<unknown>) => sent.push(JSON.stringify(data)));
      }
    };
    const client = "/vault/client.js";
    const { createVault } = (await import(client)) as { createVault: () => Vault };
    const vault = createVault();
    const bytes = (text: string) => new TextEncoder().encode(text);
    globalThis.lab = {
      vault,
      sent,
      load: ({ received, senderCopy, headers, secrets, captures }) => {
        const request: LoadRequest = {
          caseId: "case", received: bytes(received), receivedFidelity: "raw", receivedAt: null, headers, secrets,
          senderCopy: senderCopy === null ? null : bytes(senderCopy),
          captures: captures.map(({ component, side, text }) => ({ component, side, bytes: bytes(text), tool: "tap", deliveryId: id, timestamp })),
        };
        return vault.load(request);
      },
    };
  }, { id: ID, timestamp: TIMESTAMP });
}

const load = (page: Page, evidence: Evidence) => page.evaluate((each) => lab.load(each), evidence);
const run = (page: Page, request = question) => page.evaluate((each) => lab.vault.run(each), request);
async function verdict(page: Page, evidence: Evidence, request = question): Promise<string> {
  expect((await load(page, evidence)).ok).toBe(true);
  const answer = await run(page, request);
  if (!answer.ok) return answer.code;
  const { state, verdict: name, kind, component, nextStep }: CaseResult = answer.value;
  return [state === "verdict" ? name : state, kind, component, nextStep?.code].filter(Boolean).join(" ");
}

test.beforeEach(async ({ page }) => {
  await openLab(page);
});

test("the four samples of the blueprint give their verdicts", async ({ page }) => {
  const entry = { component: "Gatelane", side: "entry", text: SIGNED } as const;
  const exit = { component: "Gatelane", side: "exit", text: RECEIVED } as const;
  expect(await verdict(page, incident)).toBe("ambiguous entry-capture");
  expect(await verdict(page, { ...incident, captures: [entry] })).toBe("strongly-supported Gatelane exit-capture");
  expect(await verdict(page, { ...incident, captures: [entry, exit] })).toBe("proven component Gatelane");
  const sorted = { ...incident, received: '{"a":2,"b":1}', senderCopy: null, headers: headersFor('{"b":1,"a":2}') };
  expect(await verdict(page, sorted)).toBe("not-proven sender-log");
  expect(await verdict(page, { ...incident, received: SIGNED })).toBe("not-reproduced");
});

test("nothing that the vault sends holds the secret or the body", async ({ page }) => {
  const captures = [{ component: "Gatelane", side: "entry", text: SIGNED } as const];
  const answer = await load(page, { ...incident, captures });
  expect(answer).toEqual({
    ok: true,
    value: {
      lengths: { received: RECEIVED.length, senderCopy: Buffer.byteLength(SIGNED), captures: [Buffer.byteLength(SIGNED)] },
      scheme: "standard-webhooks.v1",
      keyForms: ["standard-webhooks.v1/secret-1/decoded", "standard-webhooks.v1/secret-1/text"],
    },
  });
  expect((await run(page)).ok).toBe(true);
  // Requests that go wrong, some of them inside the engine.
  const broken = await page.evaluate(async (request) => {
    const asAny = lab.vault as unknown as Record<"load" | "run" | "window" | "scan", (each: unknown) => Promise<{ ok: boolean; code?: string }>>;
    const [first] = request.statements;
    const answers = [
      await asAny.run({ ...request, statements: [{ ...first, card: { behaviours: 1 } }] }),
      await asAny.run({ ...request, statements: [first, first] }),
      await asAny.run({ ...request, statements: [] }),
      await asAny.run({ ...request, caseId: "other" }),
      await asAny.window({ caseId: "case", body: "secret", start: 0, length: 1 }),
      await asAny.window({ caseId: "case", body: "received", start: 0, length: 4097 }),
      await asAny.window({ caseId: "case", body: "received", start: 1_000_000, length: 1 }),
      await asAny.window({ caseId: "other", body: "received", start: 0, length: 1 }),
      await asAny.scan({ text: 5 }),
      await asAny.scan({ text: "x".repeat(256 * 1024 + 1) }),
    ];
    return answers.map(({ ok, code }) => (ok ? "ok" : code));
  }, question);
  expect(broken).toEqual([
    "vault-failed", "bad-request", "bad-request", "unknown-case", "bad-request", "bad-request", "out-of-range", "unknown-case", "bad-request", "bad-request",
  ]);
  await page.evaluate((text) => lab.vault.scan({ text }), `Look: ${SECRET}`);

  const sent = (await page.evaluate(() => lab.sent)).join("\n");
  expect(sent).toContain("strongly-supported");
  const signature = headersFor(SIGNED)[2]?.[1] ?? "";
  for (const marker of [SECRET, SECRET.slice(6), SECRET.slice(10, 22), "MARKERBODY", "evt_1", ID, signature.slice(3)]) expect(sent).not.toContain(marker);
});

test("the evidence view gets a part of a body, and the signed one only once it is known", async ({ page }) => {
  const part = (body: "received" | "signed", start: number, length: number) =>
    page.evaluate(async (request) => {
      const answer = await lab.vault.window(request);
      return answer.ok ? new TextDecoder().decode(answer.value) : answer.code;
    }, { caseId: "case", body, start, length });
  await load(page, incident);
  expect(await part("received", 1, 5)).toBe('"id":');
  expect(await part("received", RECEIVED.length - 2, 4096)).toBe("0}");
  expect(await part("signed", 0, 4096)).toBe("out-of-range");
  await run(page);
  expect(await part("signed", 0, 4096)).toBe(SIGNED);
  // A body that cannot be recovered is never shown, not even as a guess.
  await load(page, { ...incident, received: '{"a":2,"b":1}', senderCopy: '{"b":1, "a":3}', headers: headersFor('{"b":1,"a":2}') });
  await run(page);
  expect(await part("signed", 0, 4096)).toBe("out-of-range");
});

test("the scan finds planted evidence, and forgets it after clear", async ({ page }) => {
  const captures = [{ component: "Gatelane", side: "exit", text: "only in this capture" } as const];
  await load(page, { ...incident, captures });
  const found = (text: string) => page.evaluate(async (each) => lab.vault.scan({ text: each }), text);
  const yes = { ok: true, value: { found: true } };
  const no = { ok: true, value: { found: false } };
  for (const planted of ["name MARKERBODY\", ok".replace("name", "Zo\\u00eb"), SECRET.slice(8, 20), ID.slice(0, 12), "I saw only in this capture."]) expect(await found(planted), planted).toEqual(yes);
  expect(await found("Please share your behaviour card for this product.")).toEqual(no);
  await page.evaluate(() => { lab.vault.clear(); });
  expect(await found(SECRET)).toEqual(no);
});

test("the evidence moves into the vault, and leaves the page's copy empty", async ({ page }) => {
  const lengths = await page.evaluate(async ({ headers }) => {
    const received = new TextEncoder().encode("abc");
    // The same array twice must not be an error.
    const answer = await lab.vault.load({ caseId: "c", received, receivedFidelity: "raw", receivedAt: null, headers, secrets: ["s"], senderCopy: received, captures: [] });
    return [answer.ok && answer.value.lengths.received, received.length];
  }, incident);
  expect(lengths).toEqual([3, 0]);
});

test("a key cannot be exported, in the worker's own script world", async ({ page }) => {
  const started = page.waitForEvent("worker", (worker) => worker.url().endsWith("/vault/worker.js"));
  await load(page, incident);
  const worker = await started;
  const tries = await worker.evaluate(async (secret) => {
    const engine = "/lib/engine/index.js";
    const { importKeys } = (await import(engine)) as { importKeys: (secrets: string[]) => Promise<{ key: CryptoKey }[]> };
    const formats = ["raw", "jwk"] as const;
    const keys = await importKeys([secret]);
    return Promise.all(keys.flatMap(({ key }) => formats.map((format) => crypto.subtle.exportKey(format, key).then(() => "exported", (error: unknown) => (error as Error).name))));
  }, SECRET);
  expect(tries).toEqual(Array(4).fill("InvalidAccessError"));
});

/** 256 KB of JSON that no documented change explains, so that every test has to run. */
function largeBody(change: string): string {
  const items: string[] = [];
  let length = 60;
  for (let index = 0; length < 256 * 1024 - 200; index += 1) {
    const item = `{"b":${index},"a":"Zoë / line ${index} of some ordinary text","z":null}`;
    items.push(item);
    length += Buffer.byteLength(item) + 1;
  }
  return `{"kind":"${change}","items":[${items.join(",")}]}`;
}
const everyRewrite = ["json.compact", "json.spaced", "json.spaced-ascii", "json.js-roundtrip", "json.sorted-keys", "json.drop-nulls", "text.add-trailing-newline", "text.strip-trailing-newline", "text.crlf-to-lf", "text.strip-bom"];
const thorough: RunRequest = {
  ...question,
  statements: ["A", "B", "C", "D", "E", "F"].map((name) => stated({
    ...card("gatelane"), vendor: name,
    behaviours: everyRewrite.map((rewrite) => ({ id: rewrite.replace(/\W/g, "-"), summary: "x", when: "always", rewrite, source: { url: "https://desk.example/", quote: "x" } })),
  })),
};

test("a 256 KB body finishes within 5 seconds, and the page still responds", async ({ page }) => {
  for (const senderCopy of [largeBody("signed"), null]) {
    await load(page, { ...incident, received: largeBody("changed"), senderCopy, headers: headersFor(largeBody("signed")) });
    const { ms, longestGap, state, reasons } = await page.evaluate(async (request) => {
      let last = performance.now();
      let gap = 0;
      const ticks = setInterval(() => {
        gap = Math.max(gap, performance.now() - last);
        last = performance.now();
      }, 10);
      const started = performance.now();
      const answer = await lab.vault.run(request);
      clearInterval(ticks);
      return { ms: performance.now() - started, longestGap: gap, state: answer.ok ? answer.value.state : answer.code, reasons: answer.ok ? answer.value.reasons : [] };
    }, thorough);
    process.stdout.write(`256 KB, ${senderCopy ? "signed bytes known" : "signed bytes unknown"}: ${Math.round(ms)} ms, longest gap on the page ${Math.round(longestGap)} ms\n`);
    expect([state, reasons]).toEqual(["verdict", senderCopy ? ["no-rewrite-fits"] : ["signed-bytes-unknown"]]);
    expect(ms).toBeLessThan(5000);
    expect(longestGap).toBeLessThan(500);
  }
});

test("clear during a run answers at once, and the next case works", async ({ page }) => {
  await load(page, { ...incident, received: largeBody("changed"), senderCopy: largeBody("signed"), headers: headersFor(largeBody("signed")) });
  const { answers, ms } = await page.evaluate(async (request) => {
    const waiting = [lab.vault.run(request), lab.vault.scan({ text: "x" })];
    await new Promise((resolve) => setTimeout(resolve, 50));
    const started = performance.now();
    lab.vault.clear();
    return { answers: await Promise.all(waiting), ms: performance.now() - started };
  }, thorough);
  expect(answers).toEqual([{ ok: false, code: "cleared" }, { ok: false, code: "cleared" }]);
  expect(ms).toBeLessThan(200);
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await run(page)).toEqual({ ok: false, code: "unknown-case" });
  expect(await verdict(page, incident)).toBe("ambiguous entry-capture");
});

test("new evidence ends a run on the old evidence", async ({ page }) => {
  await load(page, { ...incident, received: largeBody("changed"), senderCopy: null, headers: headersFor(largeBody("signed")) });
  const [old, fresh] = await page.evaluate(async ({ request, evidence }) => {
    const first = lab.vault.run(request);
    const second = lab.load(evidence);
    return [await first, await second];
  }, { request: thorough, evidence: incident });
  expect(old).toEqual({ ok: false, code: "cleared" });
  expect(fresh.ok).toBe(true);
  expect(await run(page)).toMatchObject({ ok: true, value: { verdict: "ambiguous" } });
});

test("a scan does not wait for a run to end", async ({ page }) => {
  await load(page, { ...incident, received: largeBody("changed"), senderCopy: null, headers: headersFor(largeBody("signed")) });
  const order = await page.evaluate(async (request) => {
    const finished: string[] = [];
    await Promise.all([
      lab.vault.run(request).then(() => finished.push("run")),
      lab.vault.scan({ text: "Please share your behaviour card for this product." }).then(() => finished.push("scan")),
    ]);
    return finished;
  }, thorough);
  expect(order).toEqual(["scan", "run"]);
});

test("a worker that cannot start is an answer, not a wait", async ({ page }) => {
  await page.route("**/vault/worker.js", (route) => route.abort());
  expect(await load(page, incident)).toEqual({ ok: false, code: "vault-failed" });
});
