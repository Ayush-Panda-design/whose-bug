// Checks that every relative link in our own documents resolves, and that every
// document named in the CLAUDE.md table exists.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKIP = new Set([".git", "node_modules", "build", "dist", "vendor"]);

function markdownFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : markdownFiles(full);
    return entry.name.endsWith(".md") ? [full] : [];
  });
}

/** Code blocks and inline code are examples, not links. */
const withoutCode = (text) => text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");

/** The anchors GitHub gives to headings, including the -1, -2 suffixes of repeated ones. */
function anchors(text) {
  const seen = new Map();
  const result = new Set();
  for (const [, heading] of text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const words = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    const slug = words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    result.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return result;
}

/** Returns one line of text for each problem, or an empty list. */
export function checkDocs(root) {
  const problems = [];
  const files = markdownFiles(root);
  const name = (file) => path.relative(root, file).split(path.sep).join("/");

  for (const file of files) {
    const text = withoutCode(readFileSync(file, "utf8"));
    for (const [, target] of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      const [link, fragment] = target.split("#", 2);
      const full = link === "" ? file : path.resolve(path.dirname(file), decodeURIComponent(link));
      if (!existsSync(full)) problems.push(`${name(file)}: broken link ${target}`);
      else if (fragment && full.endsWith(".md") && !anchors(readFileSync(full, "utf8")).has(fragment)) {
        problems.push(`${name(file)}: no heading for ${target}`);
      }
    }
  }

  const guide = path.join(root, "CLAUDE.md");
  if (!existsSync(guide)) return [...problems, "CLAUDE.md: missing"];
  const rows = readFileSync(guide, "utf8").split("\n").filter((line) => line.startsWith("|"));
  const documents = rows.flatMap((row) => [...row.matchAll(/`(docs\/[^`]+)`/g)].map((match) => match[1]));
  if (documents.length === 0) problems.push("CLAUDE.md: its table names no documents");
  for (const document of documents) {
    const full = path.join(root, document);
    if (!existsSync(full)) problems.push(`CLAUDE.md: ${document} is missing`);
    else if (document.endsWith("/") !== statSync(full).isDirectory()) problems.push(`CLAUDE.md: ${document} is not the right kind of file`);
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const problems = checkDocs(root);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) process.exit(1);
  process.stdout.write(`check-docs: ${markdownFiles(root).length} documents, no broken links, none missing\n`);
}
