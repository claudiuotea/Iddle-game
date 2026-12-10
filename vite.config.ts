import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative paths so the built game also works inside the Capacitor app.
  base: "./",
  build: {
    target: "es2022",
    // Phaser alone is ~1.3 MB minified; the game is loaded from the phone, not the network.
    chunkSizeWarningLimit: 1600,
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // The simulator tests take seconds; the default 5 s fails when the machine is busy (e.g. a big simulation).
    testTimeout: 30_000,
  },
});
