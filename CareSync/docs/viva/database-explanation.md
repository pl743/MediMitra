# Database Explanation

## MongoDB and Mongoose

MongoDB stores data as documents in collections. Mongoose defines the shape of those documents with schemas. A schema can specify required fields, types, allowed values, default values, indexes, and references to other collections.

The project has 19 Mongoose models in `server/src/models/`. A Mongoose `ObjectId` reference stores the ID of another document. The application can use `populate()` when it needs selected details from that related document.

## Main records and relationships

| Model / collection | What it stores | Important links |
|---|---|---|
| `User` | Account name, email, password hash, role, active/verification state | Used by patients, doctors, lab staff, pharmacists, and admins |
| `Provider` | A clinic, hospital, laboratory, or pharmacy and its details | May be managed or verified by a `User` |
| `DoctorProfile` | Doctor specialty, qualifications, experience, and profile state | One doctor `User`; optional clinic/hospital `Provider` |
| `DoctorSlot` | One date-specific doctor availability slot | Doctor `User`, `Provider`, and optional `Appointment` |
| `Appointment` | Patient's appointment, status, and booking-time details | Patient `User`, doctor `User`, `Provider`, and `DoctorSlot` |
| `TestCatalog` | Shared diagnostic test details | Referenced by `LabBooking`; it is not a per-lab inventory |
| `LabBooking` | A patient's request for a test at a laboratory | Patient `User`, lab `Provider`, `TestCatalog`, optional referring `Appointment`, optional `LabReport` |
| `LabReport` | Private report metadata and server-generated filename | `LabBooking`, patient `User`, lab `Provider`, uploading `User` |
| `Medicine` | Shared or pharmacy-managed medicine catalog entry | Optional owning pharmacy `Provider`; referenced by pharmacy `Inventory` records |
| `Inventory` | A medicine's stock and price at one pharmacy | Pharmacy `Provider`, `Medicine`, and last-updating `User` |
| `Reservation` | Patient's request for pharmacy stock | Patient `User`, `Inventory`, pharmacy `Provider`, and `Medicine` |
| `InventoryEvent` | History of stock changes | `Inventory`, pharmacy, medicine, user, optional reservation |
| `Prescription` | Diagnosis and medicines prescribed after an appointment | Patient `User`, doctor `User`, and unique `Appointment` |
| `ConsentRecord` | Time-limited consent for one user to view one patient record | Patient and recipient `User`, record type and record ID |
| `CareJourney` | One patient's event timeline | Patient `User`; each event stores a source model name and ID |
| `Notification` | An in-app message and read status | Recipient `User` and optional related record |
| `Waitlist` | Patient's preferred doctor date range and any slot offer | Patient and doctor `User`, provider, offered slot, accepted appointment |
| `AuditLog` | Who performed a sensitive action and whether it succeeded | Actor `User` and a resource type/ID |
| `ImportJob` | Result summary for an admin catalog import | Admin `User` |

## How CRUD works

CRUD means Create, Read, Update, and Delete:

- **Create:** a controller calls `Model.create()` after checking permissions and validating input.
- **Read:** a controller calls methods such as `find()`, `findById()`, or `countDocuments()`.
- **Update:** a controller changes a document or uses `findOneAndUpdate()` with a filter.
- **Delete:** routes may remove a specific record, or the application may use a status such as `cancelled` rather than deleting history.

For example, `Appointment.find({ patientId: req.user.id })` returns appointments for the signed-in patient. The patient ID comes from the verified session, not from a trusted frontend value.

## References and validation

An ObjectId reference does not automatically grant access to the linked record. Controllers still need to check ownership, role, provider assignment, and consent before returning data.

Enums restrict fields such as roles and booking statuses. Required fields and minimum values reject incomplete or invalid records. Indexes help common searches and can enforce uniqueness, such as one inventory entry per pharmacy and medicine.

## Important lab and pharmacy details

- `TestCatalog` is a shared list of tests. The source does not contain a `LabInventory` model or a per-laboratory pricing API.
- `LabBooking.bookingDetails` can hold a price snapshot, but the normal lab booking controller does not calculate or set it.
- Pharmacy stock is separate from the shared `Medicine` catalog. `Inventory.quantity` is the total stock; `reservedQuantity` is stock held for pending reservations; available stock is their difference.
- `LabReport.storedFilename` is a server-generated name. Report files live in private server storage and are not served from a public static folder.

## Relationship diagram

```text
User (patient) ---- Appointment ---- User (doctor)
                         |  \
                         |   \---- Provider (clinic/hospital)
                         \-------- DoctorSlot

User (patient) ---- LabBooking ---- Provider (laboratory)
                         |  \------ TestCatalog
                         \--------- LabReport (private file metadata)

Provider (pharmacy) ---- Inventory ---- Medicine
                              |
                              \---- Reservation ---- User (patient)
```
