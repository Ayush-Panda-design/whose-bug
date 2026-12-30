// Serves every built site on its own local port, so each has its own origin, with the
// headers and address rules of the host it will live on.
import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { headersFor, parseHeaders } from "./headers.mjs";
import { forLocalSites } from "./policies.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

export function readDeployConfig() {
  return JSON.parse(readFileSync(path.join(root, "deploy.config.json"), "utf8")).sites;
}

/** Finds what one address returns: a file, a redirect or nothing. */
export function resolveAddress(folder, pathname, host) {
  const file = path.resolve(folder, `.${pathname}`);
  if (file !== path.resolve(folder) && !file.startsWith(path.resolve(folder) + path.sep)) return { status: 404 };
  const isFile = (name) => existsSync(name) && statSync(name).isFile();
  if (host === "cloudflare-pages" && pathname.endsWith(".html") && isFile(file)) {
    return { status: 308, location: pathname.replace(/(?:\/index)?\.html$/, (end) => (end.startsWith("/") ? "/" : "")) };
  }
  if (pathname.endsWith("/")) return isFile(path.join(file, "index.html")) ? { status: 200, file: path.join(file, "index.html") } : { status: 404 };
  if (isFile(file)) return { status: 200, file };
  if (isFile(`${file}.html`)) return { status: 200, file: `${file}.html` };
  return { status: 404 };
}

export function siteServer(folder, host) {
  const rulesFile = path.join(folder, "_headers");
  const rules = existsSync(rulesFile) ? parseHeaders(readFileSync(rulesFile, "utf8")) : [];
  return http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    } catch {
      response.writeHead(400).end("Bad request");
      return;
    }
    // The hosts do not publish this file either.
    const found = pathname === "/_headers" ? { status: 404 } : resolveAddress(folder, pathname, host);
    const headers = headersFor(host, rules, pathname);
    const policy = headers["content-security-policy"];
    if (policy) headers["content-security-policy"] = forLocalSites(policy);
    // Local files change with every build.
    headers["cache-control"] = "no-store";
    if (found.location) {
      response.writeHead(found.status, { ...headers, location: found.location }).end();
      return;
    }
    const missing = path.join(folder, "404.html");
    const file = found.file ?? (existsSync(missing) ? missing : null);
    if (!file) {
      response.writeHead(404, headers).end("Not found");
      return;
    }
    response.writeHead(found.status, { ...headers, "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    response.end(request.method === "HEAD" ? undefined : readFileSync(file));
  });
}

/** Starts every site in deploy.config.json. Fails if one is not built or a port is taken. */
export async function serveAll() {
  const servers = [];
  for (const [name, { host, port }] of Object.entries(readDeployConfig())) {
    const folder = path.join(root, "dist", name);
    if (!existsSync(folder)) throw new Error(`dist/${name} does not exist. Run npm run build first.`);
    const server = siteServer(folder, host);
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "localhost", resolve);
    });
    servers.push({ name, address: `http://localhost:${port}`, server });
  }
  return servers;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { name, address } of await serveAll()) process.stdout.write(`${name}: ${address}/\n`);
}
