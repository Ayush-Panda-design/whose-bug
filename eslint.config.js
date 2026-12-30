import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const CONTRACTS = "@whose-bug/contracts";
const ENGINE = "@whose-bug/engine";
const INVESTIGATION = "sites/main/src/investigation";

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * One row of the module table in docs/ARCHITECTURE.md, section 3. A file may
 * import only what is listed. An entry that ends in "/" allows everything below it.
 *
 * When two rows match a file, the later row replaces the earlier one.
 */
function mayImport(files, allowed, { typesOnly = false } = {}) {
  const names = allowed.map((name) => (name.endsWith("/") ? `${escape(name)}(?!.*\\.\\.)` : `${escape(name)}$`));
  const patterns = [
    {
      regex: names.length === 0 ? "^" : `^(?!${names.join("|")})`,
      message: `This module may import only: ${allowed.join(", ") || "nothing"}. See docs/ARCHITECTURE.md, section 3.`,
    },
  ];
  if (typesOnly) {
    patterns.push({ regex: `^${escape(CONTRACTS)}$`, allowTypeImports: true, message: "A desk may import only types from contracts." });
  }
  return { files, rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns }] } };
}

/** A desk may use its own files. Climbing out of its folder is how it would reach another site. */
function desk(depth) {
  const climbsOut = `^(?:\\./)?(?:\\.\\./){${depth}}`;
  return {
    files: [`sites/*/${"*/".repeat(depth - 1)}*.{ts,js,mjs}`],
    ignores: ["sites/main/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: climbsOut, message: "A desk imports nothing from outside its own folder. See docs/ARCHITECTURE.md, section 3." },
            { regex: `^${escape(CONTRACTS)}$`, allowTypeImports: true, message: "A desk may import only types from contracts." },
            { regex: "^(?![./])(?!@whose-bug/contracts$)", message: "A desk may import only its own files, and types from contracts." },
          ],
        },
      ],
    },
  };
}

export const importRules = [
  // Contracts files may import each other, and nothing else.
  mayImport(["packages/contracts/src/**/*.ts"], ["./"]),
  mayImport(["packages/engine/src/**/*.ts"], ["./", CONTRACTS]),

  // Main site files that have no row of their own. Only the worker may import the engine,
  // and only the client may start the worker.
  {
    files: ["sites/main/**/*.{ts,js,mjs}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: `^${escape(ENGINE)}$`, message: "Only vault/worker.ts may import the engine." },
            { regex: "(?:^|/)vault/(?!client\\.js$)", message: "vault/client.ts is the only way into the vault." },
          ],
        },
      ],
    },
  },
  // scan.ts is the worker's own scanning code, planned in the Phase 2 prompt.
  mayImport(["sites/main/src/vault/worker.ts"], [CONTRACTS, ENGINE, "./scan.js"]),
  mayImport(["sites/main/src/vault/scan.ts", "sites/main/src/vault/client.ts"], [CONTRACTS]),
  mayImport(["sites/main/test/scan.test.ts"], ["node:assert/strict", "node:test", "../src/vault/scan.js"]),
  mayImport([`${INVESTIGATION}/controller.ts`], ["./", "../vault/client.js"]),
  mayImport(
    ["desks", "consent", "receipts", "statements", "run-log", "report"].map((name) => `${INVESTIGATION}/${name}.ts`),
    [CONTRACTS],
  ),
  mayImport([`${INVESTIGATION}/egress-guard.ts`], ["../vault/client.js"]),
  mayImport([`${INVESTIGATION}/limits.ts`], []),
  mayImport(["sites/main/src/case-facts.ts"], [CONTRACTS]),
  mayImport(["sites/main/src/site-actions.ts"], ["./case-facts.js", "./investigation/report.js", "./runtime/"]),
  mayImport(["sites/main/src/samples/**/*.ts"], ["./", CONTRACTS]),
  mayImport(
    ["sites/main/src/views/**/*.ts", "sites/main/src/ui/**/*.ts"],
    ["./", "../views/", "../ui/", "../investigation/controller.js", "../vault/client.js"],
  ),

  desk(1),
  desk(2),
  desk(3),
  desk(4),

  // An outside developer copies this folder, so nothing in it may need our sites.
  {
    files: ["kit/**/*.{ts,js,mjs}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [{ regex: "(?:^|/)sites(?:/|$)", message: "The kit imports nothing from sites/." }] },
      ],
    },
  },
];

const noConsole = { name: "console", message: "Production code does not log. See docs/ARCHITECTURE.md, section 9." };

export default defineConfig(
  { ignores: ["**/build/", "**/dist/", "**/node_modules/", "vendor/"] },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },

  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      eqeqeq: "error",
    },
  },
  {
    // node:test returns promises that the runner itself waits for.
    files: ["**/test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": [
        "error",
        { allowForKnownSafeCalls: [{ from: "package", package: "node:test", name: ["test", "suite", "describe", "it"] }] },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs}"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    languageOptions: { globals: { process: "readonly", URL: "readonly", Buffer: "readonly", fetch: "readonly", AbortSignal: "readonly", setTimeout: "readonly" } },
    rules: { "no-undef": "error", "no-unused-vars": "error", "prefer-const": "error", "no-var": "error", eqeqeq: "error" },
  },
  {
    // Parts of this one run inside the live page.
    files: ["scripts/check-live.mjs"],
    languageOptions: { globals: { document: "readonly", localStorage: "readonly", Worker: "readonly" } },
  },
  {
    // This one runs inside the test page.
    files: ["tests/e2e/support/harness.js"],
    languageOptions: { globals: { window: "readonly", document: "readonly", location: "readonly", performance: "readonly" } },
  },

  // Static rules from docs/TESTING_STRATEGY.md, section 1.
  {
    files: ["packages/*/src/**/*.ts", "sites/*/src/**/*.ts"],
    rules: { "no-restricted-globals": ["error", noConsole], "no-eval": "error", "no-implied-eval": "off", "@typescript-eslint/no-implied-eval": "error" },
  },
  {
    files: ["packages/engine/src/**/*.ts"],
    rules: {
      "no-restricted-globals": ["error", noConsole, "fetch", "Date", "localStorage"],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "The engine has no randomness." },
        { object: "JSON", property: "parse", message: "Never use JSON.parse on evidence. Use the lossless reader." },
      ],
    },
  },
  {
    files: ["sites/main/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { property: "innerHTML", message: "Insert outside text with textContent only." },
        { property: "outerHTML", message: "Insert outside text with textContent only." },
        { property: "insertAdjacentHTML", message: "Insert outside text with textContent only." },
      ],
    },
  },

  ...importRules,
);
