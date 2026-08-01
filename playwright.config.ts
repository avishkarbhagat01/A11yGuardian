import path from "node:path";
import { defineConfig } from "@playwright/test";
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.cwd(), ".playwright-browsers");
export default defineConfig({ testDir: "./e2e", use: { baseURL: "http://127.0.0.1:3001" }, webServer: { command: "npm.cmd run dev -- -p 3001", url: "http://127.0.0.1:3001", reuseExistingServer: false } });
