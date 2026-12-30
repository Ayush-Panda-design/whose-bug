/**
 * The vault worker. In Phase 1 it only answers `ping`, so that its policy can be tested on
 * the real hosts before any evidence exists. Its script's own response header,
 * `default-src 'none'; script-src 'self'`, is what keeps it off the network.
 */
export {};

addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  const { id, type } = (typeof data === "object" && data !== null ? data : {}) as { id?: unknown; type?: unknown };
  if (typeof id !== "number") return;
  postMessage(type === "ping" ? { id, ok: true, value: null } : { id, ok: false, code: "unknown-message" });
});
