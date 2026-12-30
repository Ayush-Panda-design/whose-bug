// Checks every vendored file against vendor/UPSTREAM.json. A changed, missing or
// extra file fails. Never edit vendor/ by hand.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RECORD = "UPSTREAM.json";

/** Every path below the folder, with forward slashes. Links are listed, and never followed. */
function listFiles(folder, prefix = "") {
  return readdirSync(path.join(folder, prefix), { withFileTypes: true }).flatMap((entry) => {
    const name = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    return entry.isDirectory() ? listFiles(folder, name) : [name];
  });
}

/** Returns one line of text for each problem, or an empty list. */
export function verifyVendor(folder) {
  const recordPath = path.join(folder, RECORD);
  if (!existsSync(recordPath)) return [`${RECORD}: missing`];

  let record;
  try {
    record = JSON.parse(readFileSync(recordPath, "utf8"));
  } catch {
    return [`${RECORD}: not valid JSON`];
  }
  const files = record?.files;
  if (typeof files !== "object" || files === null || Object.keys(files).length === 0) return [`${RECORD}: lists no files`];

  const expected = new Map(Object.entries(files));
  const problems = [];
  for (const name of listFiles(folder)) {
    if (name === RECORD) continue;
    const sha256 = expected.get(name);
    if (sha256 === undefined) problems.push(`extra: ${name}`);
    else if (createHash("sha256").update(readFileSync(path.join(folder, name))).digest("hex") !== sha256) problems.push(`changed: ${name}`);
    expected.delete(name);
  }
  for (const name of expected.keys()) problems.push(`missing: ${name}`);
  return problems.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = fileURLToPath(new URL("../vendor", import.meta.url));
  const problems = verifyVendor(folder);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) {
    process.stderr.write("verify-vendor: vendor/ does not match UPSTREAM.json\n");
    process.exit(1);
  }
  const { commit, files } = JSON.parse(readFileSync(path.join(folder, RECORD), "utf8"));
  process.stdout.write(`verify-vendor: ${Object.keys(files).length} files match upstream ${commit.slice(0, 7)}\n`);
}
