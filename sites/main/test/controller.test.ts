import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { CASE_REQUEST } from "../src/investigation/consent.js";
import { askDesks } from "../src/investigation/controller.js";
import type { CaseEngine } from "../src/investigation/controller.js";
import { CASE_MILLISECONDS } from "../src/investigation/limits.js";
import { desk, FakeStorage, fakeNetwork } from "./fakes.js";

const desks = [desk("a.example.org"), desk("b.example.org")];
const LINK = "nsdeploy-link-v1::x::whose_bug::desk_1";

/** Plays the runtime: for each desk, consent, then its session, then its card. */
function setUp({ turn, loadTop }: { turn?: (engine: CaseEngine) => Promise<void>; loadTop?: () => Promise<void> } = {}) {
  const storage = new FakeStorage();
  storage.setItem(LINK, "from an earlier tab");
  const order: string[] = [];
  const events: string[] = [];
  const network = fakeNetwork([{ name: "lead", tools: ["desk_1", "desk_2", "desk_3"] }], ["desk_1", "desk_2", "desk_3"]);
  const engine: CaseEngine = {
    onConsent: null,
    onLinkRequired: null,
    top: { network },
    actions: { execute: ([planned]) => Promise.resolve([{ action: `${planned?.entry.base ?? ""}/acme_desk#get_behaviour_card`, status: "succeeded", result: planned?.entry.base }]) },
    loadTop: () => {
      order.push(engine.onConsent ? "hook first" : "no hook");
      return loadTop?.() ?? Promise.resolve();
    },
    resolveRemote: () => Promise.resolve({ network: fakeNetwork([{ name: "clerk", tools: ["https://a.example.org/mcp"] }]) }),
    runTurn: async (text) => {
      assert.equal(text, CASE_REQUEST);
      assert.equal(storage.length, 0, "links from an earlier tab are gone");
      storage.setItem(LINK, "saved by the runtime");
      await (turn ?? askAll)(engine);
    },
  };
  const run = (askVisitor: (host: string) => Promise<boolean> = () => Promise.resolve(true)) =>
    askDesks({
      desks,
      createEngine: () => engine,
      ownOrigin: "https://main.example.org",
      storage,
      askVisitor: ({ host }) => askVisitor(host),
      onEvent: (code, host) => events.push(host === null ? code : `${code} ${host}`),
    });
  return { run, storage, order, events, engine, network };
}

async function askOne(engine: CaseEngine, index: number): Promise<void> {
  const { host, origin } = desk(index === 0 ? "a.example.org" : "b.example.org");
  if ((await engine.onConsent?.({ kind: "network", peerOrigin: host, requestText: CASE_REQUEST })) !== "allow") return;
  await engine.resolveRemote(origin);
  await engine.actions.execute([{ entry: { name: "get_behaviour_card", base: origin } }]);
}
const askAll = async (engine: CaseEngine): Promise<void> => {
  await askOne(engine, 0);
  await askOne(engine, 1);
};

test("each desk gets an answer: its card, or the visitor's refusal", async () => {
  const { run, storage, order, events, network } = setUp();
  const answers = await run((host) => Promise.resolve(host === "a.example.org"));
  assert.deepEqual(answers, [{ desk: desks[0], card: "https://a.example.org" }, { desk: desks[1], reason: "declined" }]);
  assert.deepEqual(order, ["hook first"]);
  assert.deepEqual([...network.links.keys()], ["desk_1", "desk_2"]);
  assert.equal(storage.length, 0);
  // The desk's MCP tool was removed before its agent ran.
  assert.deepEqual(events, ["refused-action", "declined b.example.org"]);
});

test("a turn that fails keeps the cards it had", async () => {
  const { run, events } = setUp({
    turn: async (engine) => {
      await askOne(engine, 0);
      throw new Error("the runtime failed");
    },
  });
  assert.deepEqual(await run(), [{ desk: desks[0], card: "https://a.example.org" }, { desk: desks[1], reason: "no-card" }]);
  assert.ok(events.includes("turn-failed"));
});

test("if our own network cannot load, the case fails and leaves no link", async () => {
  const { run, storage } = setUp({ loadTop: () => Promise.reject(new Error("offline")) });
  await assert.rejects(run(), /offline/);
  assert.equal(storage.length, 0);
});

test("the time limit does not count an open consent card, and a late turn changes nothing", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const clock = mock.method(performance, "now", () => now);
  const pass = async (milliseconds: number): Promise<void> => {
    now += milliseconds;
    mock.timers.tick(milliseconds);
    // Lets every waiting promise run.
    await new Promise((resolve) => { setImmediate(resolve); });
  };
  try {
    let answerVisitor: (value: boolean) => void = () => undefined;
    let wake: () => void = () => undefined;
    const { run, storage, events, engine } = setUp({
      turn: async (given) => {
        await askOne(given, 0);
        await new Promise<void>((resolve) => { wake = resolve; });
        storage.setItem(LINK, "saved late");
        await askOne(given, 1);
      },
    });
    let asked = 0;
    const running = run(() => new Promise((resolve) => {
      asked += 1;
      answerVisitor = resolve;
    }));
    await pass(0);
    await pass(10 * CASE_MILLISECONDS);
    answerVisitor(true);
    await pass(0);
    await pass(CASE_MILLISECONDS - 1);
    assert.ok(!events.includes("timed-out"));
    await pass(1);
    assert.deepEqual(await running, [{ desk: desks[0], card: "https://a.example.org" }, { desk: desks[1], reason: "timed-out" }]);

    wake();
    await pass(0);
    assert.equal(asked, 1, "the second desk never got a consent card");
    assert.ok(events.includes("case-closed b.example.org"));
    assert.equal(storage.length, 0, "the late link is gone too");
    assert.equal(await engine.actions.execute([{ entry: { name: "get_behaviour_card", base: "https://a.example.org" } }]), null);
  } finally {
    clock.mock.restore();
    mock.timers.reset();
  }
});
