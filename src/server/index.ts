import nextEnv from "@next/env";
import { logger } from "@/lib/logger";

nextEnv.loadEnvConfig(process.cwd());

try {
  // Complete Next's Node setup before evaluating any application imports.
  await import("next/dist/server/node-environment.js");
  await import("./runtime");
} catch (error) {
  logger.error("App", "[Server] Bootstrap failed:", error);
  process.exitCode = 1;
}
