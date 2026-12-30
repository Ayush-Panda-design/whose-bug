import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { checkAddress } from "@whose-bug/contracts";
import type { AddressReason } from "@whose-bug/contracts";
import { root } from "./fixtures.js";

const refuses = (reason: AddressReason, addresses: readonly string[], options = {}): void => {
  for (const address of addresses) assert.deepEqual(checkAddress(address, options), { ok: false, code: "bad-address", reason }, address);
};
const accepts = (addresses: readonly string[], options = {}): void => {
  for (const address of addresses) assert.equal(checkAddress(address, options).ok, true, address);
};

test("public https addresses pass, and come back in one form", () => {
  accepts(["https://desk.example.org/acme_desk", "https://gatelane.example/docs", "https://a.b.c.example.org", "https://münchen.example/x", "https://localhost.example.org/"]);
  assert.deepEqual(checkAddress("https://Desk.Example.ORG/a/../acme_desk?x=1#y"), {
    ok: true,
    url: "https://desk.example.org/acme_desk?x=1#y",
    origin: "https://desk.example.org",
    host: "desk.example.org",
  });
});

test("only https", () => {
  refuses("not-https", ["http://desk.example.org/x", "ftp://desk.example.org/", "ws://desk.example.org/", "http://localhost/"]);
});

test("text that is not one clear address", () => {
  refuses("unreadable", [
    "", "desk.example.org", "//desk.example.org", "https:", "https://", "https:desk.example.org", "https:/desk.example.org", "https:///desk.example.org",
    "javascript:alert(1)", "data:text/html,x", "https://desk example.org", "https://desk.example.org\\@evil.example",
    "https:\\\\desk.example.org", "https://desk.exam\nple.org", "https://desk\t.example.org", " https://desk.example.org",
    "https://desk\u200b.example.org", "https://desk.example.org/\u202egro", "https://[::1", "https://a..example.org", "https://.example.org", "https://256.1.1.1/",
  ]);
});

test("user info", () => {
  refuses("user-info", ["https://user@desk.example.org", "https://user:word@desk.example.org", "https://@desk.example.org", "https://desk.example.org@10.0.0.1/", "https://:@desk.example.org"]);
});

test("ports, also the usual one", () => {
  refuses("port", ["https://desk.example.org:8443/x", "https://desk.example.org:443/x", "https://desk.example.org:/x", "https://8.8.8.8:80/", "https://[2606:4700::1]:8443/"]);
  accepts(["https://desk.example.org/a:8443/b", "https://[2606:4700::1]/"]);
});

test("trailing dots do not hide a local name, and a public name has none", () => {
  refuses("local-name", ["https://localhost./", "https://printer.local./", "https://localhost%2e/", "https://localhost\u3002/"]);
  refuses("single-label", ["https://router./"]);
  refuses("not-public", ["https://10.0.0.1./", "https://127.0.0.1./"]);
  refuses("trailing-dot", ["https://desk.example.org./x", "https://desk.example.org%2e/x"]);
});

test("names without a dot, and names that belong to a local network", () => {
  refuses("single-label", ["https://router/", "https://intranet-wiki/", "https://xn--mnchen-3ya/"]);
  refuses("local-name", [
    "https://localhost/", "https://LOCALHOST/", "https://app.localhost/", "https://nas.local/", "https://db.internal/", "https://router.lan/",
    "https://fritz.home.arpa/", "https://wiki.corp/", "https://intranet/", "https://site.test/", "https://x.invalid/", "https://abc.onion/",
  ]);
  accepts(["https://local.example.org/", "https://my-local.example/"]);
});

test("private, local and link-local IPv4, however it is written", () => {
  refuses("not-public", [
    "https://10.0.0.5/", "https://172.16.0.1/", "https://172.31.255.255/", "https://192.168.1.1/", "https://127.0.0.1/", "https://169.254.169.254/",
    "https://100.64.0.1/", "https://0.0.0.0/", "https://255.255.255.255/", "https://224.0.0.1/",
    // 127.0.0.1 and 192.168.1.1 as one number, in hexadecimal, in octal, and shortened.
    "https://2130706433/", "https://0x7f000001/", "https://0177.0.0.1/", "https://127.1/", "https://0xc0.0xa8.1.1/", "https://192.168.257/",
    "https://\uff11\uff12\uff17.0.0.1/",
  ]);
  accepts(["https://8.8.8.8/", "https://172.15.255.255/", "https://172.32.0.1/", "https://192.167.1.1/"]);
});

test("IPv6 that is local, private, or wraps an IPv4 address", () => {
  refuses("not-public", [
    "https://[::]/", "https://[::1]/", "https://[fe80::1]/", "https://[fc00::1]/", "https://[fd12:3456::1]/", "https://[ff02::1]/", "https://[fec0::1]/",
    "https://[::ffff:127.0.0.1]/", "https://[::ffff:8.8.8.8]/", "https://[::127.0.0.1]/", "https://[64:ff9b::a00:1]/", "https://[2002:a00:1::]/",
    "https://[2001::1]/", "https://[2001:db8::1]/", "https://[3fff::1]/", "https://[0:0:0:0:0:0:0:1]/",
  ]);
  accepts(["https://[2606:4700:4700::1111]/", "https://[2a00:1450:4001:81b::200e]/", "https://[2001:4860:4860:0:0:0:0:8888]/"]);
});

test("localhost passes only when the caller allows it", () => {
  const local = { allowLocal: true };
  accepts(["http://localhost:8081/gatelane_desk", "http://localhost/", "https://localhost:8443/x", "https://desk.example.org/x"], local);
  assert.deepEqual(checkAddress("http://localhost:8081/x", local), { ok: true, url: "http://localhost:8081/x", origin: "http://localhost:8081", host: "localhost:8081" });
  refuses("not-https", ["http://localhost:8081/x"]);
  refuses("not-https", ["http://desk.example.org/", "http://127.0.0.1:8081/", "http://localhost.example.org/", "http://localhost.:8081/"], local);
  refuses("not-public", ["https://127.0.0.1/", "https://[::1]/"], local);
  refuses("user-info", ["http://me@localhost:8081/"], local);
  refuses("local-name", ["https://app.localhost/"], local);
  refuses("local-name", ["https://localhost/"], { allowLocal: false });
});

/* ---- The judges' check has its own address rules. They were written by other people. ---- */

interface Block {
  readonly cidr: string;
}
interface JudgesRules {
  readonly IPV4_BLOCKS: readonly Block[];
  readonly IPV6_BLOCKS: readonly Block[];
  isPublic(address: string): boolean;
}
const module = (await import(new URL("vendor/conformance/address_rules.mjs", root).href)) as { AddressRules: JudgesRules };
const judges = module.AddressRules;

const toIpv4 = (value: number): string => [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join(".");
const toIpv6 = (value: bigint): string => Array.from({ length: 8 }, (_, index) => ((value >> BigInt(112 - 16 * index)) & 0xffffn).toString(16)).join(":");

function fromIpv6(text: string): bigint {
  const [head = "", tail = ""] = text.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail.split(":").filter(Boolean);
  const groups = [...left, ...Array.from({ length: 8 - left.length - right.length }, () => "0"), ...right];
  return groups.reduce((total, group) => (total << 16n) + BigInt(`0x${group}`), 0n);
}

const same4 = (address: string): void => {
  assert.equal(checkAddress(`https://${address}/`).ok, judges.isPublic(address), address);
};
/** We may refuse more than the judges do, and never less. */
const noLooser6 = (address: string): void => {
  if (checkAddress(`https://[${address}]/`).ok) assert.equal(judges.isPublic(address), true, address);
};

test("IPv4 agrees with the judges' rules at both edges of every block, and at random", async () => {
  assert.ok(judges.IPV4_BLOCKS.length >= 15);
  for (const { cidr } of judges.IPV4_BLOCKS) {
    const [address = "", prefix = ""] = cidr.split("/");
    const first = address.split(".").reduce((total, part) => total * 256 + Number(part), 0);
    const last = first + 2 ** (32 - Number(prefix)) - 1;
    for (const value of [first - 1, first, last, last + 1]) if (value >= 0 && value < 2 ** 32) same4(toIpv4(value));
    assert.equal(checkAddress(`https://${toIpv4(first)}/`).ok, false, cidr);
  }
  await fc.assert(fc.property(fc.nat({ max: 2 ** 32 - 1 }), (value) => { same4(toIpv4(value)); }), { seed: 20261230, numRuns: 5_000 });
});

test("IPv6 is never looser than the judges' rules", async () => {
  assert.ok(judges.IPV6_BLOCKS.length >= 15);
  for (const { cidr } of judges.IPV6_BLOCKS) {
    const [address = "", prefix = ""] = cidr.split("/");
    const first = fromIpv6(address);
    const last = first + (1n << BigInt(128 - Number(prefix))) - 1n;
    for (const value of [first - 1n, first, last, last + 1n]) if (value >= 0n && value < 1n << 128n) noLooser6(toIpv6(value));
    assert.equal(checkAddress(`https://[${toIpv6(last)}]/`).ok, false, cidr);
  }
  const start = fc.constantFrom(0n, 0x0064ff9bn << 96n, 0x2000n << 112n, 0x2001n << 112n, 0x2002n << 112n, 0x3fffn << 112n, 0xfc00n << 112n, 0xfe80n << 112n);
  await fc.assert(fc.property(start, fc.bigInt({ min: 0n, max: (1n << 112n) - 1n }), (high, low) => { noLooser6(toIpv6(high | low)); }), { seed: 20261230, numRuns: 5_000 });
});
