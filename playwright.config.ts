import { defineConfig, devices, type ReporterDescription } from "@playwright/test";

const baseURL = "http://127.0.0.1:3000";

const reporters: ReporterDescription[] = [
  ["html", { open: "never" }],
  ["json", { outputFile: "test-results/results.json" }],
  process.env.CI ? ["line"] : ["list"],
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: reporters,
  projects: [
    { name: "smoke", grepInvert: /@deep/ },
    { name: "deep", grep: /@deep/ },
  ],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run start",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.E2E_SUPABASE_URL ?? "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.E2E_SUPABASE_ANON_KEY ?? "",
      SUPABASE_SECRET_KEY: process.env.E2E_SUPABASE_SERVICE_KEY ?? "",
      CREATOR_EMAIL: process.env.E2E_CREATOR_EMAIL ?? "creator@example.com",
      NEXT_PUBLIC_SITE_URL: baseURL,
    },
  },
});
