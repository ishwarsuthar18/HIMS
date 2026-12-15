import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (existsSync(".env")) {
  console.log(".env already exists; no configuration was changed.");
} else {
  const databasePassword = randomBytes(24).toString("hex");
  const values = {
    DATABASE_URL: `postgresql://warddesk:${databasePassword}@localhost:5433/warddesk`,
    DIRECT_URL: `postgresql://warddesk:${databasePassword}@localhost:5433/warddesk`,
    TEST_DATABASE_URL: `postgresql://warddesk:${databasePassword}@localhost:5433/warddesk_test`,
    POSTGRES_PASSWORD: databasePassword,
    NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
    NEXTAUTH_URL: "http://localhost:3000",
  };
  for (const role of ["ADMIN", "RECEPTION", "DOCTOR", "BILLING", "NURSE"])
    values[`DEMO_${role}_PASSWORD`] = randomBytes(16).toString("hex");
  writeFileSync(
    ".env",
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n",
    { mode: 0o600, flag: "wx" },
  );
  console.log(
    "Created private .env with unique local credentials. Next: docker compose up -d; npm run db:migrate:deploy; npm run db:seed.",
  );
}
