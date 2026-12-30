// Runs the judges' script on every built site, served on this computer with its real headers.
// It sends no real model request. That one belongs to check:live.
//
// Each site is checked twice at the same time: as it is, and with a chat that loads late, as on
// a slow network. The script takes the first text box that it finds, so a page with another box
// that is ready before the chat fails only sometimes, and only the slow run shows it every time.
import http from "node:http";
import { judge } from "./judge.mjs";
import { serveAll } from "./serve.mjs";

const LATE_BY_MS = 4000;

/** The same site, except that the file the chat waits for arrives late. */
async function slowCopy({ name, server }) {
  const slow = http.createServer((request, response) => {
    const wait = request.url === "/agent-manifest.json" ? LATE_BY_MS : 0;
    setTimeout(() => server.emit("request", request, response), wait);
  });
  await new Promise((resolve, reject) => {
    slow.once("error", reject);
    slow.listen(0, "localhost", resolve);
  });
  return { name: `${name}, slow chat`, address: `http://localhost:${slow.address().port}`, server: slow };
}

const sites = await serveAll();
const servers = [...sites, ...(await Promise.all(sites.map(slowCopy)))];
let failed = false;
try {
  const results = await Promise.all(servers.map(async ({ name, address }) => ({ name, ...(await judge(`${address}/`, { local: true })) })));
  for (const { name, code, text, result } of results) {
    if (code !== 0) process.stdout.write(`${text}\n`);
    for (const line of text.split(/\r?\n/)) if (/^\s*WARN\b/.test(line)) process.stdout.write(`${name}: ${line.trim()}\n`);
    // A pass after an unanswered message is luck, so it is a failure here.
    const unanswered = (text.match(/the page sent no model request\.$/gm) ?? []).length;
    if (unanswered > 0) process.stdout.write(`${name}: ${unanswered} messages got no model request\n`);
    process.stdout.write(`${name}: ${result}\n`);
    failed ||= code !== 0 || unanswered > 0;
  }
} finally {
  for (const { server } of servers) {
    server.close();
    server.closeAllConnections();
  }
}
process.exitCode = failed ? 1 : 0;
