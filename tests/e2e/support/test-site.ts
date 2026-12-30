// Throwaway sites for browser tests. Each one has its own port, so its own origin, and
// records every request that reaches it.
import { readFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { documentedPolicies, forLocalSites } from "../../../scripts/policies.mjs";

const RUNTIME = fileURLToPath(new URL("../../../vendor/skills/agentify-website/runtime/", import.meta.url));
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

export interface Reply {
  readonly body: string;
  readonly status?: number;
  readonly headers?: Readonly<Record<string, string>>;
}
/** Accepts the connection and never answers. */
export const SILENT = Symbol("silent");
export type Route = string | Reply | typeof SILENT | ((request: Received) => Reply | undefined);

export interface Received {
  readonly method: string;
  readonly path: string;
  readonly body: string;
}

export interface TestSite {
  readonly origin: string;
  readonly host: string;
  /** Every request, oldest first. */
  readonly requests: readonly Received[];
  close(): Promise<void>;
}

export type Files = Readonly<Record<string, Route>>;

/** The documented main page policy, plus local desks. */
export const LOCAL_PAGE_POLICY = forLocalSites(documentedPolicies().mainPage);

async function runtimeFile(pathname: string): Promise<Reply | undefined> {
  const file = path.resolve(RUNTIME, `.${pathname.slice("/runtime".length)}`);
  if (!file.startsWith(RUNTIME)) return undefined;
  try {
    return { body: await readFile(file, "utf8") };
  } catch {
    return undefined;
  }
}

/** Starts a site. `files` gets the site's own origin, which its card and network may need. */
export async function startSite(files: (origin: string) => Files, pagePolicy = LOCAL_PAGE_POLICY): Promise<TestSite> {
  const requests: Received[] = [];
  let served: Files = {};

  const answer = async (request: http.IncomingMessage, response: http.ServerResponse): Promise<void> => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const received: Received = {
      method: request.method ?? "",
      path: new URL(request.url ?? "/", "http://localhost").pathname,
      body: Buffer.concat(chunks).toString("utf8"),
    };
    requests.push(received);

    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
    if (received.method === "OPTIONS") {
      response.writeHead(204, cors).end();
      return;
    }
    let route = served[received.path];
    if (route === SILENT) return;
    if (typeof route === "function") route = route(received);
    const reply = typeof route === "string" ? { body: route } : (route ?? (received.path.startsWith("/runtime/") ? await runtimeFile(received.path) : undefined));
    if (!reply) {
      response.writeHead(404, { "Content-Type": "text/plain", ...cors }).end("Not found");
      return;
    }
    const type = TYPES[path.extname(received.path)] ?? "text/html; charset=utf-8";
    const policy: Record<string, string> = type.startsWith("text/html") && !received.path.startsWith("/bridge/") ? { "Content-Security-Policy": pagePolicy } : {};
    response.writeHead(reply.status ?? 200, { "Content-Type": type, "Cache-Control": "no-store", ...cors, ...policy, ...reply.headers }).end(reply.body);
  };

  const server = http.createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      response.writeHead(500).end(String(error));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "localhost", resolve);
  });
  const host = `localhost:${(server.address() as AddressInfo).port}`;
  const origin = `http://${host}`;
  served = files(origin);

  return {
    origin,
    host,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
