/**
 * How a value is written. Exact meanings are in docs/VERIFICATION.md, section 7. Numbers keep
 * their original text, and strings get the fewest escapes, as JavaScript writes them.
 */
import type { SenderFormat } from "@whose-bug/contracts";
import { stringValue } from "./lossless-json.js";
import type { JsonValue } from "./lossless-json.js";

export interface Style {
  /** One space after each comma and colon. */
  readonly spaced: boolean;
  /** Every character outside ASCII as lowercase `\uXXXX`. */
  readonly ascii: boolean;
  /** `/` as `\/`. */
  readonly slash: boolean;
}

export type StyleName = SenderFormat | "json.spaced";

export const STYLES: Readonly<Record<StyleName, Style>> = {
  "json.compact": { spaced: false, ascii: false, slash: false },
  "json.spaced": { spaced: true, ascii: false, slash: false },
  "json.spaced-ascii": { spaced: true, ascii: true, slash: false },
  "json.compact-ascii-slash": { spaced: false, ascii: true, slash: true },
};

export function writeString(value: string, { ascii, slash }: Style): string {
  // JSON.stringify also escapes half of a surrogate pair, which could not be written as UTF-8.
  let text = JSON.stringify(value);
  if (ascii) text = text.replace(/[\u0080-\uffff]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return slash ? text.replaceAll("/", "\\/") : text;
}

export function writeStyled(value: JsonValue, style: Style): string {
  const comma = style.spaced ? ", " : ",";
  const colon = style.spaced ? ": " : ":";
  const write = (each: JsonValue): string => {
    switch (each.kind) {
      case "literal":
      case "number":
        return each.text;
      case "string":
        return writeString(stringValue(each.text), style);
      case "array":
        return `[${each.items.map((item) => write(item.value)).join(comma)}]`;
      case "object":
        return `{${each.members.map((member) => writeString(stringValue(member.key), style) + colon + write(member.value)).join(comma)}}`;
    }
  };
  return write(value);
}
