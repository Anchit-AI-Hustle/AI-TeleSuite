import js from "@eslint/js";
import ts from "typescript-eslint";
import react from "eslint-plugin-react";
import hooks from "eslint-plugin-react-hooks";
import next from "@next/eslint-plugin-next";
import globals from "globals";

export default [
  { ignores: ["dist/**", ".vercel/**", "coverage/**", ".next/**", ".open-next/**", ".wrangler/**", "node_modules/**", "next-env.d.ts", "scripts/**", "public/**", "worker.js", "demonstration.js"] },

  js.configs.recommended,

  // TypeScript compiler (tsc --noEmit) is the authoritative semantic type gate.
  // Keep ESLint's recommended syntactic rules blocking; the previous type-aware
  // preset produced hundreds of legacy any/unused/promise diagnostics across
  // untouched files, obscuring regressions in changed code.
  ...ts.configs.recommended.map(cfg => ({
    ...cfg,
    files: ["**/*.{ts,tsx}"]
  })),

  {
    files: ["**/*.{ts,tsx,js,jsx,cjs,mjs}"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: { react, "react-hooks": hooks, "@next/next": next, "@typescript-eslint": ts.plugin },
    settings: { react: { version: "detect" } },
    rules: {
      // Core repo rules
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-empty-object-type": "error",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-var": "error",
      "prefer-const": "error",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],

      // React rules
      "react/no-unescaped-entities": "warn",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",

      // Next.js best practices
      "@next/next/no-html-link-for-pages": "off"
    }
  },
  {
    files: ["tests/**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": "off",
      "@typescript-eslint/require-await": "off",
    },
  },
];
