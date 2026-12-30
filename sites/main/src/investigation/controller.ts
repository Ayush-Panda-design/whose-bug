/**
 * Runs one case with the official runtime. Phase 1 asks the desks. Phase 4 adds the states,
 * the guard, statements and the engine.
 */
import { CASE_REQUEST, caseConsent } from "./consent.js";
import type { ConsentCode, ContactRequest } from "./consent.js";
import { bindDesks, forgetLinks, removeUncontrolledTools } from "./desks.js";
import type { Desk, Network, Session } from "./desks.js";
import { CASE_MILLISECONDS } from "./limits.js";
import { collectCards } from "./receipts.js";
import type { Actions } from "./receipts.js";

/** The parts of the runtime's Engine that a case uses. */
export interface CaseEngine {
  onConsent: ((request: ContactRequest) => Promise<string>) | null;
  onLinkRequired: (() => Promise<null>) | null;
  readonly top: { readonly network: Network };
  readonly actions: Actions;
  loadTop(): Promise<unknown>;
  resolveRemote(...given: unknown[]): Promise<Session>;
  runTurn(text: string): Promise<unknown>;
}

/** `no-card` covers every other failure. Phase 4 splits it into the reasons in ARCHITECTURE.md, section 8. */
export type Answer =
  | { readonly desk: Desk; readonly card: unknown }
  | { readonly desk: Desk; readonly reason: "declined" | "timed-out" | "no-card" };

export type CaseEvent = ConsentCode | "refused-action" | "timed-out" | "turn-failed";

export interface AskOptions {
  readonly desks: readonly Desk[];
  /** A new engine for each case, so nothing is remembered from the last one. */
  readonly createEngine: () => CaseEngine;
  readonly ownOrigin: string;
  readonly storage: Storage;
  readonly askVisitor: (desk: Desk, text: string) => Promise<boolean>;
  readonly onEvent: (code: CaseEvent, host: string | null) => void;
}

/** A time limit that stands still while any consent card is open. It starts paused. */
function pausableLimit(milliseconds: number) {
  let left = milliseconds;
  let pauses = 1;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: (value: "timed-out") => void;
  const over = new Promise<"timed-out">((resolve) => {
    finish = resolve;
  });
  return {
    over,
    resume(): void {
      pauses -= 1;
      if (pauses > 0) return;
      since = performance.now();
      timer = setTimeout(() => {
        finish("timed-out");
      }, left);
    },
    pause(): void {
      pauses += 1;
      if (pauses > 1) return;
      clearTimeout(timer);
      left -= performance.now() - since;
    },
  };
}

/** Asks each desk once for its card, after the visitor agrees. It never throws for a desk's failure. */
export async function askDesks({ desks, createEngine, ownOrigin, storage, askVisitor, onEvent }: AskOptions): Promise<readonly Answer[]> {
  let open = true;
  const isOpen = (): boolean => open;
  const declined = new Set<string>();
  const limit = pausableLimit(CASE_MILLISECONDS);
  const engine = createEngine();

  // First, because the runtime allows every contact while there is no hook (B4).
  engine.onConsent = caseConsent({
    desks,
    isOpen,
    askVisitor: async (desk, text) => {
      limit.pause();
      try {
        return await askVisitor(desk, text);
      } finally {
        limit.resume();
      }
    },
    onRefused: (code, host) => {
      if (code === "declined") declined.add(host);
      onEvent(code, host);
    },
  });
  engine.onLinkRequired = () => Promise.resolve(null);

  const cards = collectCards(engine.actions, { desks, ownOrigin, isOpen, onRefused: onEvent });
  const resolveRemote = engine.resolveRemote.bind(engine);
  engine.resolveRemote = async (...given) => {
    const session = await resolveRemote(...given);
    if (removeUncontrolledTools(session) > 0) onEvent("refused-action", null);
    return session;
  };

  forgetLinks(storage);
  try {
    await engine.loadTop();
    bindDesks(engine.top.network, desks);
    limit.resume();
    const turn = engine.runTurn(CASE_REQUEST).then(
      () => "finished" as const,
      () => "turn-failed" as const,
    );
    // A turn cannot be cancelled (B14). A late one may still save a link, so clean up after it too.
    void turn.then(() => { forgetLinks(storage); });
    const end = await Promise.race([turn, limit.over]);
    if (end !== "finished") onEvent(end, null);
    return desks.map((desk): Answer => {
      const found = cards.find((receipt) => receipt.desk === desk);
      if (found) return { desk, card: found.card };
      if (declined.has(desk.host)) return { desk, reason: "declined" };
      return { desk, reason: end === "timed-out" ? "timed-out" : "no-card" };
    });
  } finally {
    open = false;
    limit.pause();
    forgetLinks(storage);
  }
}
