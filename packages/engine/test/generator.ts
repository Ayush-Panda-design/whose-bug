// Makes random cases whose truth is known: how the body was signed, and which part changed it.
//
// It shares no code with the engine, or the tests would agree with the engine's own mistakes. It
// has its own JSON reader and writer and its own version of every rewrite, and it signs with
// Node's HMAC. generator.test.ts checks that it imports nothing from the engine.
//
// Every share below was chosen and committed before the first measurement. The cases are harsher
// than ordinary traffic. They say nothing about how often anything happens in the real world.
import { REWRITES, SCHEMES } from "@whose-bug/contracts";
import type { Behaviour, BehaviourCard, Capture, Fidelity, KeyEncoding, KeyForm, RewriteName, SchemeName, SettingChoice, Statement } from "@whose-bug/contracts";
import type { World } from "./fixtures/world.js";
import { decodedKey, standardSignature, stripeSignature, textKey } from "./sign.js";
import type { Pair } from "./sign.js";

/* ---- What to generate ---- */

export interface Kind {
  /** Share of cases in which a part that the visitor did not list makes a change. */
  readonly unlisted: number;
  /**
   * Share of cases in which every card is accurate: a documented rewrite runs whenever its
   * setting is on. In the others a card only makes claims. One or two documented rewrites ran,
   * and all the others did not, although the visitor may have confirmed their settings.
   */
  readonly accurate: number;
  /** Share of the other cases in which two documented rewrites ran, and not one. */
  readonly two: number;
  /** Share of cases in which nothing changed the body. */
  readonly intact: number;
  /** Share of capture tools that rewrite JSON before they save it, always in the same way. */
  readonly tidying: number;
  /** `one-entry`: one capture, on arrival at one listed part. `mislabelled`: both sides of one part, with one wrong label. */
  readonly captures: "mixed" | "one-entry" | "mislabelled";
  /** Whether all else that the visitor can give is there and right. If not, some of it is missing. */
  readonly complete: boolean;
}

export const KINDS = {
  /** V3, V5, V6 and V7. Every part is listed, and tools save the exact bytes. */
  listed: { unlisted: 0, accurate: 0.5, two: 0.3, intact: 0.15, tidying: 0, captures: "mixed", complete: false },
  /** V2 and V6. Labels are right and a tool treats both sides alike, but it may tidy, and parts may be unlisted. */
  honest: { unlisted: 0.33, accurate: 0.5, two: 0.3, intact: 0.15, tidying: 0.3, captures: "mixed", complete: false },
  /** V4. The same question as the first simulation in docs/VERIFICATION.md, section 6: one change, and one entry capture. */
  unlisted: { unlisted: 0.33, accurate: 0, two: 0, intact: 0, tidying: 0, captures: "one-entry", complete: true },
  /** Published next to V3: every part is listed, but some tools tidy what they save. */
  tidied: { unlisted: 0, accurate: 0, two: 0, intact: 0, tidying: 0.3, captures: "one-entry", complete: true },
  /** V9. Both sides of one part, with one wrong label. */
  mislabelled: { unlisted: 0.33, accurate: 0.5, two: 0.3, intact: 0.15, tidying: 0.3, captures: "mislabelled", complete: false },
} as const satisfies Record<string, Kind>;

export const SEED = 20_261_230;
/** How many cases of each kind `measure.ts` runs. A share needs more of them than a count that must be zero. */
export const CASES: Readonly<Record<keyof typeof KINDS, number>> = { listed: 5_000, honest: 5_000, unlisted: 20_000, tidied: 20_000, mislabelled: 5_000 };

export interface Truth {
  readonly signed: Uint8Array;
  /** Whether the application got the bytes that were signed. */
  readonly intact: boolean;
  /** The body at the entry (2i) and at the exit (2i + 1) of each listed part. */
  readonly at: readonly Uint8Array[];
  /** The listed parts whose exit differs from their entry. */
  readonly changedInside: ReadonlySet<string>;
  /** Whether an unlisted part, or the application's own framework, changed it. */
  readonly changedElsewhere: boolean;
  readonly header: { readonly scheme: SchemeName; readonly id: string | null; readonly timestamp: string; readonly signatures: readonly string[] };
  /** Each way in which one of the visitor's secrets signed it. Empty when the visitor has only a wrong one. */
  readonly signedWith: readonly KeyForm[];
  /** How the application checks it. */
  readonly used: KeyForm;
  readonly outOfTime: boolean;
  /** A text that is in every body. It must never be in a result. */
  readonly marker: string;
}

export interface GeneratedCase {
  readonly number: number;
  readonly world: World;
  readonly truth: Truth;
}

/* ---- Chance ---- */

class Dice {
  constructor(private state: number) {}

  /** From 0 up to 1. The generator called mulberry32. */
  private next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }

  chance(share: number): boolean {
    return this.next() < share;
  }

  int(from: number, to: number): number {
    return from + Math.floor(this.next() * (to - from + 1));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error("Nothing to pick from");
    return items[this.int(0, items.length - 1)] as T;
  }

  /** Each entry comes with its share. The shares add up to 1. */
  among<T>(...entries: readonly (readonly [share: number, value: T])[]): T {
    let left = this.next();
    for (const [share, value] of entries) {
      left -= share;
      if (left < 0) return value;
    }
    return (entries.at(-1) as readonly [number, T])[1];
  }

  shuffle<T>(items: readonly T[]): T[] {
    const rest = [...items];
    return items.map(() => rest.splice(this.int(0, rest.length - 1), 1)[0] as T);
  }
}

/* ---- Its own JSON ---- */

type Value =
  /** A number, true, false or null, as written. */
  | { readonly kind: "word"; readonly text: string }
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "list"; readonly items: readonly Value[] }
  | { readonly kind: "map"; readonly fields: readonly (readonly [name: string, value: Value])[] };

interface Look {
  readonly comma: string;
  readonly colon: string;
  readonly ascii?: boolean;
  readonly slash?: boolean;
  /** A line end, to write each value on its own line. */
  readonly line?: string;
}

const COMPACT: Look = { comma: ",", colon: ":" };
const SPACED: Look = { comma: ", ", colon: ": " };
const PRETTY: Look = { comma: ",", colon: ": ", line: "\n" };

const SHORT: Readonly<Record<string, string>> = { '"': '\\"', "\\": "\\\\", "\b": "\\b", "\f": "\\f", "\n": "\\n", "\r": "\\r", "\t": "\\t" };

function quote(text: string, { ascii = false, slash = false }: Look): string {
  // This keeps the two halves of a pair together, so a half on its own is easy to see.
  const written = Array.from(text, (character) => {
    if (SHORT[character] !== undefined) return SHORT[character];
    if (character === "/" && slash) return "\\/";
    const code = character.codePointAt(0) ?? 0;
    const half = code >= 0xd800 && code <= 0xdfff;
    if (code >= 0x20 && !half && !(ascii && code > 0x7f)) return character;
    return Array.from({ length: character.length }, (_, unit) => `\\u${character.charCodeAt(unit).toString(16).padStart(4, "0")}`).join("");
  });
  return `"${written.join("")}"`;
}

function write(value: Value, look: Look, depth = 0): string {
  const block = (open: string, parts: readonly string[], close: string): string => {
    if (parts.length === 0) return open + close;
    if (look.line === undefined) return open + parts.join(look.comma) + close;
    const start = look.line + "  ".repeat(depth + 1);
    return open + start + parts.join(look.comma + start) + look.line + "  ".repeat(depth) + close;
  };
  switch (value.kind) {
    case "word":
      return value.text;
    case "text":
      return quote(value.value, look);
    case "list":
      return block("[", value.items.map((item) => write(item, look, depth + 1)), "]");
    case "map":
      return block("{", value.fields.map(([name, each]) => quote(name, look) + look.colon + write(each, look, depth + 1)), "}");
  }
}

const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** The text of a body that is strict JSON, or null. JavaScript's own reader decides that. */
function jsonText(body: Buffer): string | null {
  try {
    const text = strict.decode(body);
    JSON.parse(text);
    return text;
  } catch {
    return null;
  }
}

/** Cuts valid JSON into its signs and values, so that numbers keep their text and keys their order. */
function read(text: string): Value {
  const tokens = text.match(/"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s{}[\]:,"]+/g) ?? [];
  let at = 0;
  const next = (): string => tokens[at++] ?? "";
  const meaning = (token: string): string => JSON.parse(token) as string;
  const value = (token: string): Value => {
    if (token === "[") {
      const items: Value[] = [];
      for (let each = next(); each !== "]"; each = next()) if (each !== ",") items.push(value(each));
      return { kind: "list", items };
    }
    if (token === "{") {
      const fields: [string, Value][] = [];
      for (let each = next(); each !== "}"; each = next()) {
        if (each === ",") continue;
        next(); // The colon.
        fields.push([meaning(each), value(next())]);
      }
      return { kind: "map", fields };
    }
    return token.startsWith('"') ? { kind: "text", value: meaning(token) } : { kind: "word", text: token };
  };
  return value(next());
}

/* ---- Its own rewrites ---- */

type Change = (body: Buffer) => Buffer;

const onJson = (look: Look, change: (fields: readonly (readonly [string, Value])[]) => readonly (readonly [string, Value])[] = (fields) => fields): Change => {
  const deep = (value: Value): Value => {
    if (value.kind === "list") return { kind: "list", items: value.items.map(deep) };
    if (value.kind === "map") return { kind: "map", fields: change(value.fields).map(([name, each]) => [name, deep(each)]) };
    return value;
  };
  return (body) => {
    const text = jsonText(body);
    return text === null ? body : Buffer.from(write(deep(read(text)), look), "utf8");
  };
};

/** One character for each byte, so that bytes which are no text pass through. */
const onBytes = (change: (text: string) => string): Change => (body) => Buffer.from(change(body.toString("latin1")), "latin1");

export const CHANGES: Readonly<Record<RewriteName, Change>> = {
  "json.compact": onJson(COMPACT),
  "json.spaced": onJson(SPACED),
  "json.spaced-ascii": onJson({ ...SPACED, ascii: true }),
  "json.js-roundtrip": (body) => {
    const text = jsonText(body);
    return text === null ? body : Buffer.from(JSON.stringify(JSON.parse(text)), "utf8");
  },
  "json.sorted-keys": onJson(COMPACT, (fields) => [...new Set(fields.map(([name]) => name))].sort().flatMap((name) => fields.filter((field) => field[0] === name))),
  "json.drop-nulls": onJson(COMPACT, (fields) => fields.filter(([, value]) => !(value.kind === "word" && value.text === "null"))),
  "text.add-trailing-newline": onBytes((text) => `${text}\n`),
  "text.strip-trailing-newline": onBytes((text) => text.replace(/\r?\n$/, "")),
  "text.crlf-to-lf": onBytes((text) => text.split("\r\n").join("\n")),
  "text.strip-bom": onBytes((text) => (text.startsWith("\xef\xbb\xbf") ? text.slice(3) : text)),
};

/** Changes that no name in the vocabulary describes. */
const OTHER_CHANGES: readonly Change[] = [onJson(PRETTY), onBytes((text) => `${text} `), onBytes((text) => text.slice(1))];

/* ---- Bodies ---- */

const NAMES = ["id", "type", "amount", "name", "created", "data", "note", "Z", "a", "a/b", "é", "😀", "10", "9", "__proto__", ""];
const TEXTS = ["evt_1", "Zoë", "a/b", "two\nlines", 'say "hi"', "\\", "日本", "😀", "\u2028", "\u007f", "\u0001", "\ud800", "", "https://shop.example/x?y=1&z=2"];
const NUMBERS = ["0", "42", "-7", "12.50", "1.0", "0.1", "1e3", "1E+2", "-0", "1614265330", "12345678901234567890", "0.30000000000000004"];

function randomValue(dice: Dice, depth: number): Value {
  const kind = dice.among([0.3, "text"], [0.25, "number"], [0.12, "null"], [0.08, "yes"], [0.15, "map"], [0.1, "list"]);
  if (kind === "map" && depth < 3) return { kind: "map", fields: randomFields(dice, depth + 1) };
  if (kind === "list" && depth < 3) return { kind: "list", items: Array.from({ length: dice.int(0, 4) }, () => randomValue(dice, depth + 1)) };
  if (kind === "number") return { kind: "word", text: dice.pick(NUMBERS) };
  if (kind === "text") return { kind: "text", value: dice.pick(TEXTS) };
  return { kind: "word", text: kind === "null" ? "null" : dice.pick(["true", "false"]) };
}

const randomFields = (dice: Dice, depth: number): [string, Value][] => Array.from({ length: dice.int(0, 6) }, () => [dice.pick(NAMES), randomValue(dice, depth)]);

function randomBody(dice: Dice, marker: string): Buffer {
  const fields = dice.shuffle<[string, Value]>([["marker", { kind: "text", value: marker }], ...randomFields(dice, 0)]);
  const value: Value = dice.chance(0.95) ? { kind: "map", fields } : { kind: "list", items: fields.map(([, each]) => each) };
  const look = dice.among<Look | null>(
    [0.5, COMPACT], [0.15, { ...SPACED, ascii: true }], [0.15, { ...COMPACT, ascii: true, slash: true }],
    [0.1, PRETTY], [0.05, { ...PRETTY, line: "\r\n" }], [0.05, null],
  );
  let text = look ? write(value, look) : `marker=${marker}&a=1${dice.pick(["", "\r\nb=2", "&c=é"])}`;
  // An escape that no writer in the vocabulary would choose.
  if (dice.chance(0.05)) text = text.replace(marker, `\\u00${marker.charCodeAt(0).toString(16).toUpperCase()}${marker.slice(1)}`);
  const end = dice.among([0.85, ""], [0.1, "\n"], [0.05, "\r\n"]);
  const start = dice.chance(0.03) ? "\ufeff" : "";
  const body = Buffer.from(start + text + end, "utf8");
  return look === null && dice.chance(0.3) ? Buffer.concat([Buffer.of(0xff), body]) : body;
}

/* ---- The route ---- */

interface Documented {
  readonly behaviour: Behaviour;
  /** What it does if it runs. Null for one that is documented as harmless. */
  readonly change: Change | null;
}
interface Part {
  readonly name: string;
  readonly role: BehaviourCard["role"];
  readonly documented: readonly Documented[];
}

const PARTS = ["Paylark", "Gatelane", "Edgeworth", "Queuely", "Hostwell"];
const SOURCE = { url: "https://desk.example/docs", quote: "Example." };

function randomPart(dice: Dice, name: string, kind: Kind): Part {
  const isSender = name === PARTS[0];
  const count = isSender ? dice.among([0.9, 0], [0.1, 1]) : dice.among([0.2, 0], [0.4, 1], [0.3, 2], [0.1, 3]);
  const documented = dice.shuffle(REWRITES).slice(0, count).map((known, index): Documented => {
    const rewrite = kind.complete ? known : dice.among<string | null>([0.9, known], [0.05, "xml.tidy"], [0.05, null]);
    const when: Behaviour["when"] = dice.chance(0.5) ? "always" : { setting: `s${index}`, equals: "on" };
    const change = rewrite === null ? null : rewrite === known ? CHANGES[known] : dice.pick(OTHER_CHANGES);
    return { behaviour: { id: `b${index}`, summary: "Example.", when, rewrite, source: SOURCE }, change };
  });
  return { name, role: isSender ? "sender" : "gateway", documented };
}

/** What really ran, what the visitor says about the settings, and where an unlisted part sits. */
interface Events {
  readonly ran: ReadonlySet<Documented>;
  readonly settings: readonly SettingChoice[];
  readonly unlisted: { readonly after: number; readonly change: Change } | null;
}

const changes = (body: Buffer, change: Change | null): boolean => change !== null && !change(body).equals(body);

/** Null when no documented rewrite would change this body, and one has to. */
function randomEvents(dice: Dice, signed: Buffer, parts: readonly Part[], kind: Kind, who: "nobody" | "listed" | "unlisted"): Events | null {
  const all = parts.flatMap(({ name, documented }) => documented.map((each) => ({ name, each })));
  const vocabulary = (): Change[] => REWRITES.map((name) => CHANGES[name]).filter((change) => changes(signed, change));
  const unlisted = who === "unlisted" ? { after: dice.int(0, parts.length - 1), change: dice.pick(kind.complete || dice.chance(0.8) ? vocabulary() : OTHER_CHANGES) } : null;

  const accurate = who !== "nobody" && dice.chance(kind.accurate);
  const ran = new Set<Documented>();
  if (accurate) {
    for (const { each } of all) if (each.behaviour.when === "always" || dice.chance(0.6)) ran.add(each);
  } else if (who === "listed") {
    const able = all.filter(({ each }) => changes(signed, each.change)).map(({ each }) => each);
    if (able.length === 0) return null;
    ran.add(dice.pick(able));
    if (dice.chance(kind.two)) ran.add(dice.pick(all).each);
  }

  const settings = all.flatMap(({ name, each }): SettingChoice[] => {
    const { when } = each.behaviour;
    if (when === "always") return [];
    // Accurate, or confirmed as on and yet without effect. Never a wrong "off" for one that ran.
    const answer = accurate || ran.has(each)
      ? dice.among([0.8, ran.has(each) ? "on" : "off"], [0.2, null])
      : dice.among([0.6, "on"], [0.2, "off"], [0.2, null]);
    return answer === null ? [] : [{ component: name, name: when.setting, value: answer }];
  });
  return { ran, settings, unlisted };
}

/* ---- Captures ---- */

interface Tool {
  readonly name: string;
  readonly save: Change;
}

const TIDY: readonly Change[] = [CHANGES["json.compact"], CHANGES["json.spaced"], CHANGES["json.spaced-ascii"], CHANGES["json.js-roundtrip"], CHANGES["json.sorted-keys"], onJson(PRETTY)];

interface Delivery {
  readonly id: string;
  readonly timestamp: string;
}

function randomCaptures(dice: Dice, parts: readonly Part[], at: readonly Buffer[], delivery: Delivery, other: Buffer, kind: Kind): Capture[] {
  const tools = ["tap", "log"].map((name): Tool => ({ name, save: dice.chance(kind.tidying) ? dice.pick(TIDY) : (body) => body }));
  const take = (part: number, side: Capture["side"], tool: Tool, body = at[2 * part + (side === "entry" ? 0 : 1)]): Capture => ({
    component: parts[part]?.name ?? "", side, bytes: new Uint8Array(tool.save(body ?? Buffer.alloc(0))), tool: tool.name, deliveryId: delivery.id, timestamp: delivery.timestamp,
  });
  const listed = parts.map((_, index) => index).slice(1);
  const changedFirst = listed.find((part) => !at[2 * part]?.equals(at[2 * part + 1] ?? Buffer.alloc(0)));
  // A visitor who follows the advice looks where the change is. Another one looks anywhere.
  const chosen = kind.captures !== "one-entry" && changedFirst !== undefined && dice.chance(0.5) ? changedFirst : dice.pick(listed);
  const tool = dice.pick(tools);
  const pair = (exitTool = tool): [Capture, Capture] => [take(chosen, "entry", tool), take(chosen, "exit", exitTool)];

  if (kind.captures === "mislabelled") {
    const otherTool = tools.find((each) => each !== tool) ?? tool;
    const elsewhere = dice.pick(listed.filter((part) => part !== chosen).concat(listed.length === 1 ? [0] : []));
    const wrong = dice.pick(["part", "tool", "delivery", "side"] as const);
    const [entry, exit] = pair(wrong === "tool" ? otherTool : tool);
    if (wrong === "tool") return dice.shuffle([entry, { ...exit, tool: entry.tool }]);
    if (wrong === "side") return dice.shuffle([{ ...entry, side: "exit" }, { ...exit, side: "entry" }]);
    // One of the two was really made at another part, or belongs to another delivery.
    const really = (right: Capture): Capture => ({ ...right, bytes: wrong === "part" ? take(elsewhere, right.side, tool).bytes : take(chosen, right.side, tool, other).bytes });
    return dice.shuffle(dice.chance(0.5) ? [really(entry), exit] : [entry, really(exit)]);
  }
  if (kind.captures === "one-entry") return [take(chosen, "entry", tool)];

  const some = dice.among<() => Capture[]>(
    [0.2, () => []],
    [0.3, () => [take(chosen, "entry", tool)]],
    [0.3, () => pair()],
    [0.2, () => parts.flatMap((_, part) => (["entry", "exit"] as const).flatMap((side) => tools.flatMap((each) => (dice.chance(0.3) ? [take(part, side, each)] : []))))],
  )();
  return dice.shuffle(some.map((capture) => {
    if (dice.chance(0.03)) return { ...capture, deliveryId: "" };
    // Another delivery, and labelled so. Sometimes it was sent in the same second.
    if (dice.chance(0.03)) return { ...capture, bytes: new Uint8Array(other), deliveryId: "evt_other", timestamp: dice.pick([delivery.timestamp, "1"]) };
    return capture;
  }));
}

/* ---- The whole case ---- */

const usual = (scheme: SchemeName): KeyEncoding => (scheme === "standard-webhooks.v1" ? "decoded" : "text");
const swap = (encoding: KeyEncoding): KeyEncoding => (encoding === "decoded" ? "text" : "decoded");
const randomSecret = (dice: Dice): string => `whsec_${Buffer.from(Array.from({ length: 24 }, () => dice.int(0, 255))).toString("base64")}`;

function randomStatement(dice: Dice, { name, role, documented }: Part, kind: Kind): Statement {
  if (!kind.complete && dice.chance(0.08)) return { status: "none", component: name, deskOrigin: null, reason: "no-desk" };
  const behaviours = documented.map(({ behaviour }) => behaviour);
  const card: BehaviourCard = {
    card: "behaviour-card/0.1", vendor: name, product: "Example", product_version: "1", reviewed: "2026-12-30", role,
    signing: role === "sender" ? { scheme: "standard-webhooks.v1", body_format: dice.pick(["json.compact", "json.spaced-ascii", "json.compact-ascii-slash", "unknown"]), source: SOURCE } : null,
    settings: behaviours.flatMap(({ when }) => (when === "always" ? [] : [{ name: when.setting, label: "Example", values: ["on", "off"], where_to_check: "Settings." }])),
    behaviours, not_documented: [],
  };
  return { status: "stated", component: name, deskOrigin: "https://desk.example", cardDigest: "0".repeat(64), readAt: 0, card };
}

function attempt(dice: Dice, number: number, kind: Kind, who: "nobody" | "listed" | "unlisted"): GeneratedCase | null {
  const marker = `zq${number}qz`;
  const signed = randomBody(dice, marker);
  const parts = PARTS.slice(0, dice.int(2, PARTS.length)).map((name) => randomPart(dice, name, kind));
  const events = randomEvents(dice, signed, parts, kind, who);
  if (!events) return null;

  // The body travels along the route.
  const at: Buffer[] = [];
  let body = signed;
  let changedElsewhere = false;
  for (const [index, part] of parts.entries()) {
    at.push(body);
    for (const each of part.documented) if (events.ran.has(each) && each.change) body = each.change(body);
    at.push(body);
    if (events.unlisted?.after === index) {
      changedElsewhere = changes(body, events.unlisted.change);
      body = events.unlisted.change(body);
    }
  }
  const fidelity = kind.complete ? "raw" : dice.among<Fidelity>([0.75, "raw"], [0.15, "parsed"], [0.1, "unknown"]);
  if (fidelity !== "raw" && dice.chance(0.5)) {
    changedElsewhere ||= changes(body, CHANGES["json.js-roundtrip"]);
    body = CHANGES["json.js-roundtrip"](body);
  }

  // The signature, and what the visitor has of it.
  const scheme = dice.pick(SCHEMES);
  const secret = randomSecret(dice);
  const otherSecret = randomSecret(dice);
  const encoding = kind.complete || dice.chance(0.92) ? usual(scheme) : swap(usual(scheme));
  const secrets = kind.complete ? [secret] : dice.among([0.7, [secret]], [0.15, [otherSecret, secret]], [0.1, [secret, otherSecret]], [0.05, [otherSecret]]);
  // While a secret is being replaced, the header holds a signature for each.
  const signers: [string, KeyEncoding][] = [...(!kind.complete && dice.chance(0.05) ? [[otherSecret, usual(scheme)] as [string, KeyEncoding]] : []), [secret, encoding]];
  const id = `${scheme === "standard-webhooks.v1" ? "msg" : "evt"}_${number}`;
  const timestamp = String(1_700_000_000 + dice.int(0, 1_000_000));
  const signatures = signers.map(([text, form]) => {
    const key = form === "decoded" ? decodedKey(text) : textKey(text);
    return scheme === "standard-webhooks.v1" ? standardSignature(key, id, timestamp, signed) : stripeSignature(key, timestamp, signed);
  });
  const headers: Pair[] = scheme === "standard-webhooks.v1"
    ? [["webhook-id", id], ["webhook-timestamp", timestamp], ["webhook-signature", signatures.join(" ")]]
    : [["Example-Signature", [`t=${timestamp}`, ...signatures].join(",")]];
  const signedWith = secrets.flatMap((text, index) => signers.filter(([signer]) => signer === text).map(([, form]): KeyForm => `${scheme}/secret-${index + 1}/${form}`));
  const applicationUses: KeyForm | null = kind.complete || dice.chance(0.7) ? null : `${scheme}/secret-${dice.int(1, secrets.length)}/${dice.pick(["decoded", "text"] as const)}`;

  const toleranceSeconds = dice.among([0.8, 300], [0.1, 600], [0.1, 0]);
  const age = kind.complete || dice.chance(0.4) ? null : dice.among([0.6, dice.int(-300, 300)], [0.2, dice.int(301, 5000)], [0.2, dice.int(-5000, -301)]);
  const outOfTime = age !== null && (scheme === "standard-webhooks.v1" ? Math.abs(age) > toleranceSeconds : toleranceSeconds > 0 && age > toleranceSeconds);

  const other = randomBody(dice, `${marker}other`);
  const copy = kind.complete ? signed : dice.among([0.4, null], [0.4, signed], [0.2, onJson(PRETTY)(signed)]);
  const world: World = {
    signed: new Uint8Array(signed),
    received: new Uint8Array(body),
    headers,
    secrets,
    fidelity,
    receivedAt: age === null ? null : (Number(timestamp) + age) * 1000 + dice.int(0, 999),
    senderCopy: copy && new Uint8Array(copy),
    captures: randomCaptures(dice, parts, at, { id, timestamp }, other, kind),
    components: parts.map((part) => randomStatement(dice, part, kind)),
    settings: events.settings,
    chainComplete: kind.complete ? "yes" : dice.among([0.7, "yes"], [0.15, "unsure"], [0.15, "no"]),
    toleranceSeconds,
    applicationUses,
  };
  const truth: Truth = {
    signed: new Uint8Array(signed),
    intact: body.equals(signed),
    at: at.map((each) => new Uint8Array(each)),
    changedInside: new Set(parts.filter((_, index) => !at[2 * index]?.equals(at[2 * index + 1] ?? signed)).map(({ name }) => name)),
    changedElsewhere,
    header: { scheme, id: scheme === "standard-webhooks.v1" ? id : null, timestamp, signatures },
    signedWith,
    used: applicationUses ?? `${scheme}/secret-1/${usual(scheme)}`,
    outOfTime,
    marker,
  };
  return { number, world, truth };
}

/** The same number and kind always give the same case. */
export function generate(number: number, kind: Kind): GeneratedCase {
  const dice = new Dice(number);
  // Decided once, so that trying again for a listed part does not change the shares.
  const who = dice.chance(kind.intact) ? "nobody" : dice.chance(kind.unlisted) ? "unlisted" : "listed";
  for (;;) {
    const made = attempt(dice, number, kind, who);
    if (made) return made;
  }
}
