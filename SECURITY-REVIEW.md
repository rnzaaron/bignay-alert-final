# Security review

Scope: authentication, CSRF, CORS, WebSocket access, incident privacy, responder GPS, and public demo data in the Jarvis Node API.

## Protections present in the final repository

- Login uses bcrypt password hashes.
- Login attempts are throttled by client IP.
- Session cookies are HTTP-only, SameSite=Lax, and Secure in production.
- State-changing API requests require a CSRF cookie/header pair; login and registration are protected too.
- CSRF token comparison uses a constant-time comparison.
- CORS accepts only configured/local development origins or the request's own origin.
- WebSocket handshakes validate browser origin and require a valid session.
- Incident message read/write routes call canAccessIncident, limiting access to the reporter, assigned responder, and administrators.
- Responder listings pass through sanitizeResponderForViewer; detailed GPS is limited to authorized viewers.
- Public demo accounts are no longer seeded by default. Initial administrator credentials are supplied through local environment variables.
- Standard browser security headers are set.

## Remaining risks and required production work

1. **Session lifecycle:** sessions are held in memory and are cleared on restart. Add expiry, rotation, and a persistent session store before production.
2. **MongoDB persistence model:** the app persists a whole application-state snapshot in one collection. Load/save behavior, simultaneous updates, crash recovery, and backup/restore need dedicated tests.
3. **Sensitive ID documents:** resident ID images are stored as data URLs in application state. Define access controls, encryption, retention, audit, and deletion policy; minimize exposure in API responses.
4. **GPS privacy:** precise responder coordinates are sensitive. Verify every endpoint and WebSocket event, obtain explicit duty/location consent, define retention, and restrict access to active incident workflows.
5. **Operational data:** hotline numbers, evacuation centers, and zone coordinates must be verified by Barangay Bignay before use. Demo values must not be represented as verified official data.
6. **Deployment:** use HTTPS, secure cookies, exact CLIENT_ORIGIN, protected MongoDB credentials, network restrictions, monitoring, and tested backups.
7. **Testing:** perform endpoint authorization tests, CSRF tests, login throttling tests, WebSocket origin/session tests, and a security review of the final deployed build.

This document is not a formal penetration-test certification. Do not deploy the system for real emergency dispatch until the remaining risks are reviewed and tested.
