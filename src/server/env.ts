import { z } from "zod";
const schema = z.object({
  DATABASE_URL: z
    .string()
    .startsWith("postgresql://")
    .or(z.string().startsWith("postgres://")),
  NEXTAUTH_SECRET: z.string().min(32),
  NEXTAUTH_URL: z.url(),
});
export function validateEnvironment() {
  const result = schema.safeParse(process.env);
  if (!result.success)
    throw new Error(
      `Missing or invalid server configuration: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  return result.data;
}
