# Bignay Alert

Emergency reporting and response coordination for Barangay Bignay, Valenzuela City.

## Project status

This is the clean final-application repository. Implementation is active and **not yet production-complete**. See docs/PHASE_STATUS.md for implemented work, remaining features, and verification gaps.

## Roles and current capabilities

- **Resident:** account registration/login, one-tap SOS with GPS, incident reporting/history, notifications, and barangay announcements.
- **Responder:** assigned incident register, availability, incident status updates, and browser GPS streaming while on duty.
- **Administrator:** initial admin bootstrap, responder account provisioning, incident review/assignment, announcements, emergency-zone APIs, and audit-log APIs.

## Stack

- Angular standalone frontend in client/
- Node.js + Express API in server/
- MongoDB via Mongoose
- MongoDB-backed HTTP sessions, HTTP-only cookies, CSRF protection, role authorization

MongoDB is the single production data store. Do not run two competing production APIs for the same workflows.

## Requirements

- Node.js 22.22.3 or newer
- npm 10+
- MongoDB 7+ or MongoDB Atlas

## Quick start (PowerShell)

1. Copy the environment template:

       Copy-Item .env.example .env

2. Edit .env. Set your MongoDB URI, a unique SESSION_SECRET (at least 32 characters), and initial admin values. Do not use example placeholders.

3. Install dependencies:

       npm install

4. Create the first administrator account:

       npm run seed:admin

   The seed command creates an admin only if the email does not already exist.

5. Start the API:

       npm run dev:server

6. In a second terminal, start Angular:

       npm run dev:client

7. Open the Angular URL printed by the CLI (normally http://localhost:4200). API health check: http://localhost:3000/api/health.

See docs/LOCAL_SETUP.md for more details and API routes.

## Security

- Real .env files are ignored by Git. Only .env.example is committed.
- Passwords are bcrypt-hashed.
- Sessions are stored in MongoDB and use HTTP-only cookies.
- Unsafe API requests require a session-bound CSRF token.
- Resident incident access is scoped to the reporter; responder access is scoped to assigned incidents.
- Live GPS is sensitive. Keep it limited to authorized dispatch workflows and enforce retention/access rules before production.

## Emergency-use disclaimer

Bignay Alert is a coordination aid and is not a replacement for official emergency hotlines, local emergency services, or established dispatch procedures. During a life-threatening emergency, contact official emergency services immediately.

## Verification

GitHub Actions is configured for server tests and an Angular production build. Do not treat a feature as complete until the relevant tests, role/permission checks, device checks, and deployment checks pass.