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

## Remaining external verification

- Hosting was intentionally left for the owner's `ishwarsuthar18` account. No hosted Neon database or Vercel deployment was created or verified.
- GitHub Actions is configured; the local equivalents were executed. Check the actual repository Actions run after pushing before claiming hosted CI success.
- The assignment PDF was not present. PDF-specific deliverables could not be independently compared with the pasted brief.
- This is a functional evaluation MVP, not a clinical compliance or penetration-test certification. See README limitations.

The Prisma 6 seed configuration emits a future-major-version deprecation notice. Vitest emits a configuration-loader migration notice. Neither disables checks or affects the successful test results.
