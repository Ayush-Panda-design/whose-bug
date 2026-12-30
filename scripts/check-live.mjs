// Checks the public sites in deploy.config.json: every file and header, framing, the vault
// worker, one whole case, and the judges' script. Set a CONFORMANCE_*_API_KEY variable to let
// the judges' script make its one real model request for each site.
//
// `--local` runs the same checks on this computer, to test this script before a deployment.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { findBrowser } from "./browser.mjs";
import { addressesOf, headersFor, parseHeaders } from "./headers.mjs";
import { hasModelKey, judge } from "./judge.mjs";
import { documentedPolicies, forLocalSites } from "./policies.mjs";
import { filesIn } from "./publish.mjs";
import { readDeployConfig, serveAll } from "./serve.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const local = process.argv.includes("--local");
const CSP = "content-security-policy";
const published = (policy) => (local ? forLocalSites(policy) : policy);

const servers = local ? await serveAll() : [];
const sites = Object.entries(readDeployConfig()).map(([name, site]) => ({
  ...site,
  name,
  address: local ? `http://localhost:${site.port}` : site.address,
  folder: path.join(root, "dist", name),
}));
const main = sites.find(({ name }) => name === "main");
const desks = sites.filter((site) => site !== main);

const failures = [];
function report(what, problems) {
  process.stdout.write(`${problems.length === 0 ? "pass" : "FAIL"}  ${what}\n`);
  for (const problem of problems.slice(0, 10)) process.stdout.write(`      ${problem}\n`);
  if (problems.length > 10) process.stdout.write(`      and ${problems.length - 10} more\n`);
  if (problems.length > 0) failures.push(what);
}
/** Runs one check. An unexpected error is a failure of that check, never a reason to skip the others. */
async function check(what, run) {
  try {
    report(what, await run());
  } catch (error) {
    report(what, [error instanceof Error ? error.message : String(error)]);
  }
}

/** Follows redirects by hand, because one to another site would break framing and CORS. */
async function get(address) {
  let url = address;
  for (let hop = 0; hop < 5; hop += 1) {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { Origin: "https://caller.example" } });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status > 399 || !location) return { url, response, body: Buffer.from(await response.arrayBuffer()) };
    const next = new URL(location, url);
    if (next.origin !== new URL(address).origin) throw new Error(`${url} redirects to another site: ${next.origin}`);
    url = next.href;
  }
  throw new Error(`${address} redirects too often`);
}

/** The live site is the build in dist/, and each file has the headers that _headers promises. */
async function checkFiles({ name, address, folder, host }) {
  const rules = parseHeaders(readFileSync(path.join(folder, "_headers"), "utf8"));
  const problems = [];
  const files = filesIn(folder).filter((file) => path.basename(file) !== "_headers");
  const one = async (file) => {
    const relative = path.relative(folder, file);
    const [pathname] = addressesOf(relative);
    const { url, response, body } = await get(address + pathname);
    if (response.status !== 200) problems.push(`${pathname} answered ${response.status}`);
    else if (!body.equals(readFileSync(file))) problems.push(`${pathname} differs from dist/${name}. Deploy this build again`);
    for (const [header, value] of Object.entries(headersFor(host, rules, new URL(url).pathname))) {
      const expected = header === CSP ? published(value) : value;
      const found = response.headers.get(header);
      if (found !== expected) problems.push(`${new URL(url).pathname}: ${header} is ${JSON.stringify(found)}, expected ${JSON.stringify(expected)}`);
    }
  };
  // A few at a time, to be polite to the host.
  const queue = [...files];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) await one(file);
  }));
  const missing = await get(`${address}/no-such-page`);
  if (missing.response.status !== 404) problems.push(`A missing page answered ${missing.response.status}, not 404`);
  return problems;
}

/** The policies, compared with docs/SECURITY_MODEL.md and not with our own _headers file. */
async function checkPolicies({ address }, pages) {
  const problems = [];
  for (const [pathname, policy] of pages) {
    const { url, response } = await get(address + pathname);
    const found = response.headers.get(CSP);
    if (found !== published(policy)) problems.push(`${new URL(url).pathname}: ${found}`);
    if (pathname.startsWith("/bridge/") && response.headers.has("x-frame-options")) problems.push(`${pathname} sends X-Frame-Options`);
  }
  return problems;
}

async function checkFrame(browser) {
  const page = await browser.newPage();
  const framing = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html" }).end(`<iframe name="page" src="${main.address}/"></iframe>`);
  });
  await new Promise((resolve) => framing.listen(0, "localhost", resolve));
  try {
    await page.goto(`http://localhost:${framing.address().port}/`, { waitUntil: "load" });
    const url = page.frame("page")?.url();
    return url === "chrome-error://chromewebdata/" ? [] : [`The frame shows ${url}`];
  } finally {
    framing.close();
    framing.closeAllConnections();
    await page.close();
  }
}

async function checkWorker(browser) {
  const page = await browser.newPage();
  try {
    await page.goto(`${main.address}/`);
    const started = page.waitForEvent("worker", (worker) => worker.url().includes("/vault/worker"));
    const reply = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker("/vault/worker.js", { type: "module" });
          globalThis.probe = worker;
          worker.onmessage = ({ data }) => resolve(data);
          worker.onerror = () => reject(new Error("The worker did not start"));
          worker.postMessage({ id: 1, type: "ping" });
        }),
    );
    const worker = await started;
    const tried = await worker.evaluate((address) => fetch(address).then(() => "reached", () => "refused"), `${main.address}/links.json`);
    return [...(reply.ok === true ? [] : ["The worker did not answer the ping"]), ...(tried === "refused" ? [] : ["The worker reached the network"])];
  } finally {
    await page.close();
  }
}

/** A visitor's whole path: paste an address, allow, and read the card. No key is set. */
async function checkCase(browser, desk) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems = [];
  const contacted = new Set();
  let allowed = false;
  context.on("request", (request) => {
    if (!/^https?:/.test(request.url())) return;
    const { origin } = new URL(request.url());
    contacted.add(origin);
    if (origin === desk.address && !allowed) problems.push("The desk was contacted before consent");
  });
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) problems.push(message.text());
  });
  try {
    await page.goto(`${main.address}/`);
    await page.getByLabel("Desk addresses").fill(`${desk.address}/${desk.network}`);
    await page.getByRole("button", { name: "Ask the desks" }).click();
    await page.getByRole("button", { name: "Allow once" }).waitFor();
    allowed = true;
    await page.getByRole("button", { name: "Allow once" }).click();
    const status = page.locator("#desks-status", { hasText: "Finished." });
    await status.waitFor({ timeout: 60_000 });
    const result = await status.innerText();
    if (result !== "Finished. Cards received: 1 of 1.") problems.push(result, await page.locator("#answers").innerText());
    const card = await page.locator("#answers pre").innerText({ timeout: 1000 }).catch(() => "null");
    const source = JSON.stringify(JSON.parse(readFileSync(path.join(desk.folder, "card.json"), "utf8")), null, 2);
    if (card !== source) problems.push("The card on the page is not the published card");
    const others = [...contacted].filter((origin) => origin !== main.address && origin !== desk.address);
    if (others.length > 0) problems.push(`Other sites were contacted: ${others.join(", ")}`);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    if (keys.length > 0) problems.push(`Left in storage: ${keys.join(", ")}`);
    return problems;
  } finally {
    await context.close();
  }
}

function checkUnknownDesk(desk) {
  const { host } = new URL(desk.address);
  const naming = filesIn(main.folder).filter((file) => [host, desk.network].some((name) => readFileSync(file, "utf8").includes(name)));
  return naming.map((file) => `${path.relative(root, file)} names ${desk.name}`);
}

async function checkJudges({ name, address }) {
  const { code, text, result } = await judge(`${address}/`, { local, real: !local });
  process.stdout.write(`      ${name}: ${result}\n`);
  // A warning never fails a site there, but it can mean that no real model answered.
  const lines = text.split(/\r?\n/);
  for (const [index, line] of lines.entries()) if (/^\s*WARN\b/.test(line)) process.stdout.write(`      ${name}: ${line.trim()}\n        ${lines[index + 1]?.trim() ?? ""}\n`);
  if (!local) {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    const folder = path.join(root, "docs/conformance");
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, `${name}.txt`), `${new Date().toISOString()}\n${address}\nRepository at ${commit}\n\n${text}`);
  }
  return code === 0 ? [] : [result];
}

for (const { name, folder } of sites) if (!existsSync(folder)) throw new Error(`dist/${name} does not exist. Run npm run build first.`);
const { name: browserName, path: executablePath } = findBrowser();
process.stdout.write(`${sites.map(({ name, address }) => `${name}: ${address}`).join("\n")}\nBrowser: ${browserName}\n\n`);

const documented = documentedPolicies();
const shared = [["/bridge/action-bridge.html", documented.bridge], ["/runtime/sandbox-worker.js", documented.sandboxWorker]];
const browser = await chromium.launch({ executablePath });
try {
  await Promise.all([
    ...sites.map((site) => check(`${site.name}: every file is this build, with its headers`, () => checkFiles(site))),
    check("main: policies match the security model", () => checkPolicies(main, [["/", documented.mainPage], ["/vault/worker.js", documented.vaultWorker], ...shared])),
    ...desks.map((desk) => check(`${desk.name}: policies match the security model`, () => checkPolicies(desk, [["/", documented.deskPage], ["/docs.html", documented.deskPage], ...shared]))),
    ...desks.map((desk) => check(`main: the build does not know ${desk.name}`, () => checkUnknownDesk(desk))),
    check("main: another site cannot frame it", () => checkFrame(browser)),
    check("main: the vault worker runs, and cannot use the network", () => checkWorker(browser)),
    ...desks.map((desk) => check(`case: ${desk.name} answers after consent, with no key`, () => checkCase(browser, desk))),
  ]);
} finally {
  await browser.close();
}
if (!local && !hasModelKey()) process.stdout.write("note  No CONFORMANCE_*_API_KEY is set, so no real model request is made.\n");
await Promise.all(sites.map((site) => check(`${site.name}: the judges' script`, () => checkJudges(site))));

for (const { server } of servers) {
  server.close();
  server.closeAllConnections();
}
process.stdout.write(failures.length === 0 ? "\nResult: PASS\n" : `\nResult: FAIL (${failures.length})\n`);
process.exitCode = failures.length === 0 ? 0 : 1;
