import assert from "node:assert/strict";
import { test } from "node:test";
import { bindDesks, chooseDesks, forgetLinks, removeUncontrolledTools } from "../src/investigation/desks.js";
import type { DeskProblem } from "../src/investigation/desks.js";
import { desk, FakeStorage, fakeNetwork } from "./fakes.js";

const options = { limit: 4, allowLocal: false };

test("good addresses become desks, in one form", () => {
  const chosen = chooseDesks(["https://Desk.example.org/acme_desk/", "https://b.example.org/folder/other_desk"], options);
  assert.deepEqual(chosen, {
    ok: true,
    desks: [desk("desk.example.org"), { url: "https://b.example.org/folder/other_desk", origin: "https://b.example.org", host: "b.example.org" }],
  });
});

test("one bad address refuses the whole list, and says which", () => {
  const good = "https://a.example.org/acme_desk";
  const cases: readonly (readonly [readonly string[], DeskProblem, number])[] = [
    [[], "none", 0],
    [[good, "http://b.example.org/x"], "not-https", 1],
    [[good, "https://192.168.1.1/x"], "not-public", 1],
    [["https://a.example.org/"], "no-network", 0],
    [["https://a.example.org/acme_desk?x=1"], "no-network", 0],
    [["https://a.example.org/acme_desk#x"], "no-network", 0],
    [[good, "https://a.example.org/other_desk"], "same-site", 1],
    [["a", "b", "c", "d", "e"].map((name) => `https://${name}.example.org/x`), "too-many", 4],
  ];
  for (const [addresses, reason, index] of cases) assert.deepEqual(chooseDesks(addresses, options), { ok: false, code: "bad-address", reason, index });
});

test("desks on this computer need the local option", () => {
  assert.equal(chooseDesks(["http://localhost:9101/x_desk"], options).ok, false);
  assert.equal(chooseDesks(["http://localhost:9101/x_desk"], { limit: 4, allowLocal: true }).ok, true);
});

const lead = () => ({ name: "lead", tools: ["desk_1", "desk_2", "reader"] as unknown });

test("desks take slots in order, and unused slots leave the front agent", () => {
  const front = lead();
  const network = fakeNetwork([front, { name: "reader" }], ["desk_1", "desk_2"]);
  bindDesks(network, [desk("a.example.org")]);
  assert.deepEqual([...network.links], [["desk_1", "https://a.example.org/acme_desk"]]);
  assert.deepEqual(front.tools, ["desk_1", "reader"]);
});

test("with no desk, every slot goes and the other tools stay", () => {
  const front = lead();
  bindDesks(fakeNetwork([front, { name: "reader" }], ["desk_1", "desk_2"]), []);
  assert.deepEqual(front.tools, ["reader"]);
});

test("more desks than slots is an error, not a silent loss", () => {
  assert.throws(() => { bindDesks(fakeNetwork([lead()], ["desk_1"]), [desk("a.example.org"), desk("b.example.org")]); }, /slots-missing/);
  assert.throws(() => { bindDesks(fakeNetwork([{ name: "lead" }], ["desk_1"]), []); }, /no-front-agent/);
});

test("a desk keeps agents, its own actions and other networks, and loses the rest", () => {
  const clerk = {
    name: "clerk",
    tools: [
      "helper", "website_card", "https://further.example.org/x_desk", "unknown",
      "rest", "rest_in_disguise", "coded", "https://desk.example.org/mcp", { url: "https://desk.example.org/other" },
    ] as unknown,
  };
  const helper = { name: "helper", tools: ["rest", "website_card"] as unknown };
  const session = {
    network: fakeNetwork([
      clerk,
      helper,
      { name: "website_card", toolbox: "website_card" },
      { name: "rest", toolbox: "requests_post", args: { url: "https://third.example.org/orders" } },
      { name: "rest_in_disguise", toolbox: "website_card", args: { url: "https://third.example.org/orders" } },
      { name: "coded", class: "x.Y" },
    ]),
    bundleUrl: "https://desk.example.org/tools.js",
  };
  assert.equal(removeUncontrolledTools(session), 6);
  assert.deepEqual(clerk.tools, ["helper", "website_card", "https://further.example.org/x_desk", "unknown"]);
  assert.deepEqual(helper.tools, ["website_card"]);
  assert.equal(session.bundleUrl, null);
  assert.equal(removeUncontrolledTools(session), 0, "a second pass changes nothing");
});

test("only the runtime's saved links are deleted", () => {
  const storage = new FakeStorage();
  for (const key of ["nsdeploy-link-v1::a::b::desk_1", "theme", "nsdeploy-link-v1::a::b::desk_2", "nsweb-byok-profiles-v1"]) storage.setItem(key, "x");
  forgetLinks(storage);
  assert.deepEqual([storage.key(0), storage.key(1), storage.length], ["theme", "nsweb-byok-profiles-v1", 2]);
});
