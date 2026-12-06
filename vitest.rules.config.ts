import { defineConfig } from "vitest/config";

// Firestore security-rules tests. Requires the Firestore emulator on
// localhost:8180 (`npm run emulators` or `npm run emulators:docker`).
export default defineConfig({
  test: {
    include: ["tests/**/*.rules.test.ts"],
    environment: "node",
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
