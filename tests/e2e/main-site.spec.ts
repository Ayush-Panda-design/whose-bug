// The main site's own page, as built and served with its real headers.
import { expect, test } from "@playwright/test";

const MAIN = "http://localhost:9100/";

test("the chat panel loads, and says that it needs a key", async ({ page }) => {
  await page.goto(MAIN);
  await expect(page.locator("#assistant-status")).toContainText("needs your own AI model key");
  await expect(page.locator("#ns-input")).toBeVisible();
});

test("until the chat box is there, no other box can take a message meant for it", async ({ page }) => {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/agent-manifest.json", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(MAIN);
  await expect(page.getByLabel("Desk addresses")).toBeVisible();
  const ready = page.locator("textarea:enabled, input:enabled, [contenteditable]");
  await expect(page.locator("#ns-input")).toHaveCount(0);
  await expect(ready).toHaveCount(0);
  release();
  await expect(page.locator("#ns-input")).toBeEnabled();
  await expect(page.getByLabel("Desk addresses")).toBeEnabled();
});

test("without a key, the scripted network reads the case brief and asks for no link", async ({ page }) => {
  await page.goto(MAIN);
  const result = await page.evaluate(async () => {
    const runtime = "/runtime/index.js";
    const { Engine } = (await import(runtime)) as { Engine: new (options: object) => ScriptedEngine };
    const engine = new Engine({ originUrl: `${location.origin}/keyless` });
    let asked = 0;
    engine.onLinkRequired = () => {
      asked += 1;
      return Promise.resolve(null);
    };
    await engine.loadTop();
    const { network } = engine.top;
    const lead = network.getAgentSpec(network.findFrontMan());
    lead.tools = lead.tools.filter((tool) => !network.linkSlots.has(tool));
    const receipts: unknown[] = [];
    const execute = engine.actions.execute.bind(engine.actions);
    engine.actions.execute = async (...given) => {
      const done = await execute(...given);
      receipts.push(...done);
      return done;
    };
    await engine.runTurn("hello");
    return { asked, receipts };
  });
  expect(result.asked).toBe(0);
  expect(result.receipts).toMatchObject([{ status: "succeeded", result: { components: [{ role: "sender" }, { role: "gateway" }, { role: "other" }], description: "" } }]);
});

interface ScriptedEngine {
  onLinkRequired: () => Promise<null>;
  readonly top: { readonly network: { readonly linkSlots: ReadonlySet<string>; findFrontMan(): string; getAgentSpec(name: string): { tools: string[] } } };
  readonly actions: { execute: (...given: unknown[]) => Promise<unknown[]> };
  loadTop(): Promise<void>;
  runTurn(text: string): Promise<unknown>;
}
