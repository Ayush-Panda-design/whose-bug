import assert from "node:assert/strict";
import { test } from "node:test";
import { collectCards } from "../src/investigation/receipts.js";
import type { PlannedAction, Receipt } from "../src/investigation/receipts.js";
import { desk } from "./fakes.js";

const chosen = desk("desk.example.org");
const OWN = "https://main.example.org";
const plan = (name: string, base: string): PlannedAction[] => [{ entry: { name, base } }];

function setUp(receipts: readonly Receipt[] | null = []) {
  const seen = { ran: [] as string[], refused: [] as string[], open: true };
  const actions = {
    execute(given: readonly PlannedAction[], ...rest: unknown[]) {
      seen.ran.push([...given.map(({ entry }) => entry.name), ...rest].join(" "));
      return Promise.resolve(receipts);
    },
  };
  const cards = collectCards(actions, { desks: [chosen], ownOrigin: OWN, isOpen: () => seen.open, onRefused: (code, host) => seen.refused.push(`${code} ${host}`) });
  return { seen, actions, cards };
}

test("a card from a chosen desk is kept, and the runtime gets its receipts unchanged", async () => {
  const receipts = [{ action: `${chosen.url}#get_behaviour_card`, status: "succeeded", result: { card: 1 } }];
  const { seen, actions, cards } = setUp(receipts);
  assert.equal(await actions.execute(plan("get_behaviour_card", chosen.origin), "confirm", "id"), receipts);
  assert.deepEqual(seen.ran, ["get_behaviour_card confirm id"]);
  assert.deepEqual(cards, [{ desk: chosen, card: { card: 1 } }]);
});

test("every other action on another site is refused before it runs", async () => {
  const { seen, actions, cards } = setUp();
  assert.equal(await actions.execute(plan("place_order", chosen.origin)), null);
  assert.equal(await actions.execute(plan("find_doc_passage", chosen.origin)), null);
  assert.equal(await actions.execute(plan("get_behaviour_card", "https://further.example.org")), null);
  assert.equal(await actions.execute([...plan("get_behaviour_card", chosen.origin), ...plan("place_order", chosen.origin)]), null);
  assert.deepEqual(seen.ran, []);
  assert.deepEqual(cards, []);
  assert.deepEqual(seen.refused, ["refused-action desk.example.org", "refused-action desk.example.org", "refused-action further.example.org", "refused-action desk.example.org"]);
});

test("the page's own actions run, and never count as a card", async () => {
  const { seen, actions, cards } = setUp([{ action: `${OWN}/keyless/whose_bug#get_behaviour_card`, status: "succeeded", result: {} }]);
  await actions.execute(plan("get_case_brief", `${OWN}/keyless`));
  assert.deepEqual(seen.ran, ["get_case_brief"]);
  assert.deepEqual(cards, []);
});

test("a result that failed, or that names another network, is not a card", async () => {
  const { actions, cards } = setUp([
    { action: `${chosen.url}#get_behaviour_card`, status: "unknown" },
    { action: `${chosen.origin}/other_desk#get_behaviour_card`, status: "succeeded", result: {} },
    { action: `${chosen.url}#place_order`, status: "succeeded", result: {} },
  ]);
  await actions.execute(plan("get_behaviour_card", chosen.origin));
  assert.deepEqual(cards, []);
});

test("after the case, nothing runs on another site, and a late result is dropped", async () => {
  const { seen, actions, cards } = setUp([{ action: `${chosen.url}#get_behaviour_card`, status: "succeeded", result: {} }]);
  const late = actions.execute(plan("get_behaviour_card", chosen.origin));
  seen.open = false;
  await late;
  assert.deepEqual(cards, []);
  assert.equal(await actions.execute(plan("get_behaviour_card", chosen.origin)), null);
  assert.deepEqual(seen.refused, ["case-closed desk.example.org"]);
});
