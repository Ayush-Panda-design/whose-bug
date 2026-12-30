// Compiles every package, then publishes each site to dist/<site>/.
// Phase 0 has no sites, so it compiles and says so.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function folders(parent) {
  const full = path.join(root, parent);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(full, entry.name));
}

// Start clean. Otherwise a deleted test would leave a compiled copy that still runs.
for (const folder of folders("packages")) rmSync(path.join(folder, "build"), { recursive: true, force: true });

const tsc = createRequire(import.meta.url).resolve("typescript/lib/tsc.js");
const compiled = spawnSync(process.execPath, [tsc, "-b", root], { stdio: "inherit" });
if (compiled.error) throw compiled.error;
if (compiled.status !== 0) {
  process.stderr.write("build: the compiler reported errors\n");
  process.exit(compiled.status ?? 1);
}

const sites = folders("sites");
if (sites.length > 0) {
  // Publishing arrives with the first site, in Phase 1. Failing is better than a build that skips a site.
  process.stderr.write(`build: publishing sites is not implemented yet (${sites.map((site) => path.basename(site)).join(", ")})\n`);
  process.exit(1);
}
process.stdout.write("build: compiled, no sites\n");
