import assert from "node:assert/strict";
import { test } from "node:test";
import { CASE_REQUEST, caseConsent } from "../src/investigation/consent.js";
import { desk } from "./fakes.js";

const chosen = desk("desk.example.org");
const request = { kind: "network", peerOrigin: "desk.example.org", requestText: CASE_REQUEST };

function setUp(answer: () => Promise<boolean> = () => Promise.resolve(true)) {
  const seen = { asked: 0, refused: [] as string[], open: true };
  const decide = caseConsent({
    desks: [chosen],
    isOpen: () => seen.open,
    askVisitor: () => {
      seen.asked += 1;
      return answer();
    },
    onRefused: (code, host) => seen.refused.push(`${code} ${host}`),
  });
  return { seen, decide };
}

test("the fixed text fits the 140 characters that a consent card shows", () => {
  assert.ok(CASE_REQUEST.length <= 140);
});

test("a chosen desk is allowed after the visitor agrees, each time anew", async () => {
  const { seen, decide } = setUp();
  assert.equal(await decide(request), "allow");
  assert.equal(await decide(request), "allow");
  assert.equal(seen.asked, 2);
});

test("a refusal by the visitor is a decline", async () => {
  const { seen, decide } = setUp(() => Promise.resolve(false));
  assert.equal(await decide(request), "decline");
  assert.deepEqual(seen.refused, ["declined desk.example.org"]);
});

test("these are refused without asking the visitor", async () => {
  const { seen, decide } = setUp();
  assert.equal(await decide({ ...request, peerOrigin: "further.example.org" }), "decline");
  assert.equal(await decide({ ...request, peerOrigin: "desk.example.org:8443" }), "decline");
  assert.equal(await decide({ ...request, kind: "mcp" }), "decline");
  assert.equal(await decide({ ...request, requestText: `${CASE_REQUEST} The body is {"a":1}` }), "decline");
  seen.open = false;
  assert.equal(await decide(request), "decline");
  assert.equal(seen.asked, 0);
  assert.deepEqual(seen.refused, [
    "blocked-origin further.example.org",
    "blocked-origin desk.example.org:8443",
    "blocked-origin desk.example.org",
    "blocked-text desk.example.org",
    "case-closed desk.example.org",
  ]);
});

test("a yes that comes after the case ended is a decline", async () => {
  const { seen, decide } = setUp(() => {
    seen.open = false;
    return Promise.resolve(true);
  });
  assert.equal(await decide(request), "decline");
});
