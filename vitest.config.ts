import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import "dotenv/config";
const integration = process.argv.some((arg) =>
  arg.includes("tests/integration"),
);
if (integration) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith("_test"))
    throw new Error(
      "Integration tests require a dedicated database ending in _test.",
    );
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
}
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { testTimeout: 20000, fileParallelism: false },
});
