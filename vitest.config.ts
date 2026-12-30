import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Compiles Svelte's runes in .svelte.ts modules, such as the interface language.
  plugins: [svelte()],
  resolve: {
    alias: {
      $lib: fileURLToPath(new URL("./src/lib", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // The first test in a file pays for reading in what it tests, the Word library or storage: past the usual 5 s
    // on a computer just started, which stopped a release (30 December).
    testTimeout: 30_000,
  },
});
