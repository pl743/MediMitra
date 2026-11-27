# Backend Explanation

## Server startup

`server/src/server.js` is the backend entry point. It:

1. Loads validated environment settings.
2. Connects to MongoDB.
3. Starts reservation and waitlist expiry jobs.
4. Starts the Express HTTP server.
5. Closes the server and database cleanly when the process shuts down.

`server/src/app.js` configures Express without starting a listening server. This makes the app easier to import in automated tests.

## Middleware and request order

The Express app installs security headers, CORS, JSON and form parsing, cookie parsing, and the request-origin check before its API routes. It then mounts the route modules under `/api/v1`, followed by not-found and error handlers.

Middleware is a function that runs during a request. It can inspect or update the request, reject it, or call `next()` to continue.

## Routes, controllers, services, and models

- **Routes** describe the HTTP method and URL and attach middleware. For example, an appointment route may require login, the patient role, and a valid request body.
- **Controllers** read request values, perform or call the relevant operation, and send a JSON response.
- **Services** hold reusable business workflows when those workflows need their own logic, such as authentication, consent, notifications, inventory reservation, and expiry.
- **Models** are Mongoose schemas used to validate and query MongoDB documents.
- **Validators** define accepted request fields and rules using Zod.

This project uses controllers that often call Mongoose directly, plus selected services for shared or multi-step workflows. It is not necessary to add another architecture layer for every simple database operation.

## A request example

When a patient books an appointment:

1. Express matches `POST /api/v1/appointments`.
2. Authentication middleware reads and verifies the access cookie.
3. Role middleware checks that the user is a patient.
4. Validation middleware parses the request body.
5. The appointment controller checks and claims a future slot.
6. Mongoose creates the appointment and links it to the slot.
7. The API returns a JSON response with the appointment.

## Database requests

Mongoose methods such as `findOne`, `findById`, `create`, `findOneAndUpdate`, and `countDocuments` read and change MongoDB records. `populate()` replaces a referenced ObjectId in a query result with selected fields from the related document. It is similar to retrieving related data, but MongoDB still stores the reference as an ObjectId.

Some workflows use conditional updates so the database checks a condition and applies a change together. For example, booking a slot only succeeds if it is still unbooked. This prevents two requests from both claiming the same slot.

## Errors and API responses

Controllers pass errors to Express's shared error handler. Successful API responses generally include `success: true` and a `data` object. Errors use an HTTP status code and a readable message. The frontend uses the status and message to show an error or ask the user to retry.

## Security boundaries

Authentication answers, "Who is making this request?" Authorization answers, "Is this user allowed to perform this action on this record?" Both belong on the backend. A hidden button or a React route guard alone cannot prevent a user from sending a direct API request.

Report downloads are not exposed as public file URLs. The report controller checks the patient's ownership, active record-specific consent, assigned laboratory, or admin role before returning a private PDF.
