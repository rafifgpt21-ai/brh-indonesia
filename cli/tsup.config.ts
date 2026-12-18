import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    brhid: "src/index.ts",
  },
  format: ["esm"],
  platform: "node",
  target: "node20",
  bundle: true,
  splitting: false,
  sourcemap: false,
  clean: true,
  noExternal: ["commander", "gray-matter", "zod"],
  banner: {
    js: [
      "#!/usr/bin/env node",
      "import { createRequire as __brhidCreateRequire } from 'node:module';",
      "const require = __brhidCreateRequire(import.meta.url);",
    ].join("\n"),
  },
  outExtension() {
    return { js: ".mjs" };
  },
});
