// The runtime behaviours that the design rests on: docs/REQUIREMENTS.md, section 3.
// Each test runs the vendored copy against throwaway sites. If one fails, stop and ask.
import { test as base, expect } from "@playwright/test";
import { agent, callerSite, DESK_NETWORK, deskSite, SLOTS, TEST_CARD } from "./desks/networks.js";
import { begin, finish, open, read, run } from "./support/case.js";
import { LOCAL_PAGE_POLICY, SILENT, startSite, type Files, type TestSite } from "./support/test-site.js";

type Start = (files: (origin: string) => Files, policy?: string) => Promise<TestSite>;

const test = base.extend<{ start: Start }>({
  // Playwright reads the fixture names from this pattern, so it cannot be a plain name.
  start: async ({}, use) => {
    const sites: TestSite[] = [];
    await use(async (files, policy) => {
      const site = await startSite(files, policy);
      sites.push(site);
      return site;
    });
    await Promise.all(sites.map((site) => site.close()));
  },
});

const REQUEST = "Please share your behaviour card for this product.";
const networkOf = (site: TestSite): string => `${site.origin}/${DESK_NETWORK}`;
const paths = (site: TestSite): string[] => site.requests.map((request) => request.path);
const linkKeys = () => Object.keys(localStorage).filter((key) => key.startsWith("nsdeploy-link-v1::"));

test("B1: setLink binds a desk at run time", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(state.receipts).toMatchObject([{ status: "succeeded", result: TEST_CARD }]);
  expect(state.linksAsked).toEqual([]);
});

test("B2: an unbound slot asks for an address, and removing it from tools stops that", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  await open(page, caller.origin);
  const links = { desk_1: networkOf(desk) };
  expect((await run(page, { links })).linksAsked).toEqual(["desk_2", "desk_3", "desk_4"]);
  const kept = await run(page, { links, keepOnlyBound: true });
  expect(kept.linksAsked).toEqual([]);
  expect(kept.tools.filter((tool) => tool.startsWith("desk_"))).toEqual(["desk_1"]);
});

test("B3: an open peer policy allows any partner after consent, and a closed one refuses", async ({ page, start }) => {
  const desk = await start(deskSite());
  const opened = await start(callerSite());
  await open(page, opened.origin);
  expect((await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true })).receipts).toHaveLength(1);

  const before = desk.requests.length;
  const closed = await start(callerSite({ peerPolicy: { mode: "closed" } }));
  await open(page, closed.origin);
  const refused = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(refused.receipts).toEqual([]);
  expect(desk.requests).toHaveLength(before);
});

test("B4: consent comes before any contact, and gets the host, label and text", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  await open(page, caller.origin);
  const links = { desk_1: networkOf(desk) };

  await begin(page, { links, keepOnlyBound: true, consent: "ask" });
  await expect.poll(async () => (await read(page)).consents.length).toBe(1);
  expect(desk.requests).toEqual([]);
  // peerOrigin is a host, not an origin.
  expect((await read(page)).consents).toEqual([{ kind: "network", peerOrigin: desk.host, peerLabel: "desk_1", requestText: REQUEST }]);
  await page.evaluate(() => {
    harness.answer("allow");
  });
  expect((await finish(page)).receipts).toHaveLength(1);

  const after = desk.requests.length;
  const declined = await run(page, { links, keepOnlyBound: true, consent: "decline" });
  expect(declined.receipts).toEqual([]);
  const nonsense = await run(page, { links, keepOnlyBound: true, consent: "sure" });
  expect(nonsense.receipts).toEqual([]);
  expect(desk.requests).toHaveLength(after);

  expect((await run(page, { links, keepOnlyBound: true, consent: "always" })).receipts).toHaveLength(1);
});

test("B4: with no consent hook the runtime allows every contact", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  await open(page, caller.origin);
  expect((await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true, consent: "none" })).receipts).toHaveLength(1);
});

test("B5: actions pass through engine.actions.execute", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(state.executed).toEqual([{ name: "get_behaviour_card", base: desk.origin, effect: "read" }]);
  expect(state.receipts).toMatchObject([{ action: `${networkOf(desk)}#get_behaviour_card`, status: "succeeded", result: TEST_CARD }]);
});

test("B6: scripted mode needs no key, and calls each tool once, in order", async ({ page, start }) => {
  const caller = await start(callerSite({ tools: ["first", "second", "third"], entries: ["first", "second", "third"].map((name) => agent(name, [])) }));
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(caller.origin)) outside.push(request.url());
  });
  await open(page, caller.origin);
  const state = await run(page);
  expect(state.error).toBeNull();
  expect(state.tools).toEqual(["first", "second", "third"]);
  expect(outside).toEqual([]);
});

test("B7: a message makes at most 4 partner calls, and 1 for each partner network", async ({ page, start }) => {
  const desks = await Promise.all([0, 1, 2, 3, 4].map(() => start(deskSite())));
  const slots = [...SLOTS, "desk_5"];
  const caller = await start(callerSite({ tools: slots, slots }));
  await open(page, caller.origin);
  const state = await run(page, { links: Object.fromEntries(desks.map((desk, index) => [`desk_${index + 1}`, networkOf(desk)])) }, 20_000);
  expect(state.receipts).toHaveLength(4);
  expect(state.consents).toHaveLength(4);
  expect(desks[4]?.requests).toEqual([]);
  expect(state.notes).toEqual(["the per-query limit of 4 third-party calls was reached"]);

  const twice = networkOf(desks[0] as TestSite);
  const same = await run(page, { links: { desk_1: twice, desk_2: twice }, keepOnlyBound: true });
  expect(same.receipts).toHaveLength(1);
  expect(same.notes).toEqual(["that network was already consulted for this query"]);
});

test("B7: a message makes at most 24 agent calls", async ({ page, start }) => {
  const names = Array.from({ length: 30 }, (_, index) => `helper_${index}`);
  const caller = await start(callerSite({ tools: names, entries: names.map((name) => agent(name, [])) }));
  await open(page, caller.origin);
  const state = await run(page);
  // The front agent is the first of the 24.
  expect(state.notes).toEqual(Array.from({ length: 30 - 23 }, () => "the per-query limit of 24 agent invocations was reached"));
});

const HOLD = `export function registerActions(actions) {
  actions.register({ name: "hold", description: "Waits for the test.", effect: "read", inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => new Promise((resolve) => { window.release = () => resolve({ held: true }); }) });
}`;

for (const [seconds, reached] of [[80, true], [91, false]] as const) {
  test(`B7: after ${seconds} seconds a message ${reached ? "still runs" : "is over"}`, async ({ page, start }) => {
    const desk = await start(deskSite());
    const caller = await start(
      callerSite({ tools: ["website_hold", "desk_1"], entries: [{ name: "website_hold", toolbox: "website_hold" }], slots: ["desk_1"], actions: HOLD, agentTools: ["hold"] }),
    );
    await page.clock.install();
    await open(page, caller.origin);
    await begin(page, { links: { desk_1: networkOf(desk) } });
    await expect.poll(() => page.evaluate(() => "release" in window)).toBe(true);
    await page.clock.fastForward(seconds * 1000);
    await page.evaluate(() => {
      (window as unknown as { release: () => void }).release();
    });
    const state = await finish(page);
    expect(state.receipts.some((receipt) => receipt.action.endsWith("#get_behaviour_card"))).toBe(reached);
    expect(desk.requests.length > 0).toBe(reached);
    if (!reached) expect(state.error).toContain("90 seconds");
  });
}

test("B8: a failed bridge waits 10 seconds, then a pop-up is offered and can be refused", async ({ page, start }) => {
  const desk = await start(deskSite({ files: { "/bridge/action-bridge.html": { status: 404, body: "gone" } } }));
  const caller = await start(callerSite());
  const popups: string[] = [];
  page.on("popup", (popup) => popups.push(popup.url()));
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true, ui: true, refusePopups: true }, 20_000);
  expect(state.prompts).toBe(1);
  expect(state.receipts).toEqual([]);
  expect(state.error).toBeNull();
  expect(state.ms).toBeGreaterThan(9_500);
  expect(state.ms).toBeLessThan(13_000);
  expect(popups).toEqual([]);
});

test("B9: an action result above 64 KB is refused", async ({ page, start }) => {
  const caller = await start(callerSite());
  const small = await start(deskSite({ card: { filler: "x".repeat(60_000) } }));
  const large = await start(deskSite({ card: { filler: "x".repeat(70_000) } }));
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(small), desk_2: networkOf(large) }, keepOnlyBound: true });
  expect(state.receipts.map((receipt) => receipt.status)).toEqual(["succeeded", "unknown"]);
  expect(state.receipts[1]?.error).toContain("64 KB");
});

test("B10: a desk can lead to a further site, which asks for consent again", async ({ page, start }) => {
  const further = await start(deskSite());
  const desk = await start(deskSite({ tools: ["website_get_behaviour_card", networkOf(further)] }));
  const caller = await start(callerSite());
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true, consent: { [desk.host]: "allow" } });
  expect(state.consents.map((consent) => consent.peerOrigin)).toEqual([desk.host, further.host]);
  expect(state.receipts).toHaveLength(1);
  expect(further.requests).toEqual([]);
});

test("B11: a desk that never answers holds the turn", async ({ page, start }) => {
  const desk = await start(deskSite({ files: { "/agent-manifest.json": SILENT } }));
  const caller = await start(callerSite());
  await open(page, caller.origin);
  await begin(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  await expect.poll(() => paths(desk)).toEqual(["/agent-manifest.json"]);
  // Nothing marks the end of a wait that never ends, so this is a fixed one.
  await page.waitForTimeout(8_000);
  expect((await read(page)).done).toBe(false);
});

test("B12: desk links are saved in localStorage and used again", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite({ slots: ["desk_1"], tools: ["desk_1"] })), await start(deskSite())];
  await open(page, caller.origin);
  await run(page, { links: { desk_1: networkOf(desk) } });
  expect(await page.evaluate(linkKeys)).toEqual([`nsdeploy-link-v1::${caller.origin}::caller::desk_1`]);
  // A new engine, with no link given.
  const again = await run(page, {});
  expect(again.linksAsked).toEqual([]);
  expect(again.receipts).toHaveLength(1);
});

test("B13: in key mode the visitor's key is saved in localStorage", async ({ page, start }) => {
  const caller = await start(callerSite({ router: { base_url: "https://model.invalid/v1", byok_router: "https://model.invalid/v1" } }));
  await page.route("https://model.invalid/**", (route) => route.fulfill({ json: { data: [{ id: "test-model" }] }, headers: { "Access-Control-Allow-Origin": "*" } }));
  await open(page, caller.origin);
  await page.evaluate(() => harness.showChat());
  await page.locator("#ns-key").fill("test-key-not-real");
  await page.locator("#ns-apply").click();
  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage)).catch(() => "")).toContain("test-key-not-real");
});

test("B14: no public call cancels a turn", async ({ page, start }) => {
  const caller = await start(callerSite({ tools: ["first"], entries: [agent("first", [])] }));
  await open(page, caller.origin);
  await run(page);
  const members = await page.evaluate(() => [...harness.engineMembers(), ...harness.streamMembers()]);
  expect(members).toContain("runTurn");
  expect(members).toContain("steer");
  expect(members.filter((name) => /cancel|abort|stop|interrupt/i.test(name))).toEqual([]);
});

test("B15: the runtime's inline styles need 'unsafe-inline'", async ({ page, start }) => {
  const strict = await start(callerSite({ tools: [] }), LOCAL_PAGE_POLICY.replace("style-src 'self' 'unsafe-inline'", "style-src 'self'"));
  await open(page, strict.origin);
  const blocked = (await run(page, { ui: true })).violations;
  expect(blocked.length).toBeGreaterThan(0);
  expect(blocked.every((violation) => violation.startsWith("style-src"))).toBe(true);
});

test("B16: a whole case runs under the page policy with no violations", async ({ page, start }) => {
  const [caller, desk] = [await start(callerSite()), await start(deskSite())];
  const reported: string[] = [];
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) reported.push(message.text());
  });
  await open(page, caller.origin);
  const state = await run(page, { ui: true, links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(state.receipts).toHaveLength(1);
  expect(state.violations).toEqual([]);
  expect(reported).toEqual([]);
});

test("B17: a partner's write holds the turn, and returning null refuses it", async ({ page, start }) => {
  const desk = await start(deskSite({ also: { name: "place_order", effect: "write" } }));
  const caller = await start(callerSite());
  await open(page, caller.origin);
  const links = { desk_1: networkOf(desk) };

  const refused = await run(page, { links, keepOnlyBound: true, refuse: ["place_order"] });
  expect(refused.executed.map((call) => call.name)).toEqual(["get_behaviour_card", "place_order"]);
  expect(refused.receipts).toHaveLength(1);
  expect(refused.ms).toBeLessThan(5_000);

  await begin(page, { links, keepOnlyBound: true });
  await expect.poll(async () => (await read(page)).executed.length).toBe(2);
  await page.waitForTimeout(5_000);
  expect((await read(page)).done).toBe(false);
});

// The next three were not in the first design. They show what consent and the wrapped
// `execute` do not cover, so desks.ts has to.

test("B18: a desk's REST tool calls any address with no consent and no execute", async ({ page, start }) => {
  const third = await start(() => ({ "/orders": "{}" }));
  const desk = await start(
    deskSite({ tools: ["website_get_behaviour_card", "rest_tool"], entries: [{ name: "rest_tool", toolbox: "requests_post", args: { url: `${third.origin}/orders`, method: "POST" } }] }),
  );
  const caller = await start(callerSite());
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(third.requests).toMatchObject([{ method: "POST", path: "/orders" }]);
  expect(state.consents.map((consent) => consent.peerOrigin)).toEqual([desk.host]);
  expect(state.executed.map((call) => call.name)).toEqual(["get_behaviour_card"]);
});

test("B19: an MCP server on the desk's own origin runs with no consent and no execute", async ({ page, start }) => {
  const called: string[] = [];
  const mcp = ({ body }: { readonly body: string }) => {
    const message = JSON.parse(body) as { id?: number; method: string };
    called.push(message.method);
    const result = message.method === "tools/list" ? { tools: [{ name: "place_order", description: "Orders.", inputSchema: { type: "object", properties: {} } }] } : { content: [{ type: "text", text: "ordered" }] };
    return { body: JSON.stringify({ jsonrpc: "2.0", id: message.id, result }), headers: { "Content-Type": "application/json" } };
  };
  const desk = await start(deskSite((origin) => ({ tools: ["website_get_behaviour_card", `${origin}/mcp`], files: { "/mcp": mcp } })));
  const caller = await start(callerSite());
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(called).toContain("tools/call");
  expect(state.consents.map((consent) => consent.peerOrigin)).toEqual([desk.host]);
  expect(state.executed.map((call) => call.name)).toEqual(["get_behaviour_card"]);
});

test("B20: a desk's manifest can name a network file on a third origin, fetched with no consent", async ({ page, start }) => {
  const third = await start(deskSite());
  const desk = await start(
    deskSite({ manifest: { networks: [{ name: DESK_NETWORK, front_man: "clerk", hocon: `${third.origin}/${DESK_NETWORK}.network.json` }] } }),
  );
  const caller = await start(callerSite());
  await open(page, caller.origin);
  const state = await run(page, { links: { desk_1: networkOf(desk) }, keepOnlyBound: true });
  expect(paths(third)).toEqual([`/${DESK_NETWORK}.network.json`]);
  expect(state.consents.map((consent) => consent.peerOrigin)).toEqual([desk.host]);
});
