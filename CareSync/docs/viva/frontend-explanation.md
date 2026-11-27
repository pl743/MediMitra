# Frontend Explanation

## Where the frontend starts

The browser entry point is `client/src/main.jsx`. It renders the React application and enables the router. `client/src/App.jsx` declares the main routes and wraps them in the authentication provider and shared `AppShell`.

## Pages and components

- `client/src/pages/` contains full pages such as the patient dashboard, doctor directory, appointment history, lab dashboard, pharmacy inventory, and admin dashboard.
- `client/src/components/` contains shared pieces such as the application shell, login/register form, loading/error/empty states, and route guards.
- `client/src/context/` stores the signed-in user and session state.
- `client/src/services/api.js` creates the shared Axios client used to call the Express API.
- `client/src/utils/roleNavigation.js` selects the dashboard path for a role.

Pages are React function components. They return JSX, which describes the HTML-like interface. Shared components reduce repeated layout and state messages, but most business-page behavior remains in its page file.

## Routing and protected pages

`App.jsx` maps URL paths to page components. For example, `/doctors` opens the doctor directory, `/dashboard` opens the patient dashboard or redirects to another role's dashboard, and `/lab-dashboard` opens the lab staff dashboard.

`ProtectedRoute` checks the current frontend session and can restrict a page to specific roles. It shows a loading state while the session is checked, sends signed-out users to login, and displays an access message for a different role.

Frontend route guards improve the user experience, but they are not the security boundary. The backend must repeat authentication, role, and ownership checks on every protected API request.

## State and effects

React's `useState` stores values that change while a page is open, such as a search term, API result, current page number, or error message. Updating state asks React to render the page again.

`useEffect` is used for work that happens after a page is rendered, most commonly loading API data. A page may set an `active` flag in the effect and turn it off during cleanup. This prevents a finished request from updating a page after it has unmounted.

Event handlers respond to actions such as form submission, clicking a page button, or changing an appointment status. They call the API and then update page state.

## API calls

The shared Axios client in `client/src/services/api.js`:

- Uses `VITE_API_BASE_URL`, with a local development default.
- Sets `withCredentials: true` so the browser sends authentication cookies.
- Uses `withAuthRefresh()` to refresh an expired access token and retry the original request.
- Reuses one in-progress refresh request when several API calls receive a 401 at the same time.

The frontend does not contain hardcoded demo dashboard records. Pages load data from API routes such as `/appointments/my`, `/admin/analytics`, and `/inventory/pharmacy`.

## A page's common flow

1. React renders the page and its loading state.
2. `useEffect` sends a request through the shared API client.
3. The server returns JSON.
4. The page saves the response or an error in state.
5. React renders the results, an empty state, or an error/retry state.

## Styling

Most page styling uses Tailwind CSS utility classes in JSX. The application also has shared CSS in `client/src/App.css` and `client/src/index.css`. The dashboard layout and responsive classes are part of the existing UI and should be preserved when changing page behavior.

## Beginner-friendly change example

To add a visible message to a page, first find the state or API result that controls it. Then add a simple conditional block in the component's JSX. For API data, do not replace the request with a hardcoded example; update the backend and the page's response handling together if the API shape needs to change.
