import js from "@eslint/js";

export default [{
  files: ["scripts/**/*.mjs", "e2e/**/*.mjs", "*.config.mjs"],
  languageOptions: {
    globals: Object.fromEntries(["process", "console", "Buffer", "URL", "AbortController", "setTimeout", "clearTimeout", "fetch", "TextDecoder"].map(name => [name, "readonly"])),
  },
  rules: js.configs.recommended.rules,
}];
