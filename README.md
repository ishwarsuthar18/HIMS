# WardDesk

Made by [Ishwar](https://github.com/ishwarsuthar18) · [Live demo](https://warddesk-ishwarsuthar18.vercel.app) · [Walkthrough](docs/WALKTHROUGH.md)

WardDesk is a full-stack hospital operations demonstration. It connects patient registration, outpatient appointments, consultations, inpatient admissions, bed allocation, itemised billing, payments and discharge in one application.

All seeded people and records are fictional. This is an evaluation system, **not production clinical software**. Do not enter real patient data or use demo prescriptions as medical guidance.

## Try the live demo

[Open WardDesk](https://warddesk-ishwarsuthar18.vercel.app/login) and choose **Explore as Guest**. No account or password is required.

- Open **Patients** and search for **Aarav Desai**. Follow his admission and open the invoice from his billing history.
- In **Ward & beds**, select **Occupied**, then switch wards to see the counts change.
- In **Reports**, compare outstanding dues with discharge history.

Guest sessions use a separate set of fictional examples. The server blocks changes, staff data, administration and CSV exports. Select **Sign out** to return to staff login.

## Patient journey

Register a patient → book an available doctor slot → check in → complete a consultation → admit to an available bed → create an invoice → prepare discharge → settle outstanding dues → finalise discharge and release the bed.

The patient profile brings together demographics, appointments, consultations, admissions, invoices and discharge history, subject to the user's role.

## Features

- Credentials login with Admin, Reception, Doctor, Billing and Nurse roles.
- Searchable patient directory, database-generated UHIDs and demographic updates.
- Doctor/department management with weekly availability and configurable fees.
- Appointment confirmation, check-in, cancellation and assigned-doctor consultations.
- Manually entered prescriptions, admission from consultation and a bed inventory with clickable status totals across all pages. Filter by ward or room and refresh to see changes made by other users.
- Exact integer-paise billing, discounts, optional tax, partial payments and retry-safe payment recording.
- Discharge summaries, strict billing clearance, atomic bed release and printable documents.
- Database-backed dashboard, date-range reports, filters and CSV export.
- User, ward, room and bed administration; operational audit events.
- Responsive navigation, keyboard-accessible controls, validation and loading/error feedback.

## Stack and architecture

Next.js 16 App Router, React 19, strict TypeScript, PostgreSQL 18, Prisma 6.19, NextAuth.js 4 (Auth.js stable integration), bcryptjs, Zod, React Hook Form, Tailwind CSS 4 and Lucide icons. Vitest checks domain/database behavior; Playwright exercises the real browser application.

```mermaid
flowchart LR
  Browser[React screens] --> API[Next.js route handlers]
  API --> Auth[Current user and role checks]
  Auth --> Services[Validated business services]
  Services --> DB[(PostgreSQL / Prisma)]
  DB --> Views[Dashboard and role-scoped queries]
  Views --> Browser
```

`src/features` contains screens; `src/server/services` contains workflows and queries; `src/schemas` holds mutation validation. The API uses a shared route dispatcher with consistent error handling. No business records are stored in localStorage.

```mermaid
erDiagram
  Patient ||--o{ Appointment : books
  Doctor ||--o{ Appointment : attends
  Department ||--o{ Doctor : groups
  Doctor ||--o{ DoctorAvailability : schedules
  Appointment ||--o| Consultation : completes
  Consultation ||--o{ PrescriptionItem : contains
  Patient ||--o{ Admission : enters
  Ward ||--o{ Room : contains
  Room ||--o{ Bed : contains
  Bed ||--o{ Admission : allocates
  Admission ||--o{ Bill : charges
  Bill ||--|{ BillItem : contains
  Bill ||--o{ Payment : settles
  Admission ||--o| Discharge : closes
```

## Local setup

Prerequisites: Node.js 24 LTS, npm, Git and Docker Desktop (running). An existing PostgreSQL instance can be used instead of Docker.

```sh
npm ci
npm run setup:local
docker compose up -d
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). `setup:local` creates a private `.env` with random database/authentication secrets and one random password per demo role. It never overwrites an existing `.env`. Docker exposes PostgreSQL on port 5433. If that port is already occupied, change the Compose mapping and the local database URLs together.

For an existing PostgreSQL database, copy `.env.example` to `.env` and set its values privately. Create an empty `warddesk` database and run the migration/seed commands above.

### Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Application PostgreSQL connection; use Neon's pooled URL in deployment |
| `DIRECT_URL` | Direct PostgreSQL connection for migrations |
| `NEXTAUTH_SECRET` | Random secret, at least 32 characters |
| `NEXTAUTH_URL` | Exact application origin; HTTPS for deployment |
| `DEMO_ADMIN_PASSWORD` | Password used when creating the demo Admin |
| `DEMO_RECEPTION_PASSWORD` | Demo Reception password |
| `DEMO_DOCTOR_PASSWORD` | Demo Doctor password |
| `DEMO_BILLING_PASSWORD` | Demo Billing password |
| `DEMO_NURSE_PASSWORD` | Demo Nurse password |
| `TEST_DATABASE_URL` | Dedicated test database with a name ending in `_test` |
| `POSTGRES_PASSWORD` | Local Docker database password; unused by Vercel |

Demo passwords must contain at least 12 characters and are bcrypt-hashed during seeding. The accounts are `admin@warddesk.example`, `reception@warddesk.example`, `doctor@warddesk.example`, `billing@warddesk.example` and `nurse@warddesk.example`. Read your local passwords from your private `.env`; never commit or publish them.

Seeding creates 5 departments, 8 doctors, 24 patients, 3 wards, 6 rooms, 30 beds and connected appointment/admission/payment/discharge scenarios. It preserves existing records and does not reset passwords on subsequent runs. The Doctor account is assigned to Dr. Aditi Mehra. Change an existing user's password through Administration as Admin.

### Migrations

`npm run db:migrate` creates development migrations; `npm run db:migrate:deploy` applies committed migrations. The custom invariant migration is required: **do not substitute `prisma db push`**, which omits partial indexes and check constraints.

## Roles

| Role | Access |
|---|---|
| Guest | Read-only fictional workspace with no access to staff records or administration |
| Admin | All workflows, configuration, user accounts and audit activity |
| Reception | Patient demographics, appointments, admission/bed allocation and operational status |
| Doctor | Assigned patients/appointments, consultations, prescriptions and discharge preparation |
| Billing | Patient/admission context, invoices, payments and discharge finalisation |
| Nurse | Inpatient records, occupancy and permitted non-occupied bed status changes |

Staff requests verify the current active database user. Guest sessions are identified by a server-issued session flag and use an isolated demo data source. Doctor access is scoped to assigned records, including direct URL/API requests. Navigation is filtered by the same permission definitions. A role change or deactivation takes effect on the next API request.

## Tests and checks

Create a separate test database once:

```sh
docker compose exec -T postgres createdb -U warddesk warddesk_test
npm run db:test:prepare
npm run lint
npm run typecheck
npm run test
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run build
```

`db:test:prepare` migrates and seeds only `TEST_DATABASE_URL`; it refuses database names that do not end in `_test`. It is non-destructive. Tests add uniquely identified records to that database. Playwright starts a separate server on port 3001 using the test database, never the local application database. Stop any unrelated process on port 3001 before running it. On Linux CI, use `npx playwright install --with-deps chromium`.

Unit tests cover exact money, discounts/tax, statuses, permissions, slots/time zones and safe CSV cells. PostgreSQL integration tests cover duplicate bookings/consultations, concurrent bed allocation, duplicate admissions, idempotent and competing payments, overpayment, discharge clearance, closed invoices and record ownership. Browser tests cover the complete patient journey, direct API restrictions and mobile navigation.

GitHub Actions installs from the lockfile, provisions isolated PostgreSQL, generates Prisma, seeds test records, runs lint/types/tests, builds and runs Playwright. No production credentials are required. Browser traces may contain test passwords and are kept local, not uploaded as CI artifacts.

## Design decisions

- **PostgreSQL:** linked clinical and financial records need foreign keys, transactions and partial unique indexes.
- **Transactional beds:** a conditional AVAILABLE→OCCUPIED update and admission insert commit together. Unique active-bed and active-patient indexes protect against competing requests.
- **Server totals:** money uses integer paise. Subtotal is the sum of quantity × price; discount is subtracted before basis-point tax, rounded half-up to a paise. Outstanding is total minus payments. Zero tax is the fictional default, not tax advice.
- **Payment and discharge locks:** every admission-bill mutation locks the admission first, then the invoice. Discharge takes the same admission lock, preventing a new charge from racing with clearance. The server rejects overpayment and a bill total below recorded payments.
- **Strict discharge:** a prepared summary and at least one settled admission invoice are required. There is no Admin override. Finalisation closes the admission, freezes its billing, records the discharge and releases the bed in one transaction.
- **Current database permissions:** sessions identify a user; active status and role are reloaded so stale tokens cannot retain old privileges.
- **One application:** the UI and API deploy together, with no extra service or browser-side data store.

Appointments and records use UTC timestamps and display in `Asia/Kolkata`. UHIDs, admission numbers and invoice numbers come from database sequences; gaps after rolled-back transactions are expected. Room charges use the rate saved at admission and bill a minimum of one 24-hour period, rounded up when the user adds them. Invoice edits are explicit; room charges do not silently accrue after invoice creation.

## Deployment and review

See [deployment instructions](docs/DEPLOYMENT.md), [API contracts](docs/API.md) and the [five-minute walkthrough](docs/WALKTHROUGH.md).

Actual local results are recorded in [verification](docs/VERIFICATION.md). Screenshots below are from the running production build with fictional seeded records.

![WardDesk hospital overview](docs/screenshots/dashboard.png)

[Ward and bed inventory](docs/screenshots/beds.png) · [Mobile patient directory](docs/screenshots/mobile-patients.png)

Live application: **[WardDesk](https://warddesk-ishwarsuthar18.vercel.app)**, deployed under `ishwarsuthar18` with Neon PostgreSQL. Production migrations and fictional seeding were applied explicitly. Four live browser checks passed, including the complete patient-to-discharge journey, role restrictions and mobile layout. Public visitors can explore the guest demo. Staff credentials stay private. GitHub pushes to `main` trigger Vercel production deployments; migrations and seeding are never build hooks.

## Limitations

- Not certified or validated for real clinical care, hospital tax compliance or regulated patient records.
- No real payment gateway, lab system, pharmacy stock, insurance or automated medical recommendations.
- A single hospital/time zone; no bed transfers, refunds, longitudinal vital signs or edit history for clinical notes.
- List pages are paginated; patient history and selection lists display at most 100 recent records. Use patient search for larger directories. CSV exports the filtered current page.
- Login throttling is database-backed per email; deployment should add managed network-level abuse protection.
- The seed uses fictional fixed identities and preserves changes on rerun. Initial scenario dates are relative to the first seed run.
- The separate assignment PDF was not supplied; implementation follows the pasted WardDesk brief.

## Third-party and AI assistance

The project uses the open-source libraries listed in `package.json`, PostgreSQL, and the optional Neon/Vercel hosting services. Auth.js handles credential sessions; application services enforce hospital-specific authorization and workflow rules. The UI uses native accessible controls and shared components rather than a generated component library.

This implementation was developed with substantial OpenAI Codex assistance, including architecture, code, tests, documentation and debugging. The commit history records actual implementation milestones using genuine timestamps. Review and understand the workflows and their limitations before demonstrating or extending the project.
