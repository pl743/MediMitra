# Authentication Explanation

## Registration

The frontend sends registration details to `POST /api/v1/auth/register`. The Zod registration validator trims and normalizes values, checks name/email/password rules, and accepts only `patient`, `doctor`, `lab_staff`, or `pharmacist`. The admin role cannot be self-selected through registration.

The controller passes validated data to the authentication service. The service checks for an existing email, hashes the password with `bcryptjs`, and creates the user. It never saves the plain-text password.

## Password hashing

The stored field is `passwordHash`, not `password`. The schema uses `select: false`, so normal Mongoose queries do not return it. During login, the service explicitly selects the hash and compares it with the submitted password using bcrypt.

Hashing is one-way: the server checks a password by comparing it to the stored hash. It does not decrypt the hash to recover the password.

## Login and JWTs

After checking the account is active and the password matches, the server creates two JSON Web Tokens (JWTs):

- **Access token:** short-lived (15 minutes by default); used to authenticate API requests.
- **Refresh token:** longer-lived (7 days by default); used to request a new access token.

The access token includes the user's ID and role. The refresh token contains only the user's ID. Both secrets come from backend environment variables and must not be committed or placed in frontend variables.

The server stores a SHA-256 hash of the refresh token in the `User` document, not the raw refresh token. Logout removes that stored hash, invalidating the refresh token.

## Cookies and session restoration

The tokens are set as HTTP-only cookies. Browser JavaScript cannot read them. In production the cookies are marked `Secure` and use the production SameSite setting; the refresh cookie is limited to auth routes.

When the app opens, `AuthContext` requests `/auth/me`. If the access token has expired, the frontend can call `/auth/refresh`, then try `/auth/me` again. The shared API client reuses one refresh request when several API calls need refresh at the same time.

Logout calls `/auth/logout`; the server invalidates the stored refresh-token hash and clears the cookies.

## Authentication and authorization middleware

1. `authenticate` reads the access-token cookie and verifies its signature and expiry.
2. It loads the user and checks that the account still exists and is active.
3. It puts the verified user ID, role, and email on `req.user`.
4. `authorize('patient')`, `authorize('admin')`, or another role guard checks whether that role can use a route.
5. Controllers still check record ownership or provider assignment where needed.

`ProtectedRoute` in React hides pages from the wrong user experience. It does not replace backend middleware; a user can bypass the browser interface and call an API directly.

## Request validation and origin checks

Zod validation runs before controllers on protected request bodies and queries. Only schema-approved fields are passed as validated data, which helps prevent accidental mass assignment.

The server checks `Origin` or `Referer` on state-changing requests. Credentialed CORS is restricted to the configured frontend origin. These checks complement HTTP-only cookies and help protect cookie-authenticated requests.

## Viva summary

> The user logs in with an email and password. The backend compares the password with a bcrypt hash and returns tokens in HTTP-only cookies. Authentication middleware verifies the access token and loads the active user. Role middleware restricts routes, while controllers check ownership and consent for individual records.
