/** Starts the page: the form that asks desks, and the kit's chat panel. */
import { validateCard } from "@whose-bug/contracts";
import { askDesks } from "./investigation/controller.js";
import type { Answer, CaseEvent } from "./investigation/controller.js";
import { bindDesks, chooseDesks, forgetLinks } from "./investigation/desks.js";
import type { Desk, DeskProblem } from "./investigation/desks.js";
import { MAX_DESKS } from "./investigation/limits.js";
import { boot, Engine } from "./runtime/index.js";
import { setActionWindowPrompt } from "./runtime/action-transport.js";

const siteBase = new URL("./", import.meta.url).href;

function element<Type extends HTMLElement>(id: string, type: new () => Type): Type {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`The page has no #${id}`);
  return found;
}

/** Outside text goes in as text, never as HTML. */
function add<Name extends keyof HTMLElementTagNameMap>(parent: HTMLElement, name: Name, text: string): HTMLElementTagNameMap[Name] {
  const child = document.createElement(name);
  child.textContent = text;
  parent.append(child);
  return child;
}

const PROBLEMS: Readonly<Record<DeskProblem, string>> = {
  none: "Enter at least one desk address.",
  "too-many": `At most ${MAX_DESKS} desks can be asked in one case.`,
  "no-network": "The address must end in the desk's name, for example https://desk.example.org/acme_desk.",
  "same-site": "Two of these desks are on the same site. Ask one desk for each site.",
  unreadable: "This is not one complete web address.",
  "not-https": "The address must start with https://.",
  "user-info": "The address must not hold a user name or password.",
  port: "The address must not hold a port number.",
  "trailing-dot": "The site name must not end with a dot.",
  "single-label": "This site name exists only inside a private network.",
  "local-name": "This site name exists only inside a private network.",
  "not-public": "This address is not on the public internet.",
};

const REASONS: Readonly<Record<Extract<Answer, { reason: string }>["reason"], string>> = {
  declined: "You chose not to ask this desk.",
  "timed-out": "This desk did not answer in time.",
  "no-card": "No card came back from this address.",
};

/** Shows the full address and the exact text, and waits for one answer. */
function askVisitor(desk: Desk, text: string): Promise<boolean> {
  const card = element("consent", HTMLElement);
  element("consent-address", HTMLElement).textContent = desk.url;
  element("consent-text", HTMLElement).textContent = text;
  const allow = element("consent-allow", HTMLButtonElement);
  const decline = element("consent-decline", HTMLButtonElement);
  card.hidden = false;
  element("consent-heading", HTMLElement).focus();
  // On a phone, the buttons would otherwise stay below the edge of the screen.
  card.scrollIntoView({ block: "nearest" });
  return new Promise((resolve) => {
    const answer = (value: boolean) => () => {
      allow.onclick = null;
      decline.onclick = null;
      card.hidden = true;
      element("desks-status", HTMLElement).focus();
      resolve(value);
    };
    allow.onclick = answer(true);
    decline.onclick = answer(false);
  });
}

function showAnswer(list: HTMLElement, answer: Answer): void {
  const item = document.createElement("li");
  add(item, "h3", answer.desk.host);
  if ("reason" in answer) {
    add(item, "p", REASONS[answer.reason]);
  } else {
    const checked = validateCard(answer.card, { now: Date.now() });
    if (checked.ok) {
      // The site and the claim are side by side, because nothing proves that they belong together.
      add(item, "p", `This site says that it speaks for ${checked.card.vendor}, ${checked.card.product} ${checked.card.product_version}.`);
      add(item, "pre", JSON.stringify(checked.card, null, 2)).tabIndex = 0;
    } else {
      add(item, "p", `The card breaks the contract (invalid-card: ${checked.code}). It is not used.`);
    }
  }
  list.append(item);
}

async function runCase(): Promise<void> {
  const status = element("desks-status", HTMLElement);
  const answers = element("answers", HTMLElement);
  const events = element("events", HTMLElement);
  const typed = element("desk-addresses", HTMLTextAreaElement).value.split(/\r?\n/).filter((line) => line !== "");
  answers.replaceChildren();
  events.replaceChildren();

  const chosen = chooseDesks(typed, { limit: MAX_DESKS, allowLocal: location.hostname === "localhost" });
  if (!chosen.ok) {
    status.textContent = `${PROBLEMS[chosen.reason]} (${chosen.code}, line ${chosen.index + 1}). Nothing was contacted.`;
    return;
  }
  status.textContent = "Asking. You decide about each site first.";
  const onEvent = (code: CaseEvent, host: string | null): void => {
    add(events, "li", host === null ? code : `${code}: ${host}`);
  };
  const result = await askDesks({
    desks: chosen.desks,
    createEngine: () => new Engine({ originUrl: `${siteBase}keyless` }),
    ownOrigin: location.origin,
    storage: localStorage,
    askVisitor,
    onEvent,
  });
  for (const answer of result) showAnswer(answers, answer);
  const cards = result.filter((answer) => "card" in answer).length;
  status.textContent = `Finished. Cards received: ${cards} of ${result.length}.`;
}

function startForm(): void {
  const button = element("ask-desks", HTMLButtonElement);
  element("desks-form", HTMLFormElement).addEventListener("submit", (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    runCase()
      .catch(() => {
        element("desks-status", HTMLElement).textContent = "The case could not run (case-failed). Try again.";
      })
      .finally(() => {
        button.disabled = false;
        element("consent", HTMLElement).hidden = true;
      });
  });
  // Off until now. While the chat is still loading, this would be the only text box on the
  // page, and a visitor, or the judges' script, could type a chat message into it.
  element("desk-addresses", HTMLTextAreaElement).disabled = false;
  button.disabled = false;
}

/**
 * The kit's chat panel. It asks no desks: the guard that must read a visitor's own words
 * before they leave arrives in Phase 4. Desks are asked from the form above it.
 */
async function startChat(): Promise<void> {
  const status = element("assistant-status", HTMLElement);
  try {
    const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    bindDesks(engine.top.network, []);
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

// A tab that closed during a case may have left a desk's address behind.
forgetLinks(localStorage);
// The form waits for the chat, because boot() would replace the refusal of pop-ups.
await startChat();
startForm();
