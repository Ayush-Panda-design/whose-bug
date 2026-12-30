/** Starts the page. */
import { boot } from "./runtime/index.js";
import { setActionWindowPrompt } from "./runtime/action-transport.js";

const siteBase = new URL("./", import.meta.url).href;

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  return found;
}

/**
 * The kit's chat panel. It asks no desks: the guard that must read a visitor's own words
 * before they leave arrives in Phase 4. Desks are asked from the form above it.
 */
async function startChat(): Promise<void> {
  const status = element("assistant-status");
  try {
    const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    const { network } = engine.top;
    const lead = network.getAgentSpec(network.findFrontMan());
    if (lead?.tools) lead.tools = lead.tools.filter((tool) => typeof tool !== "string" || !network.linkSlots.has(tool));
    engine.onConsent = () => Promise.resolve("decline");
    engine.onLinkRequired = () => Promise.resolve(null);
    status.textContent = engine.byokKey ? "The case lead is ready." : "The chat needs your own AI model key. Add it under AI model settings below. Everything else on this page works without one.";
  } catch {
    status.textContent = "The chat could not load (chat-failed). The rest of the page still works.";
  } finally {
    // boot() sets a prompt of its own, so this comes after it.
    setActionWindowPrompt(() => Promise.reject(new Error("This page never opens a desk's window.")));
  }
}

await startChat();
