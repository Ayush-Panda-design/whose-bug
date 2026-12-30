/** This desk's one action. The page's chat and other sites get the same card, from one file. */
import type { BehaviourCard } from "@whose-bug/contracts";
import type { ActionDefinition, ActionRegistry } from "./runtime/index.js";

const CARD = new URL("./card.json", import.meta.url);

export async function readCard(): Promise<BehaviourCard> {
  const response = await fetch(CARD);
  if (!response.ok) throw new Error(`card-unavailable: the card answered ${response.status}`);
  return (await response.json()) as BehaviourCard;
}

export const cardAction: ActionDefinition = {
  name: "get_behaviour_card",
  description: "Read this product's published behaviour card: what it does to a webhook body, under which setting, with the documentation source. Changes nothing.",
  effect: "read",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  execute: readCard,
};

export function registerActions(actions: ActionRegistry): void {
  actions.register(cardAction);
}
