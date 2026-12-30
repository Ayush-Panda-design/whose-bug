// The browser policies in docs/SECURITY_MODEL.md, section 4, as the browser enforces them.
import { expect, test } from "@playwright/test";
import { documentedPolicies, forLocalSites } from "../../scripts/policies.mjs";
import { startSite } from "./support/test-site.js";

const MAIN = "http://localhost:9100";
const DESK = "http://localhost:9101";

test("each kind of page sends its documented policy", async ({ request }) => {
  const policies = documentedPolicies();
  for (const [address, policy] of [
    [`${MAIN}/`, policies.mainPage],
    [`${MAIN}/no-such-page`, policies.mainPage],
    [`${MAIN}/vault/worker.js`, policies.vaultWorker],
    [`${MAIN}/bridge/action-bridge.html`, policies.bridge],
    [`${MAIN}/runtime/sandbox-worker.js`, policies.sandboxWorker],
    [`${DESK}/`, policies.deskPage],
    [`${DESK}/docs.html`, policies.deskPage],
    [`${DESK}/bridge/action-bridge.html`, policies.bridge],
  ] as const) {
    expect((await request.get(address)).headers()["content-security-policy"], address).toBe(forLocalSites(policy));
  }
});

test("the vault worker answers a ping, and cannot use the network", async ({ page }) => {
  // Chrome also reports a request that it then blocks, so only finished ones count here. The
  // other site's own log is the stronger evidence.
  const finished: string[] = [];
  const third = await startSite(() => ({ "/": "reached" }));
  await page.goto(MAIN);
  // Ready means that the page has loaded all its own files, so later requests are the worker's.
  await expect(page.getByRole("button", { name: "Ask the desks" })).toBeEnabled();
  const started = page.waitForEvent("worker", (worker) => worker.url().endsWith("/vault/worker.js"));
  const replies = page.evaluate(async () => {
    const worker = new Worker("/vault/worker.js", { type: "module" });
    Object.assign(globalThis, { probe: worker });
    const ask = (message: unknown) =>
      new Promise((resolve) => {
        worker.onmessage = ({ data }: MessageEvent<unknown>) => { resolve(data); };
        worker.postMessage(message);
      });
    return [await ask({ id: 1, type: "ping" }), await ask({ id: 2, type: "load" })];
  });
  expect(await replies).toEqual([{ id: 1, ok: true, value: null }, { id: 2, ok: false, code: "unknown-message" }]);

  const worker = await started;
  page.context().on("requestfinished", (request) => finished.push(request.url()));
  const tries = await worker.evaluate(async (addresses) => {
    const results: string[] = [];
    for (const address of addresses) {
      results.push(await fetch(address, { mode: "no-cors" }).then(() => "reached", () => "refused"));
      results.push(
        await new Promise<string>((resolve) => {
          const request = new XMLHttpRequest();
          request.onload = () => { resolve("reached"); };
          request.onerror = () => { resolve("refused"); };
          try {
            request.open("GET", address);
            request.send();
          } catch {
            resolve("refused");
          }
        }),
      );
      results.push(
        await new Promise<string>((resolve) => {
          try {
            const socket = new WebSocket(address.replace(/^http/, "ws"));
            socket.onopen = () => { resolve("reached"); };
            socket.onerror = () => { resolve("refused"); };
          } catch {
            resolve("refused");
          }
        }),
      );
      results.push(await import(`${address}data.js`).then(() => "reached", () => "refused"));
    }
    return results;
  }, [`${third.origin}/`]);
  const own = await worker.evaluate((address) => fetch(address).then(() => "reached", () => "refused"), `${MAIN}/links.json`);
  expect(tries).toEqual(["refused", "refused", "refused", "refused"]);
  expect(own).toBe("refused");
  expect(third.requests).toEqual([]);
  expect(finished).toEqual([]);
  await third.close();
});

test("the same requests succeed from the page, so the test above can tell", async ({ page }) => {
  const third = await startSite(() => ({ "/": "reached" }));
  await page.goto(MAIN);
  expect(await page.evaluate((address) => fetch(address).then((response) => response.text()), `${third.origin}/`)).toBe("reached");
  expect(third.requests).toHaveLength(1);
  await third.close();
});

test("another site cannot frame the main page, and can frame a bridge", async ({ page }) => {
  const framing = await startSite(
    () => ({ "/": `<!doctype html><title>Framing</title><iframe name="page" src="${MAIN}/"></iframe><iframe name="bridge" src="${DESK}/bridge/action-bridge.html"></iframe>` }),
    "default-src 'none'; frame-src http://localhost:*",
  );
  await page.goto(framing.origin);
  await expect.poll(() => page.frame("page")?.url()).toBe("chrome-error://chromewebdata/");
  // Cloudflare Pages redirects to the short address. A refused frame would show chrome-error.
  await expect.poll(() => page.frame("bridge")?.url()).toBe(`${DESK}/bridge/action-bridge`);
  await framing.close();
});
