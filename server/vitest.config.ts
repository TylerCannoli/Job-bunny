import { defineConfig } from "vitest/config";
export default defineConfig({ test: { env: { LOG_LEVEL: "silent", AI_PROVIDER: "mock" } } });
