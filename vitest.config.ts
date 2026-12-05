import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

// Reuses vite.config.ts (the "@" alias, the react plugin) instead of duplicating it, so tests
// resolve imports exactly like the real app build.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: true,
      include: ["src/**/*.test.{ts,tsx}"],
      exclude: ["e2e/**", "node_modules/**"],
      restoreMocks: true,
      coverage: {
        provider: "v8",
        reporter: ["text", "html"],
        include: ["src/**"],
        exclude: [
          "src/components/ui/**",
          "src/lib/mockData.ts",
          "src/main.tsx",
          "src/test/**",
          "src/**/*.test.{ts,tsx}",
          "src/vite-env.d.ts",
        ],
        thresholds: {
          // Enforced only on `npm run test:coverage`; kept modest so the suite stays green as
          // features are added incrementally rather than blocking on a big-bang number.
          lines: 65,
          statements: 65,
          functions: 60,
          branches: 55,
        },
      },
    },
  })
);
