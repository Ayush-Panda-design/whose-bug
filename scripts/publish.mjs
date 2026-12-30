// Turns one compiled site into the folder that a host serves. Browsers cannot resolve a name
// such as "@whose-bug/contracts", so packages are copied in and those names become paths.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { addressesOf, headersFor, parseHeaders } from "./headers.mjs";

const KIT = fileURLToPath(new URL("../vendor/skills/agentify-website/", import.meta.url));
/** Source and tool files. Everything else in a site's folder is published as it is. */
const NOT_PUBLISHED = /^(?:src|test|build|node_modules|package\.json|tsconfig\.json|.*\.hocon)$/;

export function filesIn(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

/**
 * Rewrites the imports of one module. `packages` maps a package name to its published entry
 * file. Any other bare import stops the build, because no browser could load it.
 */
export function rewriteImports(source, file, packages) {
  let text = source;
  // From the end, so earlier positions stay right.
  for (const { fileName, pos, end } of ts.preProcessFile(source, true, true).importedFiles.toReversed()) {
    if (/^\.{0,2}\//.test(fileName)) continue;
    const entry = packages.get(fileName);
    if (!entry) throw new Error(`${file}: a browser cannot load the bare import "${fileName}"`);
    let target = path.relative(path.dirname(file), entry).replaceAll("\\", "/");
    if (!target.startsWith(".")) target = `./${target}`;
    // The positions include the quotes in some versions of the compiler and not in others.
    const quoted = /["']/.test(source[pos] ?? "");
    text = text.slice(0, quoted ? pos + 1 : pos) + target + text.slice(quoted ? end + 1 : end);
    if (!text.includes(`"${target}"`) && !text.includes(`'${target}'`)) throw new Error(`${file}: could not rewrite "${fileName}"`);
  }
  return text;
}

function copyModules(from, to) {
  for (const file of filesIn(from)) {
    if (!file.endsWith(".js")) continue;
    const target = path.join(to, path.relative(from, file));
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(file, target);
  }
}

/** Publishes one site to `out`, and returns the kit's warnings. */
export function publishSite({ site, out, packagesFolder, host }) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(site)) {
    if (!NOT_PUBLISHED.test(name)) cpSync(path.join(site, name), path.join(out, name), { recursive: true });
  }
  copyModules(path.join(site, "build/src"), out);

  // Only packages that the site really imports are published.
  const packages = new Map();
  const queue = filesIn(out).filter((file) => file.endsWith(".js"));
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    const source = readFileSync(file, "utf8");
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      const name = /^@whose-bug\/([a-z]+)$/.exec(fileName)?.[1];
      if (!name || packages.has(fileName)) continue;
      const compiled = path.join(packagesFolder, name, "build/src");
      if (!existsSync(path.join(compiled, "index.js"))) continue;
      const folder = path.join(out, "lib", name);
      copyModules(compiled, folder);
      packages.set(fileName, path.join(folder, "index.js"));
      queue.push(...filesIn(folder));
    }
    writeFileSync(file, rewriteImports(source, file, packages));
  }

  cpSync(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  const warnings = buildNetwork(site, out);
  checkHeaders(out, host);
  return warnings;
}

/** Works out the headers of every published address, which fails on rules that the host cannot apply. */
function checkHeaders(out, host) {
  const rules = parseHeaders(readFileSync(path.join(out, "_headers"), "utf8"));
  for (const file of filesIn(out)) for (const address of addressesOf(path.relative(out, file))) headersFor(host, rules, address);
}

/** Runs the kit's own build. It writes the network file, the discovery files and the bridge. */
function buildNetwork(site, out) {
  const hocon = readdirSync(site).filter((name) => name.endsWith(".hocon"));
  if (hocon.length !== 1) throw new Error(`${site}: expected one .hocon file, found ${hocon.length}`);
  const args = [
    path.join(KIT, "scripts/build_network.mjs"),
    path.join(site, hocon[0]),
    ...["--manifest", path.join(out, "agent-manifest.json")],
    ...["--runtime", path.join(out, "runtime")],
    ...["--out", path.join(out, hocon[0].replace(/\.hocon$/, ".network.json"))],
  ];
  for (const extra of [[], ["--check"]]) {
    const run = spawnSync(process.execPath, [...args, ...extra], { encoding: "utf8" });
    if (run.error) throw run.error;
    if (run.status !== 0) throw new Error(`The kit's build refused ${path.basename(site)}:\n${run.stdout}${run.stderr}`);
    if (extra.length > 0) return `${run.stdout}${run.stderr}`.split(/\r?\n/).filter((line) => /warning/i.test(line));
  }
  return [];
}

export const sizeOf = (folder) => filesIn(folder).reduce((total, file) => total + statSync(file).size, 0);
