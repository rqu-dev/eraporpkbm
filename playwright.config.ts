import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  expect: { timeout: 15000 },
  use: { baseURL: "http://localhost:3101", trace: "retain-on-failure", viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: "npm.cmd run build && npx.cmd next start --hostname 127.0.0.1 --port 3101",
    url: "http://localhost:3101",
    reuseExistingServer: false,
    timeout: 120000,
    env: { DATABASE_PATH: `data/e2e-${Date.now()}.sqlite`, NEXT_TELEMETRY_DISABLED: "1" }
  }
});
