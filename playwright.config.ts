import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith("_test"))
  throw new Error(
    "Browser tests require a dedicated TEST_DATABASE_URL ending in _test.",
  );
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: "http://localhost:3001",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 3001",
    url: "http://localhost:3001/api/health",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      DATABASE_URL: testUrl,
      DIRECT_URL: testUrl,
      NEXTAUTH_URL: "http://localhost:3001",
    },
  },
});
