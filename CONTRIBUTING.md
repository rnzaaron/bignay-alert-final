# Contributing to Bignay Alert

This repository is public so project members can clone it and collaborate.

## First-time setup

1. Clone the repository.
2. Copy .env.example to .env.
3. Set your own MongoDB URI and a unique administrator password. Never share a real .env file in chat or commit it.
4. Install dependencies:

       npm ci
       npm ci --prefix frontend

5. Start the full application:

       npm run dev

## Branch and pull-request workflow

- Keep main deployable; do not push unfinished work directly to main.
- Create a feature branch, for example feature/resident-notifications or fix/gps-permissions.
- Keep each pull request focused and include a short test summary.
- Resolve review comments and wait for GitHub Actions to pass before merging.
- Do not commit node_modules, frontend/dist, local database files, uploaded identity documents, or .env.

## Before opening a pull request

Run:

    npm run lint
    npm run build
    npm test

The MongoDB integration suite is run by CI with a disposable MongoDB service. To run it locally, start MongoDB, start the API with the CI environment variables, and run:

    npm run test:integration

## Sensitive information

- Never commit database connection strings, credentials, tokens, real resident identity documents, or production GPS exports.
- Use .env.example for variable names and safe placeholders only.
- Keep SEED_DEMO_DATA=false except on a disposable local database.
- Do not use real emergency reports or real identity documents in development/testing.
