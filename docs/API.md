# WardDesk API

Base URL: the same origin as the application, `/api`. All endpoints except `/health` and Auth.js endpoints require the signed HTTP-only session cookie. Guest sessions use the same session cookie mechanism. Only read requests for demo resources are allowed. The server returns 403 for guest mutations, account access and CSV exports before calling any staff data service. Unknown demo record IDs return 404.

Log in through `/login`; Auth.js manages CSRF for credential authentication and logout.

Mutations require `Content-Type: application/json` and an `Origin` header equal to `NEXTAUTH_URL`. The browser sends this automatically. For scripted requests, preserve the authenticated cookie and send the exact allowed origin. Never put credentials in URL parameters.

## Response contract

Single reads and mutations: `{"data":{...}}`. Paginated reads: `{"data":[...],"total":24,"page":1,"take":20}`. Errors: `{"error":"Human-readable message"}`. Creation normally returns 201; updates return 200.

| Status | Meaning |
|---|---|
| 400 | Invalid JSON/content type |
| 401 | Missing/expired session or inactive account |
| 403 | Role, ownership or Origin check rejected |
| 404 | Record/resource not found or inaccessible patient |
| 409 | Workflow conflict, duplicate active allocation/slot, unpaid discharge |
| 413 | JSON body exceeds 100,000 characters |
| 422 | Input validation or invalid query filter |
| 500 | Unexpected failure; raw database errors are not exposed |

List parameters: `page` (1–10,000), `limit` (1–100, default 20), `q` (up to 200 characters), and applicable `status`, `date`, `from`, `to`, `doctorId`, `departmentId`, `wardId`, `roomId`. Dates use `YYYY-MM-DD` in Asia/Kolkata; `from` and `to` are inclusive hospital calendar dates. A Doctor's scope cannot be expanded using `doctorId`.

## Endpoint inventory

| Method | Path | Role / purpose |
|---|---|---|
| GET | `/health` | Public liveness; no private configuration |
| GET/POST | `/auth/*` | Auth.js session, credentials callback, CSRF and logout |
| GET | `/dashboard` | Role-appropriate live aggregates and activity |
| GET | `/patients` | Scoped directory; q searches name/UHID/phone |
| POST | `/patients` | Admin/Reception registration |
| GET | `/patients/:id` | Scoped demographics and permitted history |
| PATCH | `/patients/:id` | Admin/Reception demographic update |
| GET | `/departments` | Authenticated department lookup |
| POST/PATCH | `/departments`, `/departments/:id` | Admin management |
| GET | `/doctors` | Authenticated lookup; name/department filters |
| POST/PATCH | `/doctors`, `/doctors/:id` | Admin profile and weekly availability |
| GET | `/doctors/:id/availability?date=YYYY-MM-DD` | Available future slots, UTC ISO strings |
| GET/POST | `/appointments` | Admin/Reception manage; Doctor assigned reads |
| GET | `/appointments/:id` | Permitted appointment detail |
| PATCH | `/appointments/:id/status` | Admin/Reception transitions |
| GET/POST | `/consultations` | Admin/assigned Doctor reads/completes visits |
| GET | `/consultations/:id` | Admin/assigned Doctor consultation with prescriptions |
| GET/POST | `/admissions` | All roles scoped reads; Admin/Reception creation |
| GET | `/admissions/:id` | Admission, bed and financial status; permitted summary |
| GET | `/wards`, `/rooms`, `/beds` | Authenticated inventory |
| POST/PATCH | `/wards`, `/wards/:id`, `/rooms`, `/rooms/:id` | Admin ward/room management |
| POST | `/beds` | Admin bed creation |
| PATCH | `/beds/:id/status` | Admin/Nurse non-occupied bed changes |
| GET/POST | `/bills` | Admin/Billing listing/creation |
| GET/PATCH | `/bills/:id` | Admin/Billing detail or complete item replacement |
| POST | `/bills/:id/payments` | Admin/Billing idempotent payment record |
| GET | `/lookups/appointments` | Admin/Billing minimal appointment identifiers/dates for invoicing |
| POST | `/admissions/:id/discharge/initiate` | Admin/assigned Doctor summary preparation |
| POST | `/admissions/:id/discharge/finalise` | Admin/Billing clearance and atomic discharge |
| GET | `/discharges`, `/discharges/:id` | Admin/Billing/assigned Doctor summaries |
| GET | `/reports/appointments` | Admin/Reception/assigned Doctor |
| GET | `/reports/inpatients`, `/reports/occupancy` | Role-scoped operations |
| GET | `/reports/dues` | Admin/Billing outstanding invoices |
| GET | `/reports/discharges` | Admin/Billing/assigned Doctor finalised records |
| GET/POST/PATCH | `/users`, `/users/:id` | Admin accounts; password hashes never returned |

The department, ward and room lookups return at most 100 records. Other lists are paginated. `format=csv` on report endpoints exports the current filtered page. Cells are quoted, embedded quotes escaped, and leading spreadsheet formulas neutralised. Outstanding reports default to unpaid/partially paid invoices; inpatient reports default to active admissions. Explicit status filters can include historical records.

## Mutation examples

### Register a patient

`POST /api/patients`

```json
{"name":"Fictional Patient","dob":"1992-04-12","gender":"OTHER","phone":"9000000000","address":"Demo address","emergencyName":"Demo contact","emergencyPhone":"9000000001","bloodGroup":"O+"}
```

The response includes `id` and an integer sequence `uhid`, displayed by the UI as `WD-000001`. PATCH uses the same full demographic shape. DOB must not be in the future. Gender: FEMALE, MALE or OTHER. Blood group is optional.

### Book and complete a visit

`POST /api/appointments`

```json
{"patientId":"PATIENT_ID","doctorId":"DOCTOR_ID","startsAt":"2026-12-16T04:00:00.000Z","reason":"Fictional visit"}
```

Use a current future slot returned by availability; the fixed date above is only a request-shape example. Department and creator are derived on the server. Inactive doctors/departments, past times, off-grid slots and occupied slots are rejected.

`PATCH /api/appointments/:id/status`: `{"status":"CHECKED_IN"}`. Allowed transitions: BOOKED→CONFIRMED/CHECKED_IN/CANCELLED; CONFIRMED→CHECKED_IN/CANCELLED; CHECKED_IN→CANCELLED. Only consultation completion can set COMPLETED. CANCELLED and COMPLETED are terminal.

`POST /api/consultations`

```json
{"appointmentId":"APPOINTMENT_ID","symptoms":"Demo symptom","diagnosis":"Demo diagnosis","notes":"Fictional note","advice":"Demo advice","prescriptions":[{"medicine":"Demo entry","dosage":"Demo dose","frequency":"Demo frequency","duration":"Demo duration","instructions":"Evaluation only"}]}
```

Appointment must be checked in and assigned to the Doctor. Consultation, prescriptions and appointment completion are one transaction. Repeat completion is rejected.

### Admit and allocate

`POST /api/admissions`

```json
{"patientId":"PATIENT_ID","doctorId":"DOCTOR_ID","bedId":"BED_ID","reason":"Fictional observation","consultationId":"OPTIONAL_CONSULTATION_ID"}
```

Omit `consultationId` when there is no originating consultation. Optional `admittedAt` must be within the last 24 hours; otherwise the server uses now. The rate is copied from the bed. The patient must have no active admission, the bed must be AVAILABLE and an originating consultation must belong to the same patient.

`PATCH /api/beds/:id/status`: `{"status":"CLEANING"}`. Allowed operational values: AVAILABLE, CLEANING, MAINTENANCE. OCCUPIED is controlled by admission/discharge transactions only.

### Invoice and payment

`POST /api/bills`

```json
{"patientId":"PATIENT_ID","admissionId":"ADMISSION_ID","discount":0,"taxBps":0,"items":[{"category":"ROOM","description":"Observation room","quantity":1,"unitPrice":120000},{"category":"OTHER","description":"Demo service","quantity":1,"unitPrice":50000}]}
```

Money is integer paise (120000 = INR 1200). Quantity is a positive integer. Categories: CONSULTATION, ROOM, PROCEDURE, LAB, PHARMACY, OTHER. A bill may reference an appointment **or** an admission; associations must belong to its patient. `discount` is paise; `taxBps` is basis points (100 = 1%). All totals come from the server.

`PATCH /api/bills/:id` accepts `items`, `discount` and `taxBps`, replacing the editable line items atomically. Association fields are immutable. The resulting total cannot be below payments already recorded. Admission bills are immutable after discharge.

`POST /api/bills/:id/payments`

```json
{"amount":50000,"mode":"CASH","reference":"Demo receipt","requestKey":"6f0e8103-f2fa-49a6-9e1a-65de77d2a004"}
```

Modes: CASH, UPI, CARD, BANK_TRANSFER. Use a newly generated UUID for a new payment and retain it when retrying the same request. Identical retries return the original payment; changed details with the same key are rejected. The server locks the invoice and prevents concurrent overpayment. Do not send real card numbers or payment credentials.

### Discharge

`POST /api/admissions/:id/discharge/initiate`

```json
{"diagnosis":"Fictional final diagnosis","summary":"Evaluation summary","advice":"Fictional follow-up instructions","followUpDate":"2026-12-23"}
```

`followUpDate` is optional. Preparation creates or updates the unique summary and moves the admission to DISCHARGE_PENDING. `POST /api/admissions/:id/discharge/finalise` takes `{}`. It requires a prepared summary and at least one admission bill, all fully settled. Otherwise it returns 409, including the outstanding amount. Successful finalisation freezes the admission billing and releases its bed atomically.

## Administration shapes

- Department: `name`, optional `description`, `active` boolean.
- Doctor: `name`, `departmentId`, `speciality`, `phone`, integer-paise `fee`, `active`, optional nullable `userId`, and `availability` entries `{day,startMinute,endMinute,slotMinutes}`. Day is 0=Sunday through 6=Saturday; minutes are hospital local time. One availability window per day. Linked accounts must have DOCTOR role.
- Ward: `name`, `type`, optional `description`.
- Room: `wardId`, `number`, `type`.
- Bed: `roomId`, `number`, integer-paise `dailyRate`.
- User: `name`, `email`, `role`, `active`, `password` (required on create; optional on update, 12–72 characters). Admin cannot demote/deactivate their own account. A linked Doctor account must be unlinked before changing its role.

No endpoint hard-deletes patients or clinical history. Audit events record action, actor, entity identifier and time without password or clinical text.

## Bed availability

`GET /api/beds?wardId=…&status=AVAILABLE&limit=30` returns a page of available beds. The response also includes `counts` for `AVAILABLE`, `OCCUPIED`, `CLEANING` and `MAINTENANCE`, including zero values. These counts cover every bed in the selected ward or room across all pages. The `total` field reflects the selected status. Both come from the same PostgreSQL snapshot as the page.
