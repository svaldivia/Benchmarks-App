// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const betterTailwindcss = require("eslint-plugin-better-tailwindcss");

// Code that runs on the server and may use secrets.
const serverFiles = ["server/**", "app/**/*+api.{ts,tsx}"];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    extends: [betterTailwindcss.configs.recommended],
    settings: {
      "better-tailwindcss": {
        entryPoint: "global.css",
        // NativeWind props that forward classes to a child's className.
        attributes: [
          "className",
          "containerClassName",
          "contentContainerClassName",
        ],
      },
    },
    rules: {
      "better-tailwindcss/enforce-canonical-classes": "error",
      "better-tailwindcss/enforce-consistent-line-wrapping": [
        "warn",
        {
          strictness: "loose",
        },
      ],
      "better-tailwindcss/no-restricted-classes": [
        "warn",
        {
          restrict: [
            {
              pattern: "-\\[\\d+(\\.\\d+)?px\\]$",
              message:
                "Prefer the spacing scale (4px per unit, e.g. pt-[60px] -> pt-15) or a token from global.css. Fine to keep if no scale value matches.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: serverFiles,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/**", "**/server/**"],
              message: "Server code may only be imported by API routes.",
            },
          ],
        },
      ],
    },
  },
  {
    files: serverFiles,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@|\\.\\.?)/(.*/)?auth/(?!constants$)",
              message: "Server code may only import auth/constants.",
            },
          ],
        },
      ],
    },
  },
]);
