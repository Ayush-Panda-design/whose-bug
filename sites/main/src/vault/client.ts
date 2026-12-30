/**
 * The page's only way to the vault. Every call settles, and none throws: the answer is a value
 * or a code.
 */
import type { VaultCode, VaultContract, VaultMessageType, VaultReply } from "@whose-bug/contracts";

export type VaultAnswer<Value> = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly code: VaultCode };

type Request<Type extends VaultMessageType> = VaultContract[Type]["request"];
type Answer<Type extends VaultMessageType> = Promise<VaultAnswer<VaultContract[Type]["reply"]>>;

export interface Vault {
  /** Hands the evidence over. The bytes move to the vault, so the caller's arrays are empty afterwards. */
  load(request: Request<"load">): Answer<"load">;
  run(request: Request<"run">): Answer<"run">;
  window(request: Request<"window">): Answer<"window">;
  scan(request: Request<"scan">): Answer<"scan">;
  /** Ends any work at once and destroys the evidence. Every waiting call is answered with `cleared`. */
  clear(): void;
}

/** The vault stops a case after 5 seconds itself. This is only for a vault that no longer answers. */
const NO_ANSWER_MS = 10_000;

export function createVault(): Vault {
  let worker: Worker | null = null;
  let lastId = 0;
  const waiting = new Map<number, (answer: VaultAnswer<never>) => void>();

  function stop(code: VaultCode): void {
    worker?.terminate();
    worker = null;
    const all = [...waiting.values()];
    waiting.clear();
    for (const settle of all) settle({ ok: false, code });
  }

  function start(): Worker {
    const started = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    started.onmessage = ({ data }: MessageEvent<VaultReply<never>>) => {
      // An answer that nobody waits for any more is dropped.
      const settle = waiting.get(data.id);
      waiting.delete(data.id);
      settle?.(data.ok ? { ok: true, value: data.value } : { ok: false, code: data.code });
    };
    const fail = (): void => {
      if (worker === started) stop("vault-failed");
    };
    started.onerror = fail;
    started.onmessageerror = fail;
    return started;
  }

  function ask<Type extends VaultMessageType>(type: Type, request: Request<Type>, move: Transferable[] = []): Answer<Type> {
    const target = (worker ??= start());
    lastId += 1;
    const id = lastId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        resolve({ ok: false, code: "timed-out" });
      }, NO_ANSWER_MS);
      waiting.set(id, (answer) => {
        clearTimeout(timer);
        resolve(answer);
      });
      target.postMessage({ ...request, id, type }, move);
    });
  }

  return {
    load(request) {
      const bodies = [request.received, ...(request.senderCopy ? [request.senderCopy] : []), ...request.captures.map(({ bytes }) => bytes)];
      // Two arrays can share one buffer, and a buffer can move only once.
      return ask("load", request, [...new Set(bodies.map(({ buffer }) => buffer as ArrayBuffer))]);
    },
    run: (request) => ask("run", request),
    window: (request) => ask("window", request),
    scan: (request) => ask("scan", request),
    clear() {
      stop("cleared");
    },
  };
}
