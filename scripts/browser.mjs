// Finds the browser that the tests and the judges' check run in. Chrome is the one the judges
// use. Edge is the same engine, and stands in until Chrome is installed.
import { existsSync } from "node:fs";

function candidates(env) {
  const windows = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean);
  return [
    ...windows.map((base) => ({ name: "Google Chrome", path: `${base}\\Google\\Chrome\\Application\\chrome.exe` })),
    { name: "Google Chrome", path: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" },
    { name: "Google Chrome", path: "/usr/bin/google-chrome" },
    ...windows.map((base) => ({ name: "Microsoft Edge", path: `${base}\\Microsoft\\Edge\\Application\\msedge.exe` })),
  ];
}

/** Returns `{ name, path }`. The CHROME variable wins, as it does in the judges' check. */
export function findBrowser(env = process.env, exists = existsSync) {
  if (env.CHROME) {
    if (!exists(env.CHROME)) throw new Error(`CHROME names a file that does not exist: ${env.CHROME}`);
    return { name: "The browser named by CHROME", path: env.CHROME };
  }
  const found = candidates(env).find((candidate) => exists(candidate.path));
  if (!found) throw new Error("No Google Chrome found. Install it, or set the CHROME variable to its path.");
  return found;
}
