import { getServerSession, type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { validateEnvironment } from "./env";
import { can, DomainError, type Permission, type Role } from "@/lib/domain";
export const authOptions: NextAuthOptions = {
  secret: validateEnvironment().NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      id: "guest",
      name: "Read-only demo",
      credentials: {},
      async authorize() {
        return { id: "demo-guest", name: "Guest" };
      },
    }),
    Credentials({
      name: "WardDesk",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = z
          .object({
            email: z.email().max(254),
            password: z
              .string()
              .min(1)
              .max(72)
              .refine((value) => new TextEncoder().encode(value).length <= 72),
          })
          .safeParse(credentials);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase().trim();
        const key = createHash("sha256").update(email).digest("hex");
        const attempts = await db.$queryRaw<
          { attempts: number }[]
        >`INSERT INTO "LoginAttempt" ("key","attempts","resetAt") VALUES (${key},1,NOW()+INTERVAL '15 minutes') ON CONFLICT ("key") DO UPDATE SET "attempts"=CASE WHEN "LoginAttempt"."resetAt"<NOW() THEN 1 ELSE "LoginAttempt"."attempts"+1 END, "resetAt"=CASE WHEN "LoginAttempt"."resetAt"<NOW() THEN NOW()+INTERVAL '15 minutes' ELSE "LoginAttempt"."resetAt" END RETURNING "attempts"`;
        if (attempts[0].attempts > 10) return null;
        const user = await db.user.findUnique({ where: { email } });
        const match = await compare(
          parsed.data.password,
          user?.passwordHash ??
            "$2b$12$9BduMjeVyrD8wZ5Wk4kSkOTalE8lo0iHQnk5yrm1aKG1yqtw9HYtK",
        );
        if (!user?.active || !match) return null;
        await db.loginAttempt.deleteMany({ where: { key } });
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        token.sub = user.id;
        token.guest = account?.provider === "guest";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.guest = token.guest === true;
      }
      return session;
    },
  },
};
export type Actor = {
  id: string;
  name: string;
  role: Role;
  doctorId: string | null;
};
export async function currentUser(): Promise<Actor | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  if (session.user.guest)
    return { id: "demo-guest", name: "Guest", role: "GUEST", doctorId: null };
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    include: { doctor: true },
  });
  return user?.active
    ? {
        id: user.id,
        name: user.name,
        role: user.role,
        doctorId: user.doctor?.id ?? null,
      }
    : null;
}
export async function requireUser(permission?: Permission) {
  const user = await currentUser();
  if (!user) throw new DomainError("Sign in to continue.", 401);
  if (permission && !can(user.role, permission))
    throw new DomainError("You do not have permission for this action.", 403);
  return user;
}
export function authorize(actor: Actor, permission: Permission) {
  if (!can(actor.role, permission))
    throw new DomainError("You do not have permission for this action.", 403);
}
export function assigned(actor: Actor, doctorId: string) {
  if (actor.role === "DOCTOR" && actor.doctorId !== doctorId)
    throw new DomainError("This record is not assigned to you.", 403);
}
