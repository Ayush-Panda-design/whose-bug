import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkDocs } from "../check-docs.mjs";

function pack(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), "whose-bug-docs-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  return root;
}

const guide = "| Question | Source |\n| --- | --- |\n| What? | `docs/A.md` |\n";

test("this repository has no broken link and no missing document", () => {
  assert.deepEqual(checkDocs(fileURLToPath(new URL("../..", import.meta.url))), []);
});

test("a good pack has no problems", (t) => {
  const root = pack(t, {
    "CLAUDE.md": guide,
    "docs/A.md": "# A\n\n## Two words\n\n## Two words\n\n[self](#two-words-1) [up](../CLAUDE.md) [web](https://example.org/x)\n",
  });
  assert.deepEqual(checkDocs(root), []);
});

test("a broken link, a missing heading and a missing document are each reported", (t) => {
  const root = pack(t, {
    "CLAUDE.md": `${guide}| Why? | \`docs/GONE.md\` |\n`,
    "docs/A.md": "# A\n\n[one](B.md) [two](#nowhere)\n",
  });
  assert.deepEqual(checkDocs(root), [
    "docs/A.md: broken link B.md",
    "docs/A.md: no heading for #nowhere",
    "CLAUDE.md: docs/GONE.md is missing",
  ]);
});

test("links inside code are examples, and vendored documents are not ours to check", (t) => {
  const root = pack(t, {
    "CLAUDE.md": guide,
    "docs/A.md": "# A\n\n`[x](no.md)`\n\n```md\n[y](no.md)\n```\n",
    "vendor/README.md": "[z](no.md)\n",
  });
  assert.deepEqual(checkDocs(root), []);
});
