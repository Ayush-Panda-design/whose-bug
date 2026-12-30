// Runs the judges' script on every built site, served on this computer with its real headers.
// It sends no real model request. That one belongs to check:live.
import { judge } from "./judge.mjs";
import { serveAll } from "./serve.mjs";

const servers = await serveAll();
let failed = false;
try {
  const results = await Promise.all(servers.map(async ({ name, address }) => ({ name, ...(await judge(`${address}/`, { local: true })) })));
  for (const { name, code, text, result } of results) {
    if (code !== 0) process.stdout.write(`${text}\n`);
    for (const line of text.split(/\r?\n/)) if (/^\s*WARN\b/.test(line)) process.stdout.write(`${name}: ${line.trim()}\n`);
    process.stdout.write(`${name}: ${result}\n`);
    failed ||= code !== 0;
  }
} finally {
  for (const { server } of servers) {
    server.close();
    server.closeAllConnections();
  }
}
process.exitCode = failed ? 1 : 0;
