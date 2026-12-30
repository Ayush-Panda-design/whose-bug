/**
 * What the visitor's captures show. docs/VERIFICATION.md, sections 4 and 5.
 *
 * Places on the route are numbers, in the order that a delivery passes them. The entry of
 * component `i` is `2i` and its exit is `2i + 1`. The application comes after the last exit.
 */
import type { Capture, Location, ReasonCode, RoutePoint, TestTried } from "@whose-bug/contracts";
import { sameBytes } from "./bytes.js";
import { SignedBody } from "./signed-bytes.js";
import type { DeliveryHeader, Oracle } from "./types.js";

/** Where the body was signed: before every component. */
export const SENDER = -1;

export const entryOf = (component: number): number => 2 * component;
export const exitOf = (component: number): number => 2 * component + 1;

export interface CaptureReading {
  /** One for each capture, in the visitor's order. */
  readonly tests: readonly TestTried[];
  readonly reasons: readonly ReasonCode[];
  /** Of the first capture on the route with a valid signature. */
  readonly signed: SignedBody | null;
  /** The places where a usable capture was made, valid or not. */
  readonly points: ReadonlySet<number>;
  /** The last place where the body was still intact. */
  readonly intactAt: number;
  /** The first place after it where the body had changed. */
  readonly changedAt: number;
  /** The component whose own two captures show that the body changed inside it, or null. */
  readonly provenInside: number | null;
  /** Both captures of one component show a change, but they cannot be compared with each other. */
  readonly notComparable: number | null;
}

interface Placed {
  readonly index: number;
  readonly point: number;
  readonly capture: Capture;
  readonly body: SignedBody | null;
}

function refusal(capture: Capture, component: number, headers: readonly DeliveryHeader[]): ReasonCode | null {
  if (component < 0) return "capture-unknown-component";
  const thisDelivery = headers.every(({ id, timestamp }) => capture.timestamp.trim() === timestamp && (id === null || capture.deliveryId.trim() === id));
  return thisDelivery ? null : "capture-other-delivery";
}

/** One tool that treats both sides alike, and one delivery. An empty label or ID names nothing. */
function comparable(entry: Capture, exit: Capture): boolean {
  const same = (a: string, b: string): boolean => a.trim() !== "" && a.trim() === b.trim();
  return same(entry.tool, exit.tool) && same(entry.deliveryId, exit.deliveryId);
}

export async function readCaptures(captures: readonly Capture[], components: readonly string[], headers: readonly DeliveryHeader[], matches: Oracle): Promise<CaptureReading> {
  const tests: TestTried[] = [];
  const reasons: ReasonCode[] = [];
  const reject = (index: number, outcome: "refused" | "set-aside", reason: ReasonCode): void => {
    tests[index] = { test: "capture", index, outcome, reason };
    reasons.push(reason);
  };

  let placed: Placed[] = [];
  for (const [index, capture] of captures.entries()) {
    const component = components.indexOf(capture.component);
    const reason = refusal(capture, component, headers);
    if (reason) {
      reject(index, "refused", reason);
      continue;
    }
    const body = await SignedBody.confirm(capture.bytes, matches);
    tests[index] = { test: "capture", index, outcome: body ? "valid" : "invalid", reason: null };
    placed.push({ index, point: capture.side === "entry" ? entryOf(component) : exitOf(component), capture, body });
  }

  const setAside = (when: (each: Placed) => boolean, reason: ReasonCode): void => {
    // Decided for all of them before any is taken away.
    const out = new Set(placed.filter(when));
    for (const { index } of out) reject(index, "set-aside", reason);
    placed = placed.filter((each) => !out.has(each));
  };
  setAside(({ point, capture }) => placed.some((other) => other.point === point && !sameBytes(other.capture.bytes, capture.bytes)), "capture-disagreement");
  const intactAt = Math.max(SENDER, ...placed.filter(({ body }) => body).map(({ point }) => point));
  setAside(({ point, body }) => !body && point < intactAt, "capture-conflict");

  placed.sort((a, b) => a.point - b.point || a.index - b.index);
  const changedAt = placed.find(({ body }) => !body)?.point ?? entryOf(components.length);

  // Only the entry and the exit of one component have nothing but that component between them.
  const inside = intactAt !== SENDER && intactAt % 2 === 0 && changedAt === intactAt + 1 ? intactAt / 2 : null;
  const entries = placed.filter(({ point }) => point === intactAt);
  const exits = placed.filter(({ point }) => point === changedAt);
  const oneTool = entries.some((entry) => exits.some((exit) => comparable(entry.capture, exit.capture)));

  return {
    tests,
    reasons,
    signed: placed.find(({ body }) => body)?.body ?? null,
    points: new Set(placed.map(({ point }) => point)),
    intactAt,
    changedAt,
    provenInside: oneTool ? inside : null,
    notComparable: oneTool ? null : inside,
  };
}

export function routePoint(point: number, components: readonly string[]): RoutePoint {
  if (point === SENDER) return { at: "sender" };
  const component = components[Math.floor(point / 2)];
  return component === undefined ? { at: "application" } : { at: "capture", component, side: point % 2 === 0 ? "entry" : "exit" };
}

/** The part of the route that the captures leave. Unknown when no capture narrows it. */
export function segment({ points, intactAt, changedAt }: CaptureReading, components: readonly string[]): Location {
  if (points.size === 0) return { kind: "unknown" };
  return { kind: "segment", from: routePoint(intactAt, components), to: routePoint(changedAt, components) };
}
