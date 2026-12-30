/**
 * Watches every action that agents run in a case. It refuses all actions on other sites but
 * one, and keeps the results of that one. Threat T19 in docs/SECURITY_MODEL.md.
 */
import { CARD_ACTION } from "@whose-bug/contracts";

export interface PlannedAction {
  readonly entry: { readonly name: string; readonly base: string };
}

export interface Receipt {
  /** The network's address, "#" and the action's name. */
  readonly action: string;
  readonly status: string;
  readonly result?: unknown;
}

export interface Actions {
  execute(plan: readonly PlannedAction[], ...rest: unknown[]): Promise<readonly Receipt[] | null>;
}

/** The parts of a chosen desk that this file needs. */
interface Address {
  readonly url: string;
  readonly origin: string;
}

export interface CardReceipt<Desk> {
  readonly desk: Desk;
  /** As the desk sent it. Nothing has checked it yet. */
  readonly card: unknown;
}

export interface ReceiptOptions<Desk> {
  readonly desks: readonly Desk[];
  /** The page's own origin. Its actions are ours, and always run. */
  readonly ownOrigin: string;
  readonly isOpen: () => boolean;
  readonly onRefused: (code: "refused-action" | "case-closed", host: string) => void;
}

/** Wraps `actions.execute` on this instance, and returns the list that receipts are added to. */
export function collectCards<Desk extends Address>(
  actions: Actions,
  { desks, ownOrigin, isOpen, onRefused }: ReceiptOptions<Desk>,
): readonly CardReceipt<Desk>[] {
  const cards: CardReceipt<Desk>[] = [];
  const execute = actions.execute.bind(actions);

  actions.execute = async (plan, ...rest) => {
    for (const { entry } of plan) {
      const { origin, host } = new URL(entry.base);
      if (origin === ownOrigin) continue;
      const allowed = entry.name === CARD_ACTION && desks.some((desk) => desk.origin === origin);
      if (isOpen() && allowed) continue;
      onRefused(allowed ? "case-closed" : "refused-action", host);
      // The runtime reads null as "not confirmed", and the turn goes on (B17).
      return null;
    }
    const receipts = await execute(plan, ...rest);
    if (!isOpen()) return receipts;
    for (const { action, status, result } of receipts ?? []) {
      const desk = desks.find(({ url }) => action === `${url}#${CARD_ACTION}`);
      if (desk && status === "succeeded") cards.push({ desk, card: result });
    }
    return receipts;
  };
  return cards;
}
