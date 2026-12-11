# Local development setup

## Prerequisites

- Node.js 22 LTS (Node 20+ is the minimum declared server runtime)
- npm 10+
- MongoDB 7+ locally, or a MongoDB Atlas database

## Configure environment

From the repository root, copy `.env.example` to `.env` and replace every placeholder. Generate a long random `SESSION_SECRET`. Set `MONGODB_URI` to your own database. Never put production credentials in GitHub or share them in chat.

For the initial administrator, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` of at least 12 characters in your local `.env`. Then run `npm run seed:admin` once. The seed script does not overwrite an existing account.

## Install and run

```powershell
npm install
npm run dev:server
```

In a second terminal:

```powershell
npm run dev:client
```

Open the Angular development URL printed by the CLI (normally `http://localhost:4200`). The API health check is `http://localhost:3000/api/health`.

## Current API surface

- `GET /api/health`, `GET /api/csrf`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET|POST /api/incidents`, `GET /api/incidents/:id`, `PATCH /api/incidents/:id/status`
- `GET|POST /api/responders`, `PATCH /api/responders/me/availability`, `POST /api/responders/me/location`, `POST /api/responders/incidents/:id/assign`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`
- `GET|POST /api/announcements`, `GET|POST /api/zones`, `GET /api/activity-logs`

All unsafe API requests require the session-bound `X-CSRF-Token` obtained from `GET /api/csrf`. Session cookies are HTTP-only. The browser client sends credentials and refreshes its CSRF token after login.

## Limitations to resolve before production

This is an active implementation, not a production-certified emergency dispatch service. Complete and verify role provisioning, assignment transitions, notification delivery, GPS retention and consent, polygon/map rendering, backup/restore, deployment origin and secure cookie settings, accessibility, and end-to-end tests. Do not expose live responder coordinates or resident data to public clients. Use official emergency channels for real emergencies.
