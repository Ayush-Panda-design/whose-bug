import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { rewriteImports } from "../publish.mjs";

const out = path.resolve("dist/main");
const packages = new Map([["@whose-bug/contracts", path.join(out, "lib/contracts/index.js")]]);
const rewrite = (source, file = "site.js") => rewriteImports(source, path.join(out, file), packages);

test("a package name becomes a path from the importing file", () => {
  assert.equal(rewrite('import { a } from "@whose-bug/contracts";\n'), 'import { a } from "./lib/contracts/index.js";\n');
  assert.equal(
    rewrite("export * from '@whose-bug/contracts';\nimport './x.js';\n", "vault/worker.js"),
    "export * from '../lib/contracts/index.js';\nimport './x.js';\n",
  );
  assert.equal(rewrite('const m = await import("@whose-bug/contracts");\n'), 'const m = await import("./lib/contracts/index.js");\n');
});

test("two imports in one file are both rewritten", () => {
  const source = 'import { a } from "@whose-bug/contracts";\nimport { b } from "./b.js";\nexport { c } from "@whose-bug/contracts";\n';
  assert.equal(rewrite(source), 'import { a } from "./lib/contracts/index.js";\nimport { b } from "./b.js";\nexport { c } from "./lib/contracts/index.js";\n');
});

test("a name inside a string or a comment is left alone", () => {
  const source = '// import "@whose-bug/contracts"\nconst text = "@whose-bug/contracts";\n';
  assert.equal(rewrite(source), source);
});

test("the build fails on any other bare import", () => {
  for (const source of ['import x from "lodash";', 'import "node:fs";', 'await import("ajv");', 'export * from "@whose-bug/engine";']) {
    assert.throws(() => rewrite(source), /a browser cannot load the bare import/, source);
  }
});
