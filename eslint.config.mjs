import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
export default defineConfig([
  {
    ignores: [
      "**/.next/**",
      "**/.next-e2e/**",
      "**/.next-build/**",
      "node_modules/**",
      "references/**",
      "outfynd-codex/**",
      "apps/*/next-env.d.ts",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      "**/.next/**",
      "node_modules/**",
      "references/**",
      "outfynd-codex/**",
      "apps/*/next-env.d.ts",
    ],
    rules: {
      "@next/next/no-img-element": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  { settings: { next: { rootDir: ["apps/web/", "apps/seller/"] } } },
]);
