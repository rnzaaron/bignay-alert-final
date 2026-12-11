# Implementation and verification status

Last updated: 2026-12-11

## Application architecture

The final repository uses one production application stack:

- Angular 22 standalone frontend in `frontend/`
- Express 5 + Node.js 22 REST API and WebSocket server in `server.js`
- MongoDB persistence in `server/persistence.js`
- Shared domain data and business rules in `server/data.js`

The code is based on the original Jarvis application. The earlier Django backend remains untouched in the original repository as a reference for its models, permissions, serializers, and historical tests. Django and Express are not run as competing production APIs.

## Implemented application areas

- Resident registration with privacy consent and ID document review/approval
- Resident SOS and incident submission with GPS coordinates, photo attachment, and priority
- Resident incident history, status tracking, and two-way incident messaging
- Responder profiles, specializations, duty availability, live GPS, distance/ETA, and dispatch assignment
- Administrator command center, incident verification, duplicate review, responder assignment, resident/staff management, and ID verification
- Emergency zones, announcements, notifications, and WebSocket event delivery
- Safety check-ins / roll call
- Hotline and evacuation-center directories
- Dashboard statistics, response-time analytics, CSV incident reports, and activity logs
- PWA application shell and offline incident queue
- Dockerfile and Docker Compose stack with a persistent local MongoDB volume

## Security and privacy work

- Demo accounts are disabled by default; first administrator is bootstrapped from local environment variables.
- Real `.env` files are excluded from Git and Docker build context; only `.env.example` is committed.
- Password hashes use bcrypt; login attempts are throttled.
- CSRF checks apply to login, registration, and other state-changing API requests; token comparison is constant-time.
- CORS allows same-origin and explicitly configured origins; localhost/LAN development origins are disabled in production.
- WebSocket connections require a valid session and validate browser origins; sockets close on logout, account deactivation, and eight-hour session expiry.
- Incident messages are limited to the reporter, assigned responder, and administrators.
- Precise responder GPS is limited to the responder, administrators, and the reporter of that responder's active assigned incident. The same audience is used for live GPS WebSocket updates.
- Continuous responder GPS sharing starts only while the responder is on duty and stops when availability is set to OFFLINE.
- Offline incident queue entries are bound to the authenticated account and are only synced for that same account.
- PWA service worker caches the app shell/static assets, not authenticated API responses or WebSocket traffic.
- Production Docker runtime runs as the non-root Node user.
- The health endpoint pings MongoDB and reports a degraded state when database connectivity or persistence writes fail.

See `SECURITY-REVIEW.md` for remaining risks. These measures are not a formal penetration-test certification.

## Verified by GitHub Actions

Latest full green verification at commit: `09094a70da8001d417a00cb6e87a1488624b93f5`.

- Root `npm ci` completed successfully.
- Frontend `npm ci` completed successfully.
- Frontend `npm audit --audit-level=moderate` passed with no reported vulnerabilities after updating the affected transitive dependency.
- Node syntax checks passed.
- Angular production build passed.
- Production Docker image build passed.
- Six Node backend unit tests passed.
- One Angular frontend unit test passed.
- MongoDB-backed API integration test passed against a disposable MongoDB 7 service. It covered administrator bootstrap/login, resident registration and approval, resident incident creation, incident ownership restrictions, responder provisioning, admin assignment, responder dispatch status, precise GPS access over REST and WebSocket for the assigned reporter, denial of precise GPS to unrelated residents, invalid GPS-coordinate rejection, eight-hour session expiry, account-deactivation revocation, logout/WebSocket closure, CSRF rejection, and untrusted-origin rejection.
- CI credentials are generated per run and masked in logs.

## Not yet verified

- Physical Android/iOS GPS behavior, browser permission prompts, and continuous tracking during actual duty use
- Production HTTPS deployment, secure cookie behavior behind the chosen hosting proxy, and real-device PWA installation
- MongoDB snapshot reload, multi-instance behavior, concurrent writes, crash recovery, and backup/restore
- Persistent session storage and a production-grade session rotation/revocation strategy (sessions expire after eight hours and clear when the Node process restarts)
- Full manual browser workflows across all Resident, Responder, and Administrator screens
- Actual Barangay Bignay hotline numbers, evacuation centers, and emergency-zone boundaries
- Formal security review/penetration testing and operational approval by Barangay Bignay

## Remaining completion gates

1. Run and record full manual role-based browser tests on desktop and mobile.
2. Test GPS permission, duty start/stop, and live tracker updates on physical devices.
3. Validate MongoDB persistence recovery, concurrency limits, and backup/restore.
4. Add a production-grade persistent session store with expiry and rotation.
5. Confirm emergency contact data, facilities, and zone boundaries with barangay officials.
6. Deploy behind HTTPS with production MongoDB credentials, network restrictions, monitoring, and tested backups.
7. Obtain operational sign-off before using the application for real emergency dispatch.

A source file or passing build does not by itself make a feature operationally complete. Bignay Alert must not be treated as a replacement for official emergency services.
