/** The main site's own actions. None is shared with other sites, and none returns evidence. */
import { caseBrief } from "./case-facts.js";
import type { ActionRegistry } from "./runtime/index.js";

export function registerActions(actions: ActionRegistry): void {
  actions.register({
    name: "get_case_brief",
    description: "Read the case on this page: components in order, settings, and which kinds of evidence exist. It never returns the evidence. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => caseBrief(),
  });
}
