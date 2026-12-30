import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { MAX_CANDIDATES, SignedBody, applyRewrite, createOracle, documentedFormat, importKeys, readHeaders, recover, recoveryCandidates, sameBytes } from "@whose-bug/engine";
import type { Oracle } from "@whose-bug/engine";
import type { RewriteName, SenderFormat, Statement } from "@whose-bug/contracts";
import { OFFICIAL, bytes, decodedKey, standardHeaders, text } from "./sign.js";

async function oracleFor(signed: Uint8Array): Promise<Oracle> {
  const delivery = readHeaders(standardHeaders(decodedKey(OFFICIAL.secret), signed));
  assert.ok(delivery.ok);
  return createOracle(delivery.headers, await importKeys([OFFICIAL.secret]));
}

/** Signs one body, hands over another, and returns what recovery finds. */
async function find(signed: string, received: string, { format = null, senderCopy = null }: { format?: SenderFormat | null; senderCopy?: string | null } = {}) {
  const candidates = recoveryCandidates(bytes(received), format, senderCopy === null ? null : bytes(senderCopy));
  const { body, tried } = await recover(candidates, await oracleFor(bytes(signed)));
  return { found: body && text(body.bytes), keyForms: body?.keyForms ?? [], tried };
}

const change = (name: RewriteName, source: string): string => text(applyRewrite(name, bytes(source)) ?? bytes(source));

const COMPACT = String.raw`{"b":1.50,"a":"café \n","l":[1e2,null,{}]}`;
const PHP = String.raw`{"b":1.50,"a":"caf\u00e9 \/ \n","l":[1e2,null,{}]}`;
const PYTHON = String.raw`{"b": 1.50, "a": "caf\u00e9 / \n", "l": [1e2, null, {}]}`;

test("spacing and escaping are undone for every sender format, and the values stay as written", async () => {
  for (const signed of [COMPACT, PHP, PYTHON]) {
    for (const rewrite of ["json.compact", "json.spaced", "json.spaced-ascii", "json.drop-nulls"] as const) {
      // Without a null field, dropping them only changes the spacing.
      const received = change(rewrite, signed);
      if (received === signed) continue;
      const { found, keyForms } = await find(signed, received);
      assert.equal(found, signed, `${rewrite} of ${signed}`);
      assert.deepEqual(keyForms, ["standard-webhooks.v1/secret-1/decoded"]);
    }
  }
});

test("each text rewrite is undone", async () => {
  const cases: [RewriteName, string][] = [
    ["text.add-trailing-newline", COMPACT],
    ["text.add-trailing-newline", "plain text"],
    ["text.add-trailing-newline", ""],
    ["text.strip-trailing-newline", `${COMPACT}\n`],
    ["text.strip-trailing-newline", `${COMPACT}\r\n`],
    ["text.crlf-to-lf", '{\r\n  "a": 1\r\n}\r\n'],
    ["text.strip-bom", `\ufeff${COMPACT}`],
  ];
  for (const [rewrite, signed] of cases) {
    const received = change(rewrite, signed);
    assert.notEqual(received, signed);
    assert.equal((await find(signed, received)).found, signed, `${rewrite} of ${JSON.stringify(signed)}`);
  }
});

test("two changes in a row are undone, in either order", async () => {
  assert.equal((await find(`${COMPACT}\n`, change("json.spaced-ascii", `${COMPACT}\n`))).found, `${COMPACT}\n`);
  assert.equal((await find(COMPACT, `${change("json.spaced", COMPACT)}\n`)).found, COMPACT);
  assert.equal((await find("\ufeffa\r\nb", "a\nb")).found, "\ufeffa\r\nb");
});

test("the documented format is tried first", async () => {
  const received = change("json.spaced", PHP);
  assert.equal((await find(PHP, received, { format: "json.compact-ascii-slash" })).tried, 1);
  assert.ok((await find(PHP, received)).tried > 1);
});

test("lost detail is not guessed", async () => {
  assert.equal((await find('{"b":1,"a":2}', '{"a":2,"b":1}')).found, null);
  assert.equal((await find('{"a":1.50}', '{"a":1.5}')).found, null);
  assert.equal((await find('{"a":1,"b":null}', '{"a":1}')).found, null);
  // Three changes are one too many.
  assert.equal((await find("\ufeffa\r\nb\r\n", "a\nb")).found, null);
});

test("a tidied copy from the sender's log is enough, although it is not signed itself", async () => {
  const signed = '{"b":1,"a":[2,null]}';
  const { found } = await find(signed, '{"a":[2,null],"b":1}', { senderCopy: JSON.stringify(JSON.parse(signed), null, 2) });
  assert.equal(found, signed);
});

test("at most 64 candidates, none twice, and none that is already known", () => {
  // Bodies on which every way of undoing does something.
  for (const received of ['{\n "a" : "é/"\n}\n', "a\nb\n", "", "\n", '"é/"\n']) {
    const known = [bytes(received), bytes(' [ "/é" , 1 ]\n')];
    const all = [...recoveryCandidates(bytes(received), "json.compact", known[1] ?? null)];
    assert.ok(all.length <= MAX_CANDIDATES && all.length > 5, String(all.length));
    const hashes = [...known, ...all].map((each) => createHash("sha256").update(each).digest("hex"));
    assert.equal(new Set(hashes).size, hashes.length);
  }
});

test("nothing is confirmed without a match, and what matched is what comes back", async () => {
  assert.equal(await SignedBody.confirm(bytes("a"), () => Promise.resolve([])), null);
  const asked: Uint8Array[] = [];
  const { body, tried } = await recover([bytes("a"), bytes("b"), bytes("c")], (candidate) => {
    asked.push(candidate);
    return Promise.resolve(text(candidate) === "b" ? ["timestamp-body.v1/secret-1/text"] : []);
  });
  assert.equal(tried, 2);
  assert.equal(asked.length, 2);
  assert.ok(body && sameBytes(body.bytes, bytes("b")));
  // @ts-expect-error Only confirm() may make one.
  assert.ok(new SignedBody(bytes("x"), []));
});

test("the sender's format comes from a card, and only if this release knows its name", () => {
  const stated = (body_format: string): Statement => ({
    status: "stated", component: "Paylark", deskOrigin: "https://desk.test", cardDigest: "", readAt: 0,
    card: {
      card: "behaviour-card/0.1", vendor: "Paylark", product: "Events", product_version: "1", reviewed: "2026-12-30", role: "sender",
      signing: { scheme: "standard-webhooks.v1", body_format, source: { url: "https://desk.test/", quote: "q" } }, settings: [], behaviours: [], not_documented: [],
    },
  });
  const none: Statement = { status: "none", component: "x", deskOrigin: null, reason: "no-desk" };
  assert.equal(documentedFormat([none, stated("json.pretty"), stated("json.spaced-ascii")]), "json.spaced-ascii");
  assert.equal(documentedFormat([none, stated("json.spaced")]), null);
  assert.equal(documentedFormat([]), null);
});
