# Verification record

Executed locally on 15 December 2026 with Node.js 24.15.0, PostgreSQL 18 in Docker, Next.js 16.5.1 and Chromium through Playwright. All records used for testing were fictional.

| Check | Result |
|---|---|
| Clean `npm ci` from lockfile | Passed |
| Prisma generation | Passed |
| Migrations on initially empty local and isolated test databases | Passed; both SQL migrations applied |
| Seed and non-destructive rerun | Passed; existing scenarios preserved |
| ESLint | Passed, no errors or warnings |
| TypeScript / Next.js route generation | Passed |
| Vitest unit tests | 8 passed |
| PostgreSQL integration tests | 7 passed |
| Playwright browser tests | 5 passed |
| Production build | Passed |
| Dependency audit during clean install | 0 reported vulnerabilities |
| Secret scan of tracked files and commit history | No configured local secrets found |
| Planning files | AGENTS.md and IMPLEMENTATION_PLAN.md ignored and absent from commit history |

## Database scenarios

Tests run against a separate database whose name ends in `_test`. They cover concurrent UHID creation; unauthorized registration; inaccessible patient records; competing appointment bookings; assigned-doctor access; atomic consultation completion; duplicate consultation rejection; competing bed allocations; occupied-bed manual-change rejection; duplicate active admission and rollback; partial/idempotent payments; overpayment and concurrent settlement; blocking discharge without billing or with dues; settled discharge; bed release; duplicate discharge; closed-bill protection; and a new invoice racing with discharge.

## Browser scenarios

1. Register a unique patient, book a real available slot, check in, complete consultation with a prescription, admit and allocate a bed, reject a second patient's competing allocation, add room/service charges, verify invoice total, prepare summary, block unpaid discharge, record partial/full payment, finalise discharge, verify released bed/history and sign out.
2. Reception and Doctor direct API restrictions, blocked cross-doctor appointment access, missing-Origin rejection, and protected administration routes.
3. Mobile navigation and patient directory at 390 × 844, with no document-level horizontal overflow.
4. Administration department creation, report CSV, outstanding filtering, Billing lookup access, Nurse restrictions and occupied-bed protection.
5. Account deactivation revokes an already authenticated session and blocks subsequent login.

The journey and module smoke tests collect uncaught page errors; none remained in their successful runs. Expected API conflicts (such as unpaid discharge) are exercised and shown as user-facing errors.

## Hosted verification — 15 December 2026

- Production: [WardDesk](https://warddesk-ishwarsuthar18.vercel.app), Vercel account `ishwarsuthar18`, team `ishwar19`; initial verified application commit `e8b36e3`.
- Vercel Git-triggered build: Ready. Public `/api/health`: HTTP 200 with the expected WardDesk response.
- Requested Neon project: both SQL migrations applied to the initially empty public schema; fictional seed completed successfully.
- Four Playwright scenarios passed against the public HTTPS origin: administration/reports/billing/nurse access; complete registration, appointment, consultation, admission, invoice, partial/full payment and discharge; Reception/Doctor API restrictions; mobile navigation and layout.
- Live journey confirmed occupied-bed conflict rejection, unpaid-discharge rejection, bed release and retained clinical history. All test records are fictional and remain available for review.
- Browser scenarios reported no uncaught page errors. Vercel production runtime error query returned zero records during verification.
- Production credentials are stored privately outside Git; local development database configuration was restored separately.

## Remaining external verification

- GitHub Actions passed for `695fd12`; the deployment configuration commit's run was still in progress when these results were recorded.
- The assignment PDF was not present. PDF-specific deliverables could not be independently compared with the pasted brief.
- This is a functional evaluation MVP, not a clinical compliance or penetration-test certification. See README limitations.

The Prisma 6 seed configuration emits a future-major-version deprecation notice. Vitest emits a configuration-loader migration notice. Neither disables checks or affects the successful test results.
