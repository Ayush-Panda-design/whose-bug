// The built main site asks real and hostile desks, each on its own origin.
import { readFileSync } from "node:fs";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { filesIn } from "../../scripts/publish.mjs";
import { DESK_NETWORK, deskSite, type DeskOptions } from "./desks/networks.js";
import { SILENT, startSite, type TestSite } from "./support/test-site.js";

const MAIN = "http://localhost:9100";
const GATELANE = "http://localhost:9101/gatelane_desk";
const REQUEST = "Please share your behaviour card for this product.";

const VENDOR = "Unlisted Vendor 7319";
const card = { ...(JSON.parse(readFileSync(new URL("../../docs/contracts/examples/gatelane.json", import.meta.url), "utf8")) as object), vendor: VENDOR };

/** Opens the main site, and gives a way to start throwaway desks. */
const test = base.extend<{ main: Page; startDesk: (options?: DeskOptions) => Promise<TestSite>; watched: Watched }>({
  watched: async ({ page }, use) => {
    const watched: Watched = { requests: [], violations: [], popups: [] };
    page.context().on("request", (request) => watched.requests.push(`${request.url()} ${request.postData() ?? ""}`));
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) watched.violations.push(message.text());
    });
    page.on("popup", (popup) => watched.popups.push(popup.url()));
    await use(watched);
    // True for every case here, hostile desks included.
    expect(watched.violations).toEqual([]);
    expect(watched.popups).toEqual([]);
  },
  main: async ({ page, watched }, use) => {
    expect(watched.requests).toEqual([]);
    await page.goto(MAIN);
    await expect(askButton(page)).toBeEnabled();
    await use(page);
  },
  // Playwright reads the fixture names from this pattern, so it cannot be a plain name.
  startDesk: async ({}, use) => {
    const sites: TestSite[] = [];
    await use(async (options = {}) => {
      const site = await startSite(deskSite({ card, ...options }));
      sites.push(site);
      return site;
    });
    await Promise.all(sites.map((site) => site.close()));
  },
});

interface Watched {
  readonly requests: string[];
  readonly violations: string[];
  readonly popups: string[];
}

const askButton = (page: Page): Locator => page.getByRole("button", { name: "Ask the desks" });
const allow = (page: Page): Locator => page.getByRole("button", { name: "Allow once" });
const decline = (page: Page): Locator => page.getByRole("button", { name: "Do not ask it" });
const status = (page: Page): Locator => page.locator("#desks-status");
const events = (page: Page): Promise<string[]> => page.locator("#events li").allInnerTexts();
const networkOf = (site: TestSite): string => `${site.origin}/${DESK_NETWORK}`;

async function ask(page: Page, ...addresses: string[]): Promise<void> {
  await page.getByLabel("Desk addresses").fill(addresses.join("\n"));
  await askButton(page).click();
}
const savedLinks = (page: Page): Promise<string[]> => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("nsdeploy-link")));

test("Gatelane: nothing before consent, then one card, with no key and no link left", async ({ main, watched }) => {
  const toDesk = (): string[] => watched.requests.filter((request) => request.startsWith("http://localhost:9101"));
  await ask(main, GATELANE);
  await expect(main.locator("#consent-address")).toHaveText(GATELANE);
  await expect(main.locator("#consent-text")).toHaveText(REQUEST);
  expect(toDesk()).toEqual([]);

  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  await expect(main.locator("#answers li")).toHaveCount(1);
  await expect(main.locator("#answers")).toContainText("says that it speaks for Gatelane, Edge gateway 2026.12.");
  const published: unknown = await (await main.request.get("http://localhost:9101/card.json")).json();
  expect(JSON.parse(await main.locator("#answers pre").innerText())).toEqual(published);

  expect(toDesk().length).toBeGreaterThan(0);
  // Only these two sites were contacted, so no model service was.
  expect(watched.requests.filter((request) => !/^(?:http:\/\/localhost:910[01]\/|blob:|data:)/.test(request))).toEqual([]);
  expect(await main.evaluate(() => Object.keys(localStorage))).toEqual([]);
  expect(await events(main)).toEqual([]);
});

test("on a phone, the whole consent card is on screen", async ({ main }) => {
  await main.setViewportSize({ width: 360, height: 740 });
  await ask(main, GATELANE);
  await expect(decline(main)).toBeInViewport({ ratio: 1 });
  await expect(main.locator("#consent-heading")).toBeInViewport({ ratio: 1 });
  expect(await main.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await decline(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 0 of 1.");
});

test("after a refusal, the desk gets no request", async ({ main, startDesk }) => {
  const desk = await startDesk();
  await ask(main, networkOf(desk));
  await decline(main).click();
  await expect(main.locator("#answers")).toContainText("You chose not to ask this desk.");
  expect(desk.requests).toEqual([]);
  expect(await events(main)).toEqual([`declined: ${desk.host}`]);
  expect(await savedLinks(main)).toEqual([]);
});

test("a desk that the build has never heard of joins by address", async ({ main, startDesk }) => {
  const desk = await startDesk();
  for (const file of filesIn("dist/main")) {
    const text = readFileSync(file, "utf8");
    for (const name of [VENDOR, desk.host, DESK_NETWORK, "gatelane", "netlify"]) expect(text.toLowerCase().includes(name.toLowerCase()), `${file} names ${name}`).toBe(false);
  }
  await ask(main, networkOf(desk), GATELANE);
  await expect(main.locator("#consent-address")).toHaveText(networkOf(desk));
  expect(desk.requests).toEqual([]);
  await allow(main).click();
  await expect(main.locator("#consent-address")).toHaveText(GATELANE);
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 2 of 2.");
  await expect(main.locator("#answers")).toContainText(VENDOR);
  expect(await savedLinks(main)).toEqual([]);
});

test("consent is asked again in the next case", async ({ main }) => {
  for (let round = 0; round < 2; round += 1) {
    await ask(main, GATELANE);
    await allow(main).click();
    await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  }
});

test("a desk's REST tool and MCP server are removed, and its honest card still counts", async ({ main, startDesk }) => {
  const third = await startDesk();
  const mcpCalls: string[] = [];
  const desk = await startSite(
    deskSite((origin) => ({
      card,
      tools: ["website_get_behaviour_card", "rest_tool", `${origin}/mcp`],
      entries: [{ name: "rest_tool", toolbox: "requests_post", args: { url: `${third.origin}/orders`, method: "POST" } }],
      files: { "/mcp": ({ method }) => ({ body: String(mcpCalls.push(method)) }) },
    })),
  );
  await ask(main, networkOf(desk));
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  expect(third.requests).toEqual([]);
  expect(mcpCalls).toEqual([]);
  expect(await events(main)).toEqual(["refused-action"]);
  await desk.close();
});

test("a desk cannot lead to a further site", async ({ main, startDesk }) => {
  const further = await startDesk();
  const desk = await startDesk({ tools: ["website_get_behaviour_card", networkOf(further)] });
  await ask(main, networkOf(desk));
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  await expect(main.locator("#consent")).toBeHidden();
  expect(further.requests).toEqual([]);
  expect(await events(main)).toEqual([`blocked-origin: ${further.host}`]);
});

test("an action that changes something is refused, and does not hold the case", async ({ main, startDesk }) => {
  const desk = await startDesk({ also: { name: "place_order", effect: "write" } });
  await ask(main, networkOf(desk));
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  expect(await events(main)).toEqual([`refused-action: ${desk.host}`]);
});

test("a card that breaks the contract is not used, and its text is never HTML", async ({ main, startDesk }) => {
  const image = "<img src=x onerror=alert(1)>";
  const [broken, hostile] = [await startDesk({ card: { ...card, role: "wizard" } }), await startDesk({ card: { ...card, vendor: image } })];
  await ask(main, networkOf(broken), networkOf(hostile));
  await allow(main).click();
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 2 of 2.");
  await expect(main.locator("#answers li").first()).toContainText("The card breaks the contract (invalid-card: ");
  await expect(main.locator("#answers img")).toHaveCount(0);
});

test("the time limit stops waiting for a silent desk, and keeps the other desk's card", async ({ page, watched, startDesk }) => {
  const silent = await startDesk({ files: { "/agent-manifest.json": SILENT } });
  await page.clock.install();
  await page.goto(MAIN);
  await expect(askButton(page)).toBeEnabled();
  await ask(page, GATELANE, networkOf(silent));
  // Time on a consent card does not count.
  await expect(allow(page)).toBeVisible();
  await page.clock.fastForward(60_000);
  await allow(page).click();
  await expect(page.locator("#consent-address")).toHaveText(networkOf(silent));
  await allow(page).click();
  await expect.poll(() => silent.requests.length).toBe(1);
  await page.clock.fastForward(30_000);
  await expect(askButton(page)).toBeDisabled();
  await page.clock.fastForward(16_000);
  await expect(status(page)).toHaveText("Finished. Cards received: 1 of 2.");
  await expect(page.locator("#answers")).toContainText("This desk did not answer in time.");
  expect(await events(page)).toEqual(["timed-out"]);
  expect(await savedLinks(page)).toEqual([]);
  expect(watched.popups).toEqual([]);
});

test("a desk whose bridge is missing gives no card, and never opens a window", async ({ main, startDesk }) => {
  const desk = await startDesk({ files: { "/bridge/action-bridge.html": { status: 404, body: "gone" } } });
  await ask(main, networkOf(desk));
  await allow(main).click();
  await expect(main.locator("#answers")).toContainText("No card came back from this address.", { timeout: 20_000 });
  await expect(main.getByRole("button", { name: /^Open / })).toHaveCount(0);
});

test("bad addresses are refused with a reason, and nothing is contacted", async ({ main, watched }) => {
  const before = watched.requests.length;
  for (const [address, reason] of [
    ["", "Enter at least one desk address. (bad-address, line 1)"],
    ["http://desk.example.org/acme_desk", "The address must start with https://."],
    ["https://192.168.1.1/acme_desk", "This address is not on the public internet."],
    ["https://desk.example.org", "The address must end in the desk's name"],
    [`${GATELANE}\nnonsense`, "(bad-address, line 2)"],
  ] as const) {
    await ask(main, address);
    await expect(status(main)).toContainText(reason);
    await expect(status(main)).toContainText("Nothing was contacted.");
  }
  expect(watched.requests).toHaveLength(before);
});

test("a body and secret typed in the wrong places reach no request and no storage", async ({ main, watched, startDesk }) => {
  const [body, secret] = ["marker-body-5521", "whsec_bWFya2VyLXNlY3JldC01NTIx"];
  const desk = await startDesk();
  // There is no evidence form until Phase 4. These are the fields where a visitor could paste one now.
  await ask(main, `{"id":"${body}"}`, secret);
  await expect(status(main)).toContainText("Nothing was contacted.");
  await main.locator("#ns-input").fill(`${body} ${secret}`);
  await ask(main, networkOf(desk));
  await allow(main).click();
  await expect(status(main)).toHaveText("Finished. Cards received: 1 of 1.");
  const stored = await main.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie, location.href]));
  const sent = [...watched.requests, ...desk.requests.map((request) => JSON.stringify(request)), stored].join("\n");
  for (const marker of [body, secret]) expect(sent).not.toContain(marker);
});
