/** Which documented behaviours could have made the change. docs/VERIFICATION.md, section 5. */
import { isKnownRewrite } from "@whose-bug/contracts";
import type { Behaviour, RewriteName, SettingChoice, Statement, Step, TestTried } from "@whose-bug/contracts";
import { sameBytes } from "./bytes.js";
import { applyRewrite } from "./rewrites.js";

const MAX_LISTED_PAIRS = 20;

export type Activity = "active" | "unconfirmed" | "off";

/** Whether the visitor's confirmed settings switch a behaviour on. Two answers for one setting are no answer. */
export function activity(component: string, { when }: Behaviour, settings: readonly SettingChoice[]): Activity {
  if (when === "always") return "active";
  const values = new Set(settings.filter((choice) => choice.component === component && choice.name === when.setting).map(({ value }) => value));
  if (values.size !== 1) return "unconfirmed";
  return values.has(when.equals) ? "active" : "off";
}

/** One explanation: the place of its first step on the route, and whether each setting is confirmed. */
export interface Fit {
  readonly component: number;
  readonly confirmed: boolean;
}

export interface Explanations {
  readonly tests: readonly TestTried[];
  readonly single: readonly Fit[];
  readonly double: readonly Fit[];
  /** Every component from the first one on has a statement. */
  readonly allStated: boolean;
  /** No behaviour that could have run has a rewrite that this release does not know. */
  readonly allTestable: boolean;
}

interface Candidate {
  readonly component: number;
  readonly step: Step;
  readonly rewrite: RewriteName;
  readonly confirmed: boolean;
}

/** Tries each documented rewrite, and each two in a row, for the components from `first` on. */
export function explain(signed: Uint8Array, received: Uint8Array, statements: readonly Statement[], settings: readonly SettingChoice[], first: number): Explanations {
  const tests: TestTried[] = [];
  const single: Fit[] = [];
  const double: Fit[] = [];
  const candidates: Candidate[] = [];
  let allStated = true;
  let allTestable = true;

  // A rewrite gives the same result whoever documents it, so each runs once for the same bytes.
  const results = new Map<Uint8Array, Map<RewriteName, Uint8Array | null>>();
  /** The bytes after the rewrite, or null when nothing changed. */
  const change = (bytes: Uint8Array, rewrite: RewriteName): Uint8Array | null => {
    const known = results.get(bytes) ?? new Map<RewriteName, Uint8Array | null>();
    results.set(bytes, known);
    let result = known.get(rewrite);
    if (result === undefined) {
      const after = applyRewrite(rewrite, bytes);
      result = after === null || sameBytes(after, bytes) ? null : after;
      known.set(rewrite, result);
    }
    return result;
  };
  const compared = new Map<Uint8Array, boolean>();
  const isReceived = (bytes: Uint8Array): boolean => {
    const known = compared.get(bytes) ?? sameBytes(bytes, received);
    compared.set(bytes, known);
    return known;
  };

  for (const [component, statement] of statements.entries()) {
    if (component < first) continue;
    if (statement.status === "none") {
      allStated = false;
      continue;
    }
    for (const behaviour of statement.card.behaviours) {
      const { rewrite } = behaviour;
      // Null means documented as not changing the body.
      if (rewrite === null) continue;
      const step: Step = { component: statement.component, behaviour: behaviour.id, rewrite };
      const state = activity(statement.component, behaviour, settings);
      if (state === "off") {
        tests.push({ test: "rewrite", step, outcome: "switched-off" });
      } else if (!isKnownRewrite(rewrite)) {
        allTestable = false;
        tests.push({ test: "rewrite", step, outcome: "not-testable" });
      } else {
        const confirmed = state === "active";
        const after = change(signed, rewrite);
        const fits = after !== null && isReceived(after);
        tests.push({ test: "rewrite", step, outcome: after === null ? "changes-nothing" : fits ? "fits" : "does-not-fit" });
        candidates.push({ component, step, rewrite, confirmed });
        if (fits) single.push({ component, confirmed });
      }
    }
  }

  for (const [i, a] of candidates.entries()) {
    const between = change(signed, a.rewrite);
    if (!between) continue;
    for (const [j, b] of candidates.entries()) {
      // Along the route, and in both orders within one component.
      if (i === j || b.component < a.component) continue;
      const after = change(between, b.rewrite);
      if (!after || !isReceived(after)) continue;
      if (double.length < MAX_LISTED_PAIRS) tests.push({ test: "two-rewrites", steps: [a.step, b.step], outcome: "fits" });
      double.push({ component: a.component, confirmed: a.confirmed && b.confirmed });
    }
  }
  return { tests, single, double, allStated, allTestable };
}
