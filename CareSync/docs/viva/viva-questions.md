# CareSync Viva Questions and Simple Answers

## Project and architecture

### 1. What is CareSync?
CareSync is a MERN healthcare coordination prototype for patients, doctors, lab staff, pharmacy staff, and administrators.

### 2. What problem does the project address?
It brings several coordination tasks, such as searching for care and tracking requests, into one application.

### 3. What does MERN stand for?
MongoDB, Express.js, React, and Node.js.

### 4. Why did you use React?
React lets me build the interface from reusable components and update it when state changes.

### 5. What does Express do?
Express runs the backend routes and middleware that receive and respond to HTTP requests.

### 6. What does Node.js do?
Node.js runs the JavaScript backend outside the browser.

### 7. What does MongoDB store?
It stores users, providers, appointments, bookings, inventory, reports, and other application records as documents.

### 8. What is Mongoose?
Mongoose is the library used to define MongoDB document schemas and query the database.

### 9. What is an API?
An API is a defined way for the frontend and backend to exchange requests and responses.

### 10. What is middleware?
Middleware is code that runs during a request before or after a controller. It can validate a user, check a role, validate input, or handle errors.

### 11. What is the difference between a route and a controller?
A route matches an HTTP method and URL and attaches middleware. A controller performs the request handling and sends a response.

### 12. Why does the project use `/api/v1`?
It gives API endpoints a common prefix and leaves room to introduce a new API version later.

## React and frontend

### 13. What is a React component?
A component is a reusable function that returns JSX for part of the interface.

### 14. What is JSX?
JSX is JavaScript syntax that lets React describe interface elements in an HTML-like form.

### 15. What is `useState` used for?
It stores values that can change on a page, such as form input or API results.

### 16. What is `useEffect` used for?
It runs side effects after rendering, such as loading data from an API.

### 17. What does React Router do?
It maps browser paths to React pages without requiring a separate page file for every URL load.

### 18. Why is there an `AuthContext`?
It makes the current user and session actions available to components that need them.

### 19. Why use a shared Axios client?
It keeps the API base URL, cookie settings, error handling, and token-refresh behavior in one place.

### 20. Does a React role guard secure an API?
No. It improves navigation, but the Express backend must also authenticate and authorize every protected API request.

### 21. Where does dashboard data come from?
Dashboard pages request it from the backend API, which reads MongoDB. The pages should not substitute hardcoded demo records.

### 22. What is a loading state?
It tells the user that an API request is still in progress.

## Backend and security

### 23. What is CRUD?
CRUD means Create, Read, Update, and Delete.

### 24. How does request validation work?
Zod schemas check request bodies or query values before the controller receives validated data.

### 25. Why does the backend validate data if the frontend has forms?
Frontend checks help users, but a client can be bypassed. The server must validate data because it is the trusted boundary.

### 26. How are passwords stored?
The backend hashes passwords with bcrypt and stores the result in `passwordHash`; it never stores the submitted password as plain text.

### 27. What is a JWT?
A JSON Web Token is a signed token that can carry claims such as a user's ID and role.

### 28. Why are there access and refresh tokens?
The short-lived access token authenticates normal requests. The longer-lived refresh token is used to get a new access token without asking the user to sign in again.

### 29. Why use HTTP-only cookies?
JavaScript in the browser cannot read an HTTP-only cookie, which helps protect tokens from scripts that run in the page.

### 30. What does authentication mean?
Authentication checks who the user is, for example by verifying the access token and loading the active account.

### 31. What does authorization mean?
Authorization checks what the authenticated user is allowed to do, such as whether the user's role can use an admin route.

### 32. What is role-based access control?
It restricts features or API routes based on a user's role, such as `patient`, `doctor`, `lab_staff`, `pharmacist`, or `admin`.

### 33. What is an ownership check?
It verifies that the current user owns or manages the specific record before the server returns or changes it.

### 34. Why does the backend check request origins?
The origin check helps protect cookie-authenticated state-changing requests from untrusted websites.

### 35. Why are report files private?
Medical reports should only be available to authorized people. CareSync stores them outside public static files and checks access in the download API.

## Database and workflows

### 36. What is an ObjectId reference?
It is a MongoDB ID stored in one document to point to a document in another collection.

### 37. What does `populate()` do?
It asks Mongoose to fetch selected fields from a referenced document and include them in the query result.

### 38. How are an appointment and a doctor slot connected?
The appointment stores its patient, doctor, provider, and slot IDs. The slot stores a booking flag and a reference back to its appointment.

### 39. How does CareSync reduce appointment double-booking?
The backend atomically updates a slot only when it is still unbooked and in the future. If the condition no longer matches, the booking fails.

### 40. How is a lab booking different from an appointment?
A lab booking is a request for a test at a lab. The lab must confirm it; it does not reserve a live appointment slot.

### 41. What is the purpose of `TestCatalog`?
It stores shared diagnostic test details. It is not a per-laboratory inventory or pricing collection.

### 42. How are medicine and inventory different?
`Medicine` is the shared catalog entry. `Inventory` records how much of that medicine a particular pharmacy has and its price.

### 43. What is reserved stock?
It is inventory temporarily held for pending requests. Available stock is the total quantity minus the reserved quantity.

### 44. What happens when a pharmacy rejects a reservation?
The reservation status changes and the reserved quantity is released so it can be available again.

### 45. What is a `CareJourney`?
It is a patient's timeline of events such as appointment and lab-booking changes, linked to the source records.

### 46. What does consent do?
It grants a specific recipient access to a specific patient record for a limited time. It can be revoked, and it can expire.

### 47. What is an audit log?
It records who attempted a sensitive action and whether it succeeded, without storing the medical content itself.

### 48. Why does an appointment store booking details as a snapshot?
The snapshot can preserve details such as the displayed doctor/provider name or fee from the time of booking, even if a profile changes later.

## Testing and limitations

### 49. What checks were run during this refactoring?
Frontend lint and the production build passed. Backend ESLint passed. The backend test command could not run tests because Vitest found no test files in the current working tree.

### 50. Does a successful frontend build prove all workflows work?
No. A build checks that the frontend can be bundled. It does not prove that MongoDB, browser login, permissions, or live booking workflows work.

### 51. Does CareSync currently have per-lab test prices?
The source has no `LabInventory` model or per-lab pricing API. The booking schema has a price snapshot field, but normal booking creation does not populate it.

### 52. What is a limitation of the expiry jobs?
Reservation and waitlist expiry jobs run inside the server process. A production system with multiple server instances would need a distributed or durable scheduler.

### 53. Why should demo accounts only be used locally?
They use synthetic demonstration data and shared sample credentials. They must never be treated as real or production accounts.

### 54. What would you improve next?
I would restore or add focused automated tests, run browser workflows against a disposable MongoDB database, and then address documented gaps such as per-lab pricing only if the product requirements call for it.
