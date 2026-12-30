/** Shows the published card, then starts the chat. */
import { boot } from "./runtime/index.js";
import { readCard } from "./site-actions.js";

const siteBase = new URL("./", import.meta.url).href;

function show(id: string, text: string): void {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  found.textContent = text;
}

async function showCard(): Promise<void> {
  try {
    show("card", JSON.stringify(await readCard(), null, 2));
  } catch {
    show("card", "The card could not be read (card-unavailable).");
  }
}

async function startChat(): Promise<void> {
  try {
    const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    show("assistant-status", engine.byokKey ? "The desk is ready." : "The chat needs your own AI model key. Add it under AI model settings below. The card above works without one.");
  } catch {
    show("assistant-status", "The chat could not load (chat-failed). The card above still works.");
  }
}

await Promise.all([showCard(), startChat()]);
