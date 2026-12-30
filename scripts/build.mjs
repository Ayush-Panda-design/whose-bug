// Compiles every package, then publishes each site to dist/<site>/.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { publishSite, sizeOf } from "./publish.mjs";
import { readDeployConfig } from "./serve.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function folders(parent) {
  const full = path.join(root, parent);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(full, entry.name));
}

// Start clean. Otherwise a deleted test would leave a compiled copy that still runs.
for (const folder of [...folders("packages"), ...folders("sites")]) rmSync(path.join(folder, "build"), { recursive: true, force: true });

const tsc = createRequire(import.meta.url).resolve("typescript/lib/tsc.js");
const compiled = spawnSync(process.execPath, [tsc, "-b", root], { stdio: "inherit" });
if (compiled.error) throw compiled.error;
if (compiled.status !== 0) {
  process.stderr.write("build: the compiler reported errors\n");
  process.exit(compiled.status ?? 1);
}

const deployed = readDeployConfig();
const sites = folders("sites");
for (const site of sites) {
  const name = path.basename(site);
  const out = path.join(root, "dist", name);
  const host = deployed[name]?.host;
  if (!host) throw new Error(`deploy.config.json has no entry for ${name}`);
  const warnings = publishSite({ site, out, packagesFolder: path.join(root, "packages"), host });
  for (const warning of warnings) process.stdout.write(`${name}: ${warning.trim()}\n`);
  process.stdout.write(`build: published ${name}, ${Math.round(sizeOf(out) / 1024)} KB\n`);
}
if (sites.length === 0) process.stdout.write("build: compiled, no sites\n");
