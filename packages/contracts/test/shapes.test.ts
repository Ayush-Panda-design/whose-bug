/**
 * Statements and messages. Most of this file is checked by the compiler: if a type
 * changes in a way that breaks a rule, `npm run typecheck` fails.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CARD_ACTION, NO_STATEMENT_REASONS } from "@whose-bug/contracts";
import type { LoadRequest, RunChecksReply, Statement, VaultContract, VaultMessageType, VaultReply, VaultRequest } from "@whose-bug/contracts";
import { root } from "./fixtures.js";

/** `true` only when both types are the same. A list typed with it compiles only if every pair matches. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

const none: Statement = { status: "none", component: "Hostwell", deskOrigin: null, reason: "no-desk" };

test("the reasons are the ones in ARCHITECTURE.md, section 8, plus no-desk", () => {
  const document = readFileSync(new URL("docs/ARCHITECTURE.md", root), "utf8");
  const section = document.slice(document.indexOf("## 8."), document.indexOf("## 9."));
  const codes = [...section.matchAll(/^\| [^|]+ \| `([a-z-]+)` \|/gm)].map((match) => match[1]);
  assert.deepEqual([...NO_STATEMENT_REASONS], [...codes, "no-desk"]);
});

test("a statement has no place for model text", () => {
  const fields: [
    Same<keyof Extract<Statement, { status: "stated" }>, "status" | "component" | "deskOrigin" | "cardDigest" | "readAt" | "card">,
    Same<keyof Extract<Statement, { status: "none" }>, "status" | "component" | "deskOrigin" | "reason">,
  ] = [true, true];
  assert.equal(fields.length, 2);
  // @ts-expect-error A statement cannot carry an explanation.
  const withText: Statement = { ...none, status: "none", explanation: "The model says Hostwell is at fault." };
  assert.ok(withText);
});

test("the vault takes exactly the documented messages, and evidence only in load", () => {
  type Carries<Field extends string> = { [T in VaultRequest["type"]]: Field extends keyof Extract<VaultRequest, { type: T }> ? T : never }[VaultRequest["type"]];
  const messages: [
    Same<VaultMessageType, "load" | "run" | "window" | "scan" | "clear">,
    Same<Carries<"received">, "load">,
    Same<Carries<"senderCopy">, "load">,
    Same<Carries<"secrets">, "load">,
    Same<Carries<"headers">, "load">,
    Same<Carries<"captures">, "load">,
    Same<LoadRequest["received"], Uint8Array>,
  ] = [true, true, true, true, true, true, true];
  assert.equal(messages.length, 7);
});

test("replies carry an ID, and a value or a code", () => {
  type Scan = VaultReply<VaultContract<never, never>["scan"]["reply"], "unknown-message">;
  const good: Scan = { id: 1, ok: true, value: { found: false } };
  const bad: Scan = { id: 1, ok: false, code: "unknown-message" };
  // @ts-expect-error A failed reply has no value, so nothing can leak through one.
  const both: Scan = { id: 1, ok: false, code: "unknown-message", value: { found: false } };
  assert.deepEqual([good.ok, bad.ok, both.ok], [true, false, false]);
});

test("run_checks can answer before the settings are confirmed", () => {
  interface Codes { state: "done"; verdict: "a"; kind: "b"; reason: "c"; nextStep: "d" }
  const replies: RunChecksReply<Codes>[] = [
    { state: "waiting-for-settings" },
    { state: "done", verdict: "a", kind: null, component: null, reasons: ["c"], nextStep: null },
  ];
  assert.equal(replies.length, 2);
  assert.equal(CARD_ACTION, "get_behaviour_card");
});
