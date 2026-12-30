/**
 * Decides whether a pasted or published address may be contacted. Threat T9 in
 * docs/SECURITY_MODEL.md: an address must not lead the visitor's browser to a router
 * or an internal service.
 *
 * A public name that resolves to a private address cannot be caught here, because
 * browsers do not reveal DNS results.
 */
import { hasHiddenCharacters } from "./text.js";

export type AddressReason =
  | "unreadable"
  | "not-https"
  | "user-info"
  | "port"
  | "trailing-dot"
  | "single-label"
  | "local-name"
  | "not-public";

export type AddressResult =
  | { readonly ok: true; readonly url: string; readonly origin: string; readonly host: string }
  | { readonly ok: false; readonly code: "bad-address"; readonly reason: AddressReason };

export interface AddressOptions {
  /** Also allows `localhost`, on http and with a port. For development only. */
  readonly allowLocal?: boolean;
}

/**
 * Endings that name something on the visitor's own network, or nothing at all.
 * `.example` is not here: it never resolves, and our fictional vendors use it.
 */
const LOCAL_ENDINGS = [
  "localhost",
  "local",
  "localdomain",
  "internal",
  "intranet",
  "private",
  "corp",
  "home",
  "home.arpa",
  "lan",
  "test",
  "invalid",
  "onion",
];

/** IPv4 blocks that are not public, as [first address, prefix length]. */
const IPV4_BLOCKS: readonly (readonly [string, number])[] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function ipv4Number(host: string): number | null {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
  return host.split(".").reduce((total, part) => total * 256 + Number(part), 0);
}

function isPublicIpv4(address: number): boolean {
  return !IPV4_BLOCKS.some(([first, prefix]) => {
    const size = 2 ** (32 - prefix);
    return Math.floor(address / size) === Math.floor((ipv4Number(first) ?? 0) / size);
  });
}

/** Expands the short form that URL always writes, such as `2001:db8::1`, to eight numbers. */
function ipv6Groups(text: string): number[] {
  const [head = "", tail] = text.split("::");
  const read = (part: string): number[] => (part === "" ? [] : part.split(":").map((group) => parseInt(group, 16)));
  const left = read(head);
  if (tail === undefined) return left;
  const right = read(tail);
  return [...left, ...Array.from({ length: 8 - left.length - right.length }, () => 0), ...right];
}

/**
 * Public IPv6 is 2000::/3. Everything else is loopback, private, link-local, multicast,
 * reserved, or wraps an IPv4 address. A few blocks inside 2000::/3 are not public either.
 */
function isPublicIpv6(text: string): boolean {
  const [first = 0, second = 0] = ipv6Groups(text);
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && second < 0x0200) return false; // Protocol assignments, with Teredo
  if (first === 0x2001 && second === 0x0db8) return false; // Documentation
  if (first === 0x2002) return false; // 6to4, which wraps an IPv4 address
  if (first === 0x3fff && second < 0x1000) return false; // Documentation
  return true;
}

function hostProblem(host: string): AddressReason | null {
  if (host.startsWith("[")) return isPublicIpv6(host.slice(1, -1)) ? null : "not-public";
  const ipv4 = ipv4Number(host);
  if (ipv4 !== null) return isPublicIpv4(ipv4) ? null : "not-public";
  if (LOCAL_ENDINGS.some((ending) => host === ending || host.endsWith(`.${ending}`))) return "local-name";
  if (!host.includes(".")) return "single-label";
  if (host.split(".").includes("")) return "unreadable";
  return null;
}

const refuse = (reason: AddressReason): AddressResult => ({ ok: false, code: "bad-address", reason });

/**
 * Checks one absolute address. The caller uses the returned `url`, not the text it
 * passed in, so what was checked is what is contacted.
 */
export function checkAddress(text: string, options: AddressOptions = {}): AddressResult {
  // The URL parser silently drops tabs and line breaks, and reads "\" as "/". A person
  // would then see one address while the browser contacts another.
  if (hasHiddenCharacters(text) || /[\s\\]/.test(text)) return refuse("unreadable");

  const written = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)/i.exec(text);
  if (!written || !URL.canParse(text)) return refuse("unreadable");
  const authority = written[2] ?? "";
  const url = new URL(text);

  const local = options.allowLocal === true && url.hostname === "localhost";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return refuse("not-https");

  // Read from the text, because URL hides an empty user name and the default port.
  if (authority.includes("@")) return refuse("user-info");
  if (!local) {
    if (url.port !== "" || authority.replace(/^\[[^\]]*\]/, "").includes(":")) return refuse("port");

    // "localhost." and "10.0.0.1." reach the same place as without the dot.
    const host = url.hostname.replace(/\.+$/, "");
    const problem = host === "" ? "unreadable" : hostProblem(host);
    if (problem) return refuse(problem);
    // A public name with a dot is a second origin for the same site, so it could pose as a second desk.
    if (url.hostname.endsWith(".")) return refuse("trailing-dot");
  }
  return { ok: true, url: url.href, origin: url.origin, host: url.host };
}
