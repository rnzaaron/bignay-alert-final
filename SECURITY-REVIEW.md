# Security review

Scope: authentication, CSRF, CORS, WebSocket access, incident privacy, responder GPS, and public demo data in the Jarvis Node API.

## Protections present in the final repository

- Login uses bcrypt password hashes.
- Login attempts are throttled by client IP.
- Session cookies are HTTP-only, SameSite=Lax, and Secure in production.
- State-changing API requests require a CSRF cookie/header pair; login and registration are protected too.
- CSRF token comparison uses a constant-time comparison.
- CORS accepts the configured origin or same-origin requests; localhost/LAN development origins are enabled only outside production.
- WebSocket handshakes validate browser origin and require a valid session; sockets close on logout, account deactivation, or eight-hour session expiry.
- Incident message read/write routes call canAccessIncident, limiting access to the reporter, assigned responder, and administrators.
- Responder listings pass through sanitizeResponderForViewer; precise GPS is returned to the responder, administrators, and the reporter of that responder's active assigned incident only.
- Live responder-location WebSocket events use the same authorized audience.
- Public demo accounts are no longer seeded by default. Initial administrator credentials are supplied through local environment variables.
- Standard browser security headers are set.
- The PWA service worker caches the application shell/static assets only; authenticated API responses and WebSocket traffic are not cached.

## Remaining risks and required production work

1. **Session lifecycle:** sessions expire after eight hours and are cleared on restart, but they are held in memory. Add a persistent session store and session rotation/revocation review before production.
2. **MongoDB persistence model:** the app persists a whole application-state snapshot in one collection. Load/save behavior, simultaneous updates, crash recovery, and backup/restore need dedicated tests.
3. **Sensitive ID documents:** resident ID images are stored as data URLs in application state. Define access controls, encryption, retention, audit, and deletion policy; minimize exposure in API responses.
4. **GPS privacy:** precise responder coordinates are sensitive. Verify every endpoint and WebSocket event, obtain explicit duty/location consent, define retention, and restrict access to active incident workflows.
5. **Offline data:** the Angular client uses browser storage for its offline incident queue. Define retention, device-sharing, logout-clearing, and local-data protection behavior before storing real resident details on shared devices.
6. **Operational data:** hotline numbers, evacuation centers, and zone coordinates must be verified by Barangay Bignay before use. Demo values must not be represented as verified official data.
7. **Deployment:** use HTTPS, secure cookies, exact CLIENT_ORIGIN, protected MongoDB credentials, network restrictions, monitoring, and tested backups.
8. **Testing:** perform endpoint authorization tests, CSRF tests, login throttling tests, WebSocket origin/session tests, and a security review of the final deployed build.

This document is not a formal penetration-test certification. Do not deploy the system for real emergency dispatch until the remaining risks are reviewed and tested.
