# CareSync Project Overview

## What CareSync does

CareSync is a healthcare coordination web application. It helps patients find doctors, request appointments and lab tests, review prescriptions, and manage pharmacy reservations. Healthcare staff and administrators use separate workspaces to manage the records assigned to them.

CareSync has five dashboard roles:

| Role | Main work |
|---|---|
| `patient` | Search for care, manage appointments and lab bookings, read prescriptions and notifications, and grant record-specific consent |
| `doctor` | Manage a profile and availability, review assigned appointments, write consultation notes, and issue prescriptions |
| `lab_staff` | Manage tests, bookings, and reports for an assigned laboratory |
| `pharmacist` | Manage a pharmacy's inventory and respond to medicine reservations |
| `admin` | Review doctors and providers, assign lab staff, manage users, and monitor platform activity; lab test details are read-only |

These are project workflows, not medical advice. CareSync is a prototype and is not a certified medical device or production-certified healthcare system.

## Why we built it

Healthcare information and appointments can be difficult to coordinate across patients, doctors, laboratories, and pharmacies. CareSync puts several coordination tasks in one application. It also demonstrates how a MERN application can use role-based access, database references, request validation, and separate dashboards.

## Technology

- **MongoDB** stores application records.
- **Mongoose** defines schemas, validation rules, indexes, and references.
- **Express.js** exposes the backend API.
- **Node.js** runs the backend.
- **React** builds the browser interface.
- **React Router** maps browser paths to pages.
- **Axios** sends API requests from the frontend.
- **Vite** runs and builds the frontend.
- **Zod** validates backend request data.

## High-level architecture

```text
Browser
  React pages and shared components
       |
       | Axios requests with HTTP-only cookies
       v
Express API (/api/v1)
  routes -> authentication/role/validation middleware -> controllers
       |
       | Mongoose queries
       v
MongoDB collections
```

The frontend is in `client/`. Backend code is in `server/src/`. The Express app and HTTP server are separate: `server/src/app.js` configures the app, while `server/src/server.js` connects to MongoDB and starts the server.

## Important project limits

- The application uses in-app notifications. Email/SMS delivery and scheduled patient reminders are not implemented.
- Lab tests are in a shared catalog. There is no `LabInventory` model or per-lab pricing API. A `LabBooking` has a field for a price snapshot, but the normal booking endpoint does not calculate or set a lab price.
- Report PDFs are stored in private server-side storage, so a deployed environment needs a persistent private volume.
- Reservation and waitlist expiry jobs run inside the server process. They are not distributed across multiple server instances.
- At the time these viva notes were written, `npm test --prefix server` found no test files. The frontend lint and production build are available checks, but they do not prove that live MongoDB or browser workflows work.

## A short viva introduction

> CareSync is a MERN healthcare coordination prototype. React provides separate views for patients, doctors, lab staff, pharmacists, and administrators. The Express API checks authentication, role, and request data before controllers use Mongoose to read or update MongoDB. The system uses references between records and protects private actions such as appointment management and report downloads.
