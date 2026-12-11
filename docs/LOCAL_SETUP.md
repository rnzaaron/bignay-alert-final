# Local development setup

## Prerequisites

- Node.js 22.22.3 or newer
- npm
- MongoDB 7+ locally or a MongoDB Atlas database

## Configure the environment

From the repository root, copy the template:

    Copy-Item .env.example .env

Edit .env and set:
- MONGODB_URI to your own local/Atlas connection string.
- ADMIN_USERNAME and ADMIN_EMAIL for the initial administrator.
- ADMIN_PASSWORD to a unique password of at least 12 characters.
- CLIENT_ORIGIN to the Angular dev origin if it differs from localhost:4200.

Do not commit .env or share real credentials. The first administrator is bootstrapped when no administrator exists and the environment values are present.

## Install dependencies

    npm ci
    npm ci --prefix frontend

## Run the complete app

    npm run dev

This builds Angular and starts the Node API + WebSocket server on port 3000. Open http://localhost:3000.

## Run the frontend separately during development

Terminal 1 (API):

    npm start

Terminal 2 (Angular dev server):

    npm --prefix frontend start

The Angular dev server proxies /api and /ws to http://localhost:3000. Open http://localhost:4200.

For phone testing, prefer the full app on the computer's LAN IP (http://COMPUTER-LAN-IP:3000). Use HTTPS for production GPS and browser notification permissions. If you use a separate dev origin, set CLIENT_ORIGIN to that exact origin.

## Verification commands

    npm run lint
    npm run build
    npm test

The lint command checks Node syntax. The build command compiles the Angular production frontend. The test command runs the Angular unit tests.

## Docker Compose option

After configuring .env with a unique first-administrator password:

    docker compose up --build -d

Open http://localhost:3000. Follow logs with:

    docker compose logs -f app

Stop the containers with:

    docker compose down

The named MongoDB volume is retained when containers stop. The local Compose database is intended for development/demo use; use a secured managed MongoDB service for public production.

## Demo data warning

SEED_DEMO_DATA is false by default. It must remain false on any public/production database. Enabling it creates sample users with example passwords and synthetic incidents. Use only on a disposable local database.

## Production checklist

- Configure HTTPS and secure cookies.
- Set CLIENT_ORIGIN to the exact deployed frontend origin.
- Keep SEED_DEMO_DATA=false.
- Use a strong, unique administrator password.
- Verify official hotline numbers, evacuation center details, and zone boundaries with Barangay Bignay.
- Review session expiration/storage and MongoDB snapshot concurrency before public emergency use.
- Test role boundaries, incident ownership, messaging, WebSocket authorization, GPS privacy, and database backup/restore.
