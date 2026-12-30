// Runs inside the test page. It drives the official runtime through its public parts and
// keeps everything that happened in `state`, as plain data the test can read.
import { boot, Engine } from "/runtime/index.js";
import { setActionWindowPrompt } from "/runtime/action-transport.js";

const violations = [];
document.addEventListener("securitypolicyviolation", (event) => {
  violations.push(`${event.effectiveDirective} ${event.blockedURI}`);
});

let state = null;
let engine = null;
let answerConsent = null;

function watch(options) {
  const allowOf = (info) => {
    const answer = options.consent ?? "allow";
    return typeof answer === "string" ? answer : (answer[info.peerOrigin] ?? "decline");
  };
  if (options.consent !== "none") {
    engine.onConsent = (info) => {
      state.consents.push({ kind: info.kind, peerOrigin: info.peerOrigin, peerLabel: info.peerLabel, requestText: info.requestText });
      if (options.consent !== "ask") return Promise.resolve(allowOf(info));
      return new Promise((resolve) => {
        answerConsent = resolve;
      });
    };
  }
  engine.onLinkRequired = async ({ reference }) => {
    state.linksAsked.push(reference);
    return null;
  };
  const execute = engine.actions.execute.bind(engine.actions);
  engine.actions.execute = async (plan, confirm, id) => {
    const calls = plan.map(({ entry }) => ({ name: entry.name, base: entry.base, effect: entry.effect }));
    state.executed.push(...calls);
    if (options.refuse?.some((name) => calls.some((call) => call.name === name))) return null;
    const receipts = await execute(plan, confirm, id);
    if (receipts) state.receipts.push(...receipts.map((receipt) => JSON.parse(JSON.stringify(receipt))));
    return receipts;
  };
}

async function begin(options = {}) {
  state = { done: false, text: null, error: null, consents: [], linksAsked: [], executed: [], receipts: [], prompts: 0, ms: null, tools: [], notes: [] };
  if (options.ui) ({ engine } = await boot("#app", { originUrl: location.origin }));
  else {
    engine = new Engine({ originUrl: location.origin });
    await engine.loadTop();
  }
  if (options.refusePopups) {
    setActionWindowPrompt(async () => {
      state.prompts += 1;
      throw new Error("Pop-ups are refused.");
    });
  }
  watch(options);
  const { network } = engine.top;
  for (const [slot, url] of Object.entries(options.links ?? {})) network.setLink(slot, url);
  if (options.keepOnlyBound) {
    const front = network.getAgentSpec(network.findFrontMan());
    front.tools = front.tools.filter((tool) => !network.linkSlots.has(tool) || network.getLink(tool));
  }
  engine.trace.addEventListener("event", ({ detail }) => {
    if (detail.kind === "tool" && detail.phase === "end") state.tools.push(detail.tool);
    if (detail.kind === "composition_limit") state.notes.push(detail.reason);
  });
  const running = state;
  const started = performance.now();
  engine
    .runTurn(options.text ?? "Please share your behaviour card for this product.")
    .then(
      (result) => {
        running.text = result.text;
      },
      (error) => {
        running.error = String(error.message ?? error);
      },
    )
    .finally(() => {
      running.ms = performance.now() - started;
      running.done = true;
    });
}

window.harness = {
  begin,
  showChat: async () => {
    await boot("#app", { originUrl: location.origin });
  },
  read: () => ({ ...JSON.parse(JSON.stringify(state)), violations: [...violations] }),
  answer: (decision) => answerConsent(decision),
  engineMembers: () => Object.getOwnPropertyNames(Engine.prototype),
  streamMembers: () => Object.keys(engine.streamTurn("hello")),
};
