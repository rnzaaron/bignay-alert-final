# Bignay Alert

Bignay Alert is an emergency reporting and response coordination system for Barangay Bignay, Valenzuela City.

## Application architecture

- Angular 22 standalone frontend in frontend/
- Express 5 + Node.js 22 API and WebSocket server in server.js
- MongoDB persistence in server/persistence.js
- Shared application data and business rules in server/data.js

This final repository reuses the original Jarvis application rather than replacing it with a parallel backend. Django remains available in the original repository as a reference for the earlier REST models, permissions, and tests. The final application has one production API: the Jarvis Node server.

## Roles and capabilities

- **Resident:** account registration with privacy consent and ID verification, SOS/incident reporting, incident tracking, personal notifications, two-way incident messages, safety check-ins, hotlines, evacuation centers, and profile preferences.
- **Responder:** assigned missions, availability, live GPS updates, distance/ETA, status transitions, and incident messaging.
- **Administrator:** command-center dashboard, incident verification and dispatch, responder and resident management, ID verification, emergency zones, announcements, roll call, evacuation centers, hotlines, reports, and activity logs.
- **Shared:** role-based access, MongoDB persistence, CSRF protection, WebSocket updates, and offline incident queue support in the Angular client.

## Requirements

- Node.js 22.22.3 or newer
- npm
- MongoDB 7+ or MongoDB Atlas

## First-time setup (PowerShell)

1. Copy the safe environment template:

       Copy-Item .env.example .env

2. Open .env and set:
   - MONGODB_URI to your local MongoDB or Atlas URI.
   - ADMIN_USERNAME to the first administrator username.
   - ADMIN_EMAIL to the administrator email.
   - ADMIN_PASSWORD to a unique password with at least 12 characters.
   - CLIENT_ORIGIN to the public frontend origin when hosting the frontend separately.

   The first administrator is created on startup when no administrator exists and these environment values are present. Do not use a sample/demo password.

3. Install the API dependencies:

       npm install

4. Install the Angular dependencies:

       npm --prefix frontend ci

5. Build the frontend and start the full application:

       npm run dev

6. Open http://localhost:3000.

The app serves the compiled Angular application and the API from the same origin. For frontend-only development, run npm --prefix frontend start in a second terminal; the Angular dev server proxies /api and /ws to the Node server on port 3000.

## Run with Docker Compose

Docker is the easiest way to run the full app and a local MongoDB instance together.

1. Copy the environment template:

       Copy-Item .env.example .env

2. Set `ADMIN_USERNAME`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` (12+ characters) in `.env`. Keep `SEED_DEMO_DATA=false`.

3. Build and start the stack:

       docker compose up --build -d

4. Open http://localhost:3000.

Check the application and database containers:

       docker compose ps
       docker compose logs -f app

Stop the app without deleting its database:

       docker compose down

To permanently delete the local MongoDB volume and all local app data, use `docker compose down -v`. Do not run that command unless you intentionally want to erase the database.

## Docker Compose

For a containerized local deployment:

1. Copy .env.example to .env and set ADMIN_USERNAME, ADMIN_EMAIL, and a unique ADMIN_PASSWORD.
2. Run:

       docker compose up --build -d

3. Open http://localhost:3000.
4. View logs with docker compose logs -f app.
5. Stop with docker compose down. The MongoDB named volume is retained; use docker compose down -v only when you intentionally want to delete the local database.

The Compose MongoDB service is for local development/demo use and is not exposed on a host port. For public deployment, use a secured managed MongoDB deployment with authentication, backups, and network restrictions.

## Demo data

SEED_DEMO_DATA defaults to false. Set it to true only for local demonstrations on a disposable database. Demo mode creates sample accounts with published example passwords and sample incidents. **Never enable demo seeding on a public or production database.**

## Security notes

- Real .env files are ignored by Git. Only .env.example is committed.
- Login attempts are rate-limited.
- State-changing API requests require the CSRF cookie/header pair.
- Browser API and WebSocket origins are checked against the configured origin allow-list.
- WebSocket clients must have an authenticated session.
- Incident messages are restricted to the reporter, assigned responder, and administrators.
- Responder GPS fields are reduced for viewers who are not authorized to see precise location.
- Sessions are held in memory and are cleared when the server restarts; users must sign in again after a restart.

## Operational cautions

Verify local emergency hotline numbers, evacuation center details, zone boundaries, and responder procedures with Barangay Bignay before public launch. The system is an emergency coordination aid, not a replacement for official emergency services. During a life-threatening emergency, contact official emergency services immediately.

## Verification status

GitHub Actions has passed root/frontend dependency installation, the frontend moderate-severity dependency audit, Node syntax checks, the Angular production build, six backend unit tests, one Angular unit test, and a MongoDB-backed API integration smoke test covering administrator login, responder provisioning, CSRF, and CORS. Full resident-to-responder dispatch, physical-device GPS, persistence recovery, and production deployment are still unverified. See docs/PHASE_STATUS.md for the verification record and remaining work.