// Runs the judges' own script, unchanged, on one site.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findBrowser } from "./browser.mjs";

const CHECK = fileURLToPath(new URL("../vendor/conformance/check_site.mjs", import.meta.url));
const KEY_NAME = /^CONFORMANCE_\w*API_KEY$/;

/**
 * Resolves to the exit code, the last line and the report. With `real: false`, any model key in
 * the environment is left out, so nothing is sent to a model service.
 */
export function judge(address, { local = false, real = false } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => real || !KEY_NAME.test(name)));
  const args = [CHECK, address, "--chrome", findBrowser().path, ...(local ? ["--local-site"] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env, windowsHide: true });
    let report = "";
    let progress = "";
    child.stdout.on("data", (chunk) => (report += chunk));
    child.stderr.on("data", (chunk) => (progress += chunk));
    child.once("error", reject);
    child.once("close", (code) => {
      const text = `${progress}${report}`;
      // The check removes keys from what it prints. This makes sure before anything is saved.
      const leaked = Object.entries(process.env).some(([name, value]) => KEY_NAME.test(name) && value && text.includes(value));
      if (leaked) reject(new Error("The report holds a model key, so it was not shown or saved."));
      else resolve({ code, text, result: text.trimEnd().split(/\r?\n/).at(-1) ?? "" });
    });
  });
}

export const hasModelKey = () => Object.entries(process.env).some(([name, value]) => KEY_NAME.test(name) && Boolean(value));
