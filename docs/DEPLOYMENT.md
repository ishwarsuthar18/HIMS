# Deploy WardDesk to Neon and Vercel

Production is live at [WardDesk](https://warddesk-ishwarsuthar18.vercel.app) under the owner's `ishwarsuthar18` Vercel account, team `ishwar19`. The connected GitHub repository is `ishwarsuthar18/HIMS`. Neon project `round-union-68063143` in organization `org-restless-river-73582717` supplies the production database. Both migrations and the fictional seed completed successfully on 15 December 2026. No resource was created under the separately connected `indrasuthar07` Vercel account.

`vercel.json` selects Next.js, runs `npm ci` and `npm run build` (including Prisma generation), and places functions in `iad1` near the existing Neon database. Only the four required application variables are configured in Vercel production. Local development retains its separate local database. `neon.ts` records the existing Neon branch services; WardDesk continues to use its existing credentials authentication and Prisma services.

## 1. Create the database

Create a Neon PostgreSQL project in the intended account. Choose a region near the Vercel project. Obtain the pooled application URL and the direct URL from the Neon connection dialog. Both should use TLS (`sslmode=require`). Keep them private.

Use the pooled URL for `DATABASE_URL` (include an appropriate small connection limit for Prisma, for example `connection_limit=5`). Use the direct URL for `DIRECT_URL`. Prisma 6 consumes `directUrl` for migrations. Keep local/test connections separate.

## 2. Apply migrations explicitly

In a trusted local terminal, set `DATABASE_URL` and `DIRECT_URL` for the new hosted database using your environment manager. Verify the hostname and database name before running:

```sh
npm ci
npm run db:generate
npm run db:migrate:deploy
```

Never run `migrate reset`, destructive tests or local setup against this database. Do not run production migrations automatically during a build.

## 3. Create reviewer accounts

Set the five `DEMO_*_PASSWORD` variables privately to unique, strong passwords of at least 12 characters. Set `NEXTAUTH_SECRET` to a random secret of at least 32 characters, and `NEXTAUTH_URL` to the intended HTTPS application origin. Then seed explicitly once:

```sh
npm run db:seed
```

The seed inserts missing fictional records and preserves existing ones. Re-running it does not rotate account passwords. Use Administration to change existing passwords. Share reviewer credentials only through the intended private submission channel.

## 4. Import the repository

Sign into Vercel using the intended account and import `ishwarsuthar18/HIMS`. Select the Next.js framework, repository root directory, Node.js 24, install command `npm ci`, and build command `npm run build`. Keep the default Next.js output directory.

Configure server environment variables:

- `DATABASE_URL`: Neon pooled URL.
- `DIRECT_URL`: Neon direct URL.
- `NEXTAUTH_SECRET`: newly generated secret.
- `NEXTAUTH_URL`: exact deployment origin such as `https://YOUR-PROJECT.vercel.app`.

The running application does not need demo passwords or `POSTGRES_PASSWORD`. Do not expose any variable using a `NEXT_PUBLIC_` prefix. If using preview environments, give each preview the correct origin and an isolated database; do not point unreviewed previews at production data.

Deploy after the migrations finish. If the assigned hostname differs, update `NEXTAUTH_URL` and redeploy. Cookie-authenticated mutations validate Origin against this value, and Auth.js uses secure cookies on HTTPS.

## 5. Verify the deployed app

1. Confirm `/api/health` returns `{"status":"ok","application":"WardDesk"}`. This endpoint checks application reachability, not database readiness.
2. Sign in with the privately seeded Admin account. Confirm live dashboard metrics load; that checks the database connection.
3. Perform the walkthrough in `docs/WALKTHROUGH.md` with a new fictional patient.
4. Verify Reception cannot open `/api/users` or `/api/bills`; verify a Doctor cannot read another doctor's appointment.
5. Check sign-out, mobile layout, printable invoice and summary.
6. Check Vercel runtime logs for application errors without logging clinical data or secrets.
7. Record the exact live URL, commit SHA and private reviewer account instructions in the submission checklist.

The local production build and local browser workflow can be tested without hosting access. A live deployment is only verified after these steps are completed on the intended account.

## Operational notes

- Database indexes and lock ordering are part of correctness; preserve the SQL migrations.
- Neon connection limits should match the chosen plan. Keep the Prisma singleton per server instance; no persistent local files are required.
- Configure managed login/network abuse protection in Vercel in addition to the database email throttle.
- Use restricted database roles and secret storage appropriate to the deployment. The demo does not supply backups, monitoring, retention policy or clinical compliance controls.
- CI deliberately contains no deployment token. GitHub checks run against ephemeral PostgreSQL; deployment remains a separate account-owned action.

References: [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying), [Prisma PostgreSQL](https://www.prisma.io/docs/orm/v6/overview/databases/postgresql), [Vercel Git deployments](https://vercel.com/docs/git).
