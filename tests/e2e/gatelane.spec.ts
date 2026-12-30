// The desk's own pages, as built and served with their real headers.
import { expect, test } from "@playwright/test";

const DESK = "http://localhost:9101";

test("the card on the page is the published card", async ({ page, request }) => {
  await page.goto(DESK);
  const published: unknown = await (await request.get(`${DESK}/card.json`)).json();
  await expect(page.locator("#card")).toContainText('"card": "behaviour-card/0.1"');
  expect(JSON.parse(await page.locator("#card").innerText())).toEqual(published);
  await expect(page.locator("#assistant-status")).toContainText("needs your own AI model key");
});

test("the documentation page is styled at each of its addresses", async ({ page }) => {
  for (const address of ["/docs.html", "/docs"]) {
    await page.goto(`${DESK}${address}#bodies`);
    await expect(page.locator("#bodies")).toBeInViewport();
    expect(await page.evaluate(() => document.styleSheets.length)).toBe(1);
  }
});
