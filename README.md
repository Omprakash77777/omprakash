# TaskFlow

TaskFlow is a full-stack productivity application for organizing tasks, deadlines, habits, and focus sessions. The existing frontend is a static HTML/CSS/JavaScript app, while the Express API uses MongoDB and JWT authentication.

## Features

- Task creation, editing, completion, subtasks, priorities, categories, tags, deadlines, archive/restore, search, filters, sorting, and drag-and-drop ordering.
- Dashboard summary, deadline calendar, notifications, and task-based analytics.
- Focus timer with saved session history.
- Private habit tracking with daily completion history and streak summaries.
- Profile details, password, uploaded profile icons, theme, and focus/break preferences.
- Authenticated JSON backup and task CSV export.
- Responsive black, bronze, and champagne-gold interface with dark/light themes.

## Technology

- Frontend: HTML, CSS, browser JavaScript modules
- Backend: Node.js, Express
- Database: MongoDB Atlas with Mongoose
- Authentication: JWT and bcryptjs
- Deployment: Netlify frontend and Render backend

## Project structure

```text
backend/
  server.js              Express API, Mongoose models, authentication, and routes
  server.test.js         API tests using in-memory model stubs
frontend/
  index.html             Landing page and application views
  style.css              Application styles and responsive layouts
  script.js              Application startup and event coordination
  modules/
    api.mjs              Authenticated API client and endpoint definitions
    auth.mjs             Login, registration, logout, and session handling
    task-management.mjs  Task state, CRUD, rendering, and ordering
    dashboard.mjs        Dashboard summary and weekly task overview
    calendar.mjs         Calendar rendering and date selection
    analytics.mjs        Task-based charts and productivity calculations
    notifications.mjs    Deadline notification rendering
    settings.mjs         Profile, password, and preference workflows
    focus.mjs            Focus timer and session history
    habits.mjs           Habit CRUD, completion tracking, and history
    exports.mjs          JSON backup validation and CSV/JSON downloads
    theme.mjs            Theme application and persistence
    utils.mjs            Shared date, validation, escaping, and display helpers
  *.test.js              Frontend module and interaction tests
screenshots/             Genuine screenshots captured from the running frontend
```

The screenshots are real browser captures of the local frontend. Authenticated views use browser-only demonstration fixtures; they do not represent live accounts, production data, or live backend verification.

## Requirements

- Node.js 18 or later
- npm
- MongoDB Atlas database (or another MongoDB deployment)

## Install and run

Install the backend dependencies from the repository root:

```sh
npm install
```

Create a `.env` file at the repository root or in `backend/` (the root file is preferred when both exist):

```dotenv
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=use_a_long_random_secret_value
PORT=5000
```

Do not commit `.env` files or place secrets in frontend files. `PORT` is optional; the backend defaults to port `5000`.

Start the API:

```sh
npm start
```

Serve `frontend/` from a local static HTTP server, such as the VS Code Live Server extension or Python's built-in server:

```sh
py -m http.server 5500 --directory frontend
```

Open the static server URL in a browser. The frontend is currently configured to use the deployed Render API at `https://omprakash-1.onrender.com`; no local API URL was introduced.

## Deployment

### Netlify

- Publish directory: `frontend`
- Build command: none
- Keep the existing Netlify site and deployment settings.

### Render

- Start command: `npm start`
- Configure `MONGO_URI` and `JWT_SECRET` in Render's environment settings.
- Render provides `PORT`; the server uses it when present.

The frontend's existing API endpoints remain configured for the deployed Render service. Uploaded profile icons use authenticated endpoints and are stored as bounded image data on each MongoDB user record; no external storage service or data migration is required.

## Tests

Run all automated backend and frontend tests from the repository root:

```sh
npm test
```

The API tests start the Express app without connecting to MongoDB and stub Mongoose model methods in memory. They cover authentication, validation, task CRUD and ownership, profile/password/preferences and profile-image validation/ownership, habit completion and ownership, focus history, and export behavior. Frontend tests exercise the API client and module-level interactions without live credentials or a production database.

## Security notes

- The backend requires `JWT_SECRET` when started as a server and `MONGO_URI` for database connection.
- Password hashes are selected only for password verification/change flows and are not returned by user profile endpoints.
- Task, habit, focus-session, and export queries are scoped to the authenticated user.
- Exports omit authentication credentials; CSV fields are quoted and formula-prefixed values are neutralized.
- Use environment settings for deployment secrets; never include real secrets in source control.
