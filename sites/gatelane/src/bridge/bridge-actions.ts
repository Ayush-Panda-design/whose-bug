/** What other sites may call. The card is public, so any site may read it. */
import { cardAction } from "../site-actions.js";
import type { ActionRegistry } from "../runtime/index.js";

export function registerActions(actions: ActionRegistry): void {
  actions.register({ ...cardAction, availability: "bridge", callerOrigins: ["*"] });
}
