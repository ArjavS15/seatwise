import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the real FastAPI backend and PostgreSQL, not mocks.
 *
 * Both servers are started automatically (or reused if already running). The API runs on
 * 8010 to avoid colliding with other local services, and the Vite dev server proxies to it.
 *
 * Note: these tests write to the development database. Events and accounts they create are
 * named with a unique run identifier so repeated runs never collide.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command:
        "..\\backend\\.venv\\Scripts\\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010 --log-level warning",
      cwd: "../backend",
      url: "http://127.0.0.1:8010/api/health",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "npm run dev",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      timeout: 120_000,
      env: { VITE_PROXY_TARGET: "http://127.0.0.1:8010" },
    },
  ],
});
