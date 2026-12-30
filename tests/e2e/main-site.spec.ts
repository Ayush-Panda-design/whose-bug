// The main site's own page, as built and served with its real headers.
import { expect, test } from "@playwright/test";

const MAIN = "http://localhost:9100/";

test("the chat panel loads, and says that it needs a key", async ({ page }) => {
  await page.goto(MAIN);
  await expect(page.locator("#assistant-status")).toContainText("needs your own AI model key");
  await expect(page.locator("#ns-input")).toBeVisible();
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
