# CareSync

CareSync is a healthcare coordination application built around an existing Express/MongoDB API and a React frontend. It provides patient, doctor, lab, pharmacy, and administrator workflows. It is a project prototype, not a medical device or production-certified healthcare system.

## Feature status

| Area | Current status | Evidence / limitation |
|---|---|---|
| Authentication and role authorization | Implemented and tested | Registration, login, role guards, active-account/current-role checks on authenticated requests, and authenticated self-profile updates are covered by automated tests. Browser-backed session and live database verification remain untested. |
| Patient dashboard | Implemented, automated tests added | Appointment, lab booking, prescription, care-journey, and unread-notification views use authenticated MongoDB APIs. Account editing is in a separate profile section. Browser and live MongoDB workflows remain untested. |
| Doctor dashboard and practice management | Implemented, automated tests added | Doctor-only dashboard uses authenticated schedule, availability, profile, patient, notes, and prescription APIs. Doctors submit profiles for admin review; provider assignment and verification remain administrator-controlled. Browser and live MongoDB workflows remain untested. |
| Doctor directory and appointments | Implemented and tested | Directory/profile/booking API/UI exist; slot booking, cancellation, and rescheduling safeguards have automated tests. No live MongoDB workflow verification. |
| Lab staff dashboard | Implemented, automated tests added | Role-specific dashboard, assigned-lab test catalog management, booking statistics/status changes, authorized-lab assignment, lab profile editing, and reports use MongoDB APIs. Lab staff can manage only their assigned laboratory's tests, bookings, and reports. No live MongoDB verification. |
| Lab catalog and bookings | Implemented, automated tests added | Lab/test search, patient booking, lab-staff-managed lab-specific catalogs, and read-only admin test monitoring are connected to MongoDB APIs. No live MongoDB verification. |
| Medicine search, inventory, and reservations | Implemented, automated tests added | Search, catalog management, inventory ownership, atomic stock reservation, pharmacy response, cancellation, and expiry workflows use backend APIs. No live MongoDB concurrency verification. |
| Smart Care Journey and notifications | Implemented and tested | Patient-owned timeline and in-app notifications/read-state have automated tests. Email/SMS delivery and scheduled reminders are not implemented. |
| Admin dashboard and provider verification | Implemented, automated tests added | Admin-only metrics, doctor review, provider management, appointment monitoring, catalogs, user status, and audit views are connected to backend APIs. Bulk import remains unimplemented. Browser dashboard verification is untested. |
| Prescriptions | Implemented, automated tests added | Verified doctors can prescribe only for their own completed appointments; patients can list only their own prescriptions. Browser and live MongoDB workflows remain untested. |
| Health-record consent and reports | Implemented with deployment constraint | Record-specific consent and authenticated PDF report transfer use private, non-public local storage. Production must configure a persistent private volume and protect/backup it appropriately. |
| Appointment waitlist | Implemented and tested | Ownership, held offers, expiry and explicit acceptance logic have automated tests. The in-process scheduler, multi-instance behavior, and live MongoDB races are not verified. |

Automated tests are not a substitute for live MongoDB, browser end-to-end, privacy, or deployment validation.

## Architecture

```text
client/                 React 19 + Vite frontend
  src/pages/            Directory, booking, patient, pharmacy, and admin pages
  src/components/       Shared layout, route guards, loading/error states
  src/context/          Authentication/session context
  src/services/api.js   Centralized Axios API client
server/
  src/app.js             Express app, middleware, and /api/v1 route mounts
  src/server.js          MongoDB connection and HTTP/job startup
  src/routes/            API route definitions and authorization
  src/controllers/       HTTP request/response handlers
  src/services/          Business logic and background expiry jobs
  src/models/             Mongoose schemas and indexes
  src/validators/        Zod request validation
```

### Technology

- Backend: Node.js ES modules, Express 4, Mongoose 8, MongoDB, Zod
- Frontend: React 19, React Router, Axios, Vite, Tailwind CSS, Oxlint
- Backend checks: Vitest, Supertest, ESLint

Use a Node.js release supported by the installed Vite 8 toolchain (Node 20.19+ or 22.12+ recommended) and npm.

## Local setup

Install dependencies from the project root:

```powershell
npm run install:all
```

Configure a **local development/test MongoDB** and create `server/.env` yourself using [`server/.env.example`](./server/.env.example). Do not use production patient data for development or tests. The server requires:

- `MONGODB_URI`
- `JWT_ACCESS_SECRET` (at least 32 characters)
- `JWT_REFRESH_SECRET` (at least 32 characters and different from the access secret)

The server provides defaults for `PORT`, `NODE_ENV`, `CLIENT_ORIGIN`, rate-limit values, token expiry, and upload-size limit. For a local Vite development server, set `CLIENT_ORIGIN=http://localhost:5173`. Optional SMTP variables are `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`; email delivery is not required for the in-app notification workflows. Do not copy example placeholder secrets into production.

The frontend optionally reads `VITE_API_BASE_URL`; it defaults to `http://localhost:5000/api/v1`. This value is public configuration, not a secret.

After login, `patient` accounts open `/dashboard`, `doctor` accounts open `/doctor`, `lab_staff` accounts open `/lab-dashboard`, and `admin` accounts open `/admin/dashboard`. The backend role values are defined in `server/src/models/User.js`; account routing does not grant or change roles.
Administrators assign lab staff to laboratory providers in Provider management. The lab dashboard remains empty until the staff account is assigned to a lab. Lab staff manage only tests belonging to their assigned lab; administrators can review active offerings but cannot edit test details.

The test catalog now supports lab-scoped test names. Existing catalog records without a lab assignment remain available as legacy shared tests. Before deploying the schema change to a database with the former global unique `name` index, review and run `npm run db:migrate-lab-test-index` from the `server` directory against the intended database. This replaces that uniqueness rule with uniqueness per lab and does not delete catalog records.

### Development-only demo accounts

By default, the demo seed uses the separate `CARESYNC_DEMO_MONGODB_URI` from `server/.env.demo`. The checked-in template targets a local MongoDB database named `caresync_demo`; the local demo start, verifier, and seed commands reject other database names/hosts and production mode. The seed does not delete records, overwrite existing accounts, or log passwords.

Start local MongoDB, then verify the target before starting the demo app or seeding:

```powershell
npm run db:verify-demo
```

The verifier prints only the environment mode, database name, and connection status. Start the app against the verified demo database with:

```powershell
npm run dev:demo
```

Only after confirming the verifier reports `development`, `caresync_demo`, and `Connection: verified`, seed the records:

```powershell
npm run seed:demo
```

To populate the database used by the normal `dev:server` application, first verify its environment and database name:

```powershell
npm run db:verify-demo:main
```

This main-database path is locked to the MongoDB database named `test` and rejects production mode. Before using it, confirm that existing records are synthetic and take a backup. It reads the unchanged `server/.env` configuration; it does not display or modify the URI. Only after verifying the output and confirming the backup, run:

```powershell
npm run seed:demo:main
```

The local `seed:demo` and explicitly confirmed `seed:demo:main` commands target different databases. Start the regular backend with `npm run dev:server` to view the main-database records.

The seeded accounts share this development-only password: `CareSyncDemo!2026`.

| Role | Demo email | Login URL | Dashboard |
|---|---|---|---|
| Admin | `admin@example.test` | `http://localhost:5173/login` | `/admin` |
| Patient | `aarav.kulkarni@example.test` | `http://localhost:5173/login` | `/dashboard` |
| Verified doctor | `meera.iyer.doctor@example.test` | `http://localhost:5173/login` | `/doctor` |
| Lab staff | `lab.staff.pune@example.test` | `http://localhost:5173/login` | `/lab-dashboard` |
| Pharmacy staff | `pharmacy.staff.pune@example.test` | `http://localhost:5173/login` | `/pharmacy/inventory` |

All accounts and records created by the script are synthetic and display a demonstration-data notice. Never use these credentials in production.

Run backend and frontend in separate terminals:

```powershell
npm run dev:server
```

```powershell
npm run dev:client
```

Vite's development server defaults to port 5173. To preview a production build, use:

```powershell
npm run build:client
npm run preview --prefix client
```

The Vite preview server defaults to port 4173. The backend must be configured with the exact browser origin in `CLIENT_ORIGIN`; cookie-authenticated state-changing requests reject missing or untrusted `Origin`/`Referer` values.
For example, set `CLIENT_ORIGIN=http://127.0.0.1:4173` when testing from that preview origin; `http://localhost:5173` is not interchangeable with another hostname or port.

## API summary

API routes are mounted under `/api/v1`; responses use JSON with a `success` field.

| Area | Routes |
|---|---|
| Health | `GET /health` |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`; `GET /auth/me`; authenticated `PATCH /auth/profile` |
| Doctors | `GET /doctors`, `GET /doctors/:id`, `GET /doctors/:id/slots`; doctor-only `GET /doctors/profile`, `/doctors/slots/my`; `POST /doctors/profile`, `/doctors/:id/slots`; `PUT /doctors/profile`, `/doctors/slots/:slotId`; `DELETE /doctors/slots/:slotId` |
| Appointments | `POST /appointments`, `GET /appointments/my`, `GET /appointments/doctor-schedule`, `GET /appointments/:id`; `PATCH /appointments/:id/cancel`, `/reschedule`, `/status`; doctor-only `PATCH /appointments/:id/notes` |
| Labs | `GET /labs`, `/labs/:id`, `/labs/tests`, `/labs/tests/:id`; lab staff `GET /labs/my`, `PUT /labs/my/:id`; admin `POST /labs/tests`, `PUT /labs/tests/:id` |
| Lab bookings | Patient `POST /lab-bookings`, `GET /lab-bookings/my`; lab staff `GET /lab-bookings/dashboard`; lab staff/admin `GET /lab-bookings/lab-queue`; authenticated owner/authorized lab/admin `GET /lab-bookings/:id`; `PATCH /lab-bookings/:id/cancel`, `/status` |
| Medicines | `GET /medicines/search`, `/medicines/:id`; admin `POST /medicines`, `PUT /medicines/:id` |
| Inventory | `GET /inventory/search`, `/inventory/pharmacy`, `/inventory/:id/history`; `POST /inventory`, `PUT /inventory/:id`, `POST /inventory/:id/confirm` |
| Reservations | `POST /reservations`, `GET /reservations/my`, `/reservations/pharmacy`, `/reservations/:id`; `PATCH /reservations/:id/cancel`, `/respond` |
| Journey/notifications | `GET /care-journey/my`, `/care-journey/:id`; `GET /notifications`, `PATCH /notifications/:id/read`, `/notifications/read-all` |
| Admin | `GET /admin/analytics`, `/admin/appointments`, `/admin/users`, `/admin/doctors`, `/admin/providers`, `/admin/imports`, `/admin/audit-logs`; `PATCH /admin/users/:id/status`, `/admin/doctors/:id/verification`, `/admin/providers/:id/verification`; `POST /admin/providers`, `/admin/imports`; `PUT /admin/providers/:id` (bulk import unimplemented) |
| Prescriptions | Authenticated doctor `GET /prescriptions/doctor`, `POST /prescriptions`; patient `GET /prescriptions/my` |
| Consent/reports | `POST /consents`, `GET /consents/my`, `PATCH /consents/:id/revoke`; patient `GET /reports/my`; assigned lab staff/admin `POST /reports/upload/:bookingId` (PDF); patient, consent-authorized doctor, assigned lab staff, or admin `GET /reports/:id/download` |
| Waitlist | `POST /waitlists`, `GET /waitlists/my`, `PATCH /waitlists/:id/cancel`, `/waitlists/:id/accept` |

For exact request schemas and role requirements, see `server/src/routes/` and `server/src/validators/`.

## Quality checks

From the project root:

```powershell
npm run test:server
npm run lint:server
npm run lint:client
npm run build:client
```

The client has lint/build checks but no separate automated test script. Tests use Vitest mocks and the test environment; they do not require or verify a live MongoDB server.
The backend suite currently covers **135 tests across 21 files**; the role-routing helper has four separate client-side cases. The automated suites and linters do not connect to MongoDB or exercise browser login flows.

## Manual verification checklist

Use a local development database and dedicated test accounts only. Avoid real patient data.

- [ ] Register a patient and a provider-role account; verify the server rejects role escalation and displays provider verification status.
- [ ] Sign in separately as patient, doctor, lab staff, and admin; verify redirects to `/dashboard`, `/doctor`, `/lab-dashboard`, and `/admin`.
- [ ] Sign in with an assigned doctor account; verify the doctor role redirects to `/doctor`, overview counts match the API schedule, and another role receives 403 on doctor-only APIs.
- [ ] On a disposable doctor account, accept/reject/complete an appointment, save private notes, create/edit/delete future availability, and verify another doctor cannot access or change those records.
- [ ] Verify doctors see only patients from their assigned appointments; confirm record-specific patient consent is required and prescription management is unavailable.
- [ ] Log in, reload to restore the session, visit a protected route, log out, and verify protected API access is denied.
- [ ] Confirm an untrusted/missing request origin is rejected for cookie-authenticated state changes; confirm the configured frontend origin is accepted.
- [ ] Search doctors; open a real profile; verify the displayed slots come from the API.
- [ ] Book a future slot, confirm the appointment appears under My Appointments, then cancel it and confirm the server status and slot availability update.
- [ ] Search labs and tests; inspect real lab/test details; book a test and verify it appears in My Lab Bookings. Exercise cancellation only on a test booking eligible for cancellation.
- [ ] Assign a lab staff account to a test laboratory from Admin > Provider management; verify the lab dashboard's counts and bookings match MongoDB records for that lab only.
- [ ] Advance a test booking through sample collection and processing, upload a valid PDF, publish it, and verify only the patient and authorized recipients can download it. Confirm a different lab staff account receives 403.
- [ ] Search medicines and pharmacy inventory; inspect last-confirmed/stock details; create a test reservation, verify pharmacist response/ownership, and cancel/expire only test data as allowed.
- [ ] Inspect the patient care timeline and notification list; mark one notification read and verify unread count changes.
- [ ] Sign in as an admin; verify analytics and audit events, review a test provider, and change a test account's active status. Confirm non-admin accounts receive 403 on admin routes.
- [ ] Grant consent to a verified test doctor for one owned appointment or report record; confirm expiry and revocation block recipient access.
- [ ] Confirm report metadata is patient-owned and private report downloads require patient ownership, active doctor consent, lab assignment, or admin role.
- [ ] Join a doctor waitlist using a future range, verify ownership and duplicate prevention, then accept/cancel only a test offer. Confirm offer acceptance—not offer creation—creates an appointment.
- [ ] Repeat key flows at mobile and desktop widths; check keyboard labels, loading/error/retry states, and browser network/console errors.

Live booking/reservation, cross-user access, and slot-contention checks require a connected **development** database and disposable test accounts. Do not test these against production.

## College project report outline

1. Abstract and problem statement
2. Objectives, scope, and user roles
3. Requirements and use cases
4. System architecture and technology choices
5. Database entities and relationships
6. API design, authentication, authorization, and validation
7. Implemented workflows and UI screenshots
8. Testing approach, actual results, and manual verification evidence
9. Security/privacy safeguards and known limitations
10. Deployment design, conclusion, and future work

## Demo walkthrough

1. Introduce CareSync and its patient, provider, and administrator roles.
2. Register/sign in with a prepared local patient account.
3. Search the real doctor directory, inspect a profile, and demonstrate slot availability.
4. Demonstrate booking only if a disposable development slot exists; show the resulting appointment and timeline/notification.
5. Show lab discovery and medicine/inventory/reservation screens only when backed by prepared local records.
6. Demonstrate consent grant/revoke on a test record and report downloads only if disposable test reports and private storage are configured.
7. Sign in with a separate prepared admin account to show real metrics/provider management/audit history.
8. Show the waitlist offer UI and emphasize that users must explicitly accept before an appointment is created.
9. Finish with automated checks, limitations, and deployment architecture.

Do not present empty datasets as populated, invent transactions, or demonstrate with real health information.

## Deployment preparation

Suggested architecture: host the static `client/dist` build on Vercel or Cloudflare Pages, the Express `server/` service on Render, and MongoDB on a properly access-restricted MongoDB Atlas cluster. These are recommendations only; nothing is deployed or provisioned by this project.

1. Provision a production MongoDB database with network access limited to the backend host and a least-privilege database user.
2. Configure backend environment variables through the host's secret manager: `NODE_ENV=production`, `PORT` as supplied by the host, `MONGODB_URI`, independently generated `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, and `CLIENT_ORIGIN` set to the exact HTTPS frontend origin. Never commit `.env` or paste secrets into build-time frontend variables.
3. Build the client with `VITE_API_BASE_URL` set to the backend HTTPS API origin plus `/api/v1`. Vite-prefixed variables are embedded in public client assets; only use them for non-secret public values.
4. Verify HTTPS termination, secure HTTP-only cookies, credentials-enabled CORS, and the CSRF Origin/Referer check together. Keep `CLIENT_ORIGIN` exact; do not use wildcard origins with credentialed cookies. The production cookies require HTTPS. If a hosting proxy is involved, configure Express trusted-proxy settings to match that host before relying on IP-based rate limiting.
5. Configure MongoDB backups, monitoring, log retention/access, and a persistent private volume for reports (`REPORT_STORAGE_DIR`). The current server accepts PDFs only, checks the PDF signature, and enforces `UPLOAD_MAX_SIZE_BYTES`; do not use ephemeral public/static storage for report files.
6. Use a single backend instance or replace the in-process reservation/waitlist expiry timers with a durable distributed scheduler before scaling to multiple instances. Review migrations/index creation and operational rollback plans before production use.
7. Run the quality checks above and then manually verify deployed health, CORS, authentication, and workflows with dedicated non-production accounts.

## Known limitations

- Reports are stored on the server filesystem in `REPORT_STORAGE_DIR` (default `private/reports`, resolved from the server process working directory), outside public static routes and downloaded only through authenticated authorization checks. Ephemeral hosting filesystems are not suitable for durable report retention; configure a private persistent volume before production use.
- Prescriptions are persisted and scoped by patient/doctor; no browser or live MongoDB workflow has been verified.
- The project has no standalone patient medical-history record model; the demo seed populates the existing appointment/lab care journey instead and does not invent a separate medical history or consent workflow.
- Appointment statuses are limited to `booked`, `confirmed`, `cancelled`, `completed`, and `no_show`; there is no `rejected` status to seed.
- Doctor availability is stored as individual date-specific slots. The dashboard can generate a bounded set from a weekly pattern, but does not save indefinite recurring weekly rules. Doctor clinic/provider assignment and verification remain administrator-controlled.
- Admin bulk import remains unimplemented.
- Email/SMS delivery and scheduled patient reminders are not implemented; notifications are in-app only.
- Local `.env` is not present by default. Live MongoDB, browser end-to-end workflows, and production deployment have not been verified by the automated test suite.
- Waitlist and reservation expiry jobs run in-process and are not distributed across multiple service replicas.
- This project has not undergone a formal compliance, penetration, or privacy certification assessment.
