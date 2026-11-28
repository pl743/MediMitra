# Feature Workflow

## 1. Patient dashboard

1. The patient signs in and opens `/dashboard`.
2. `DashboardPage` requests appointment totals, recent lab bookings, prescriptions, care-journey events, and unread notifications from the API.
3. The page displays the responses returned for that account.
4. Links open the relevant patient pages. The frontend does not create dashboard demo records.

## 2. Doctor search and appointment booking

1. A patient searches the doctor directory. The API returns active, verified doctor profiles and their provider information.
2. The patient opens a doctor profile and requests future slots.
3. The patient chooses a slot and submits a booking request.
4. The backend checks that the slot is future and unbooked, and that the doctor and provider are verified and active.
5. The backend atomically marks the slot as booked, creates an `Appointment`, and links the slot to that appointment.
6. The patient can view the appointment and later cancel or reschedule it, subject to server-side status and ownership checks.
7. A doctor can confirm or complete an appointment, update permitted notes, and issue a prescription for a completed appointment.

The slot update uses a condition such as `isBooked: false`. If another request has already claimed the slot, the update does not match and the second booking fails instead of double-booking.

## 3. Lab test search and booking

1. A patient searches the shared active `TestCatalog` and verified laboratories.
2. The patient chooses a lab, a catalog test, a collection type, and a preferred time.
3. The server checks that the lab and test are active and that the patient does not already have a non-cancelled request for the same lab, test, and time.
4. The server creates a `LabBooking` with status `requested`. It is a request, not a reserved appointment time; the laboratory must confirm it.
5. Assigned lab staff can accept or reject a pending request, record sample collection details, start processing, and complete the test. Each action is checked against the staff member's assigned, active laboratory.
6. Staff enter a numeric or text result according to the selected catalog test, save drafts, and submit completed results for verification.
7. Once results are submitted, assigned lab staff can upload a PDF to private storage and submit it for administrator verification. A rejected report can be replaced; an approved report cannot be modified by lab staff.
8. Administrator approval publishes the report and moves the booking to `report_ready`. Patients, assigned lab staff, admins, and doctors with active record-specific consent can access reports only through the authenticated download route and its per-request access checks.
9. The lab dashboard and workboard derive counts, activity, urgency, and delayed status from assigned laboratory records.

The current project does not have per-lab pricing storage/API, even though the booking schema has an optional price snapshot field.

## 4. Medicine search and pharmacy inventory

1. The patient searches the shared and pharmacy-managed `Medicine` catalog entries and available pharmacy `Inventory` records.
2. Admins can assign active Pharmacy Staff to pharmacies. Pharmacy Staff manage only their assigned pharmacy's catalog entries and inventory; Admins have read-only inventory and reservation monitoring across registered pharmacies.
3. Each inventory record contains total quantity and reserved quantity. Available quantity is calculated as total minus reserved.
4. Inventory can show a warning when stock has not been confirmed recently.
5. A patient requests a quantity. The server checks that the listing and pharmacy are available and that the stock confirmation is recent.
6. A conditional database update reserves the quantity only if enough stock remains.
7. The server creates a `Reservation` with a 24-hour response deadline.
8. A pharmacy user confirms or rejects the request. Rejected, cancelled, or expired reservations release their reserved quantity. Fulfillment removes both total and reserved stock.
9. Inventory changes are also recorded as `InventoryEvent` documents where possible.

## 5. Consent and private reports

1. A patient chooses one record and one doctor and grants access until a chosen expiry time.
2. The server stores a `ConsentRecord` for that specific recipient and record.
3. A doctor requesting the record must have a matching active consent. Revoked or expired consent is not enough.
4. Access attempts are written to the audit log.
5. PDF reports are served only through an authenticated download route. The storage folder is not a public URL.

## 6. Role dashboards and real data

The frontend checks the signed-in user's role for page navigation. The API separately checks authentication, role, assignment, and ownership. Each dashboard obtains records from backend endpoints; pages should not replace those calls with hardcoded demo objects.

## What to verify manually

The repository's README includes a detailed local verification checklist. Use a disposable development database and synthetic accounts only. The frontend build and lint do not verify a live MongoDB workflow, private report access, or browser behavior.
