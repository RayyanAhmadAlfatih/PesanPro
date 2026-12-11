import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Pin the React version instead of letting eslint-plugin-react resolve it
  // from disk. That lookup walks up to the workspace root, which fails on
  // machines where the project sits inside a OneDrive reparse point.
  // Keep this in step with `dependencies.react` in package.json.
  {
    settings: { react: { version: "19.2.3" } },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Untracked duplicate copy of the repository. It is not part of the app
    // and would otherwise be linted twice with stale code.
    "pure/**",
    // Build directories left behind by failed or partial builds. They are
    // generated output, not source, and linting them can exhaust the heap.
    // Both patterns are needed: ".next.*" only matches ".next.<something>",
    // so a directory named ".next-stale-*" slipped through and ESLint tried
    // to lint 27k generated files until it ran out of memory.
    ".next.*/**",
    ".next-*/**",
    ".qa-tmp/**",
  ]),
]);

export default eslintConfig;
