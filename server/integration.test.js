import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const base = process.env.BIGNAY_API_URL || 'http://127.0.0.1:3217';

function cookiePair(headers, name) {
  const values = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [headers.get('set-cookie') || ''];
  const line = values.find((value) => value.startsWith(`${name}=`));
  assert.ok(line, `Missing ${name} cookie`);
  return line.split(';')[0];
}


async function expectStatus(response, expected) {
  if (response.status !== expected) {
    const body = await response.text().catch(() => '');
    throw new Error(`Expected HTTP ${expected}, received ${response.status}: ${body}`);
  }
}

async function connectWebSocket(cookie) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(base.replace(/^http/, 'ws') + '/ws', { headers: { Cookie: cookie } });
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function waitForMessage(socket, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error('Timed out waiting for expected WebSocket event.'));
    }, timeoutMs);
    const onMessage = (data) => {
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (!predicate(message)) return;
      clearTimeout(timer);
      socket.off('message', onMessage);
      resolve(message);
    };
    socket.on('message', onMessage);
  });
}

async function getCsrf() {
  const response = await fetch(`${base}/api/csrf/`);
  assert.equal(response.status, 200);
  const cookie = cookiePair(response.headers, 'csrftoken');
  return { cookie, token: cookie.slice('csrftoken='.length) };
}

async function login(username, password, csrf) {
  const response = await fetch(`${base}/api/users/login/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: csrf.cookie,
      'X-CSRFToken': csrf.token,
    },
    body: JSON.stringify({ username, password }),
  });
  await expectStatus(response, 200);
  const sessionHeader = response.headers.getSetCookie().find((value) => value.startsWith('sessionid='));
  assert.ok(sessionHeader, 'Login should set a session cookie');
  assert.match(sessionHeader, /Max-Age=28800/i, 'Session cookie should expire after eight hours');
  return `${csrf.cookie}; ${cookiePair(response.headers, 'sessionid')}`;
}

async function registerAndApprove(username, password, adminCookie, csrf) {
  const image = 'data:image/png;base64,aGVsbG8=';
  const register = await fetch(`${base}/api/users/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: csrf.cookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({
      username,
      email: `${username}@example.invalid`,
      password,
      contact_number: '09170000001',
      address: 'Barangay Bignay, Valenzuela City',
      privacy_consent: true,
      id_front_data: image,
      id_back_data: image,
    }),
  });
  await expectStatus(register, 202);

  const applicationsResponse = await fetch(`${base}/api/users/registrations/`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(applicationsResponse.status, 200);
  const applications = await applicationsResponse.json();
  const application = applications.find((item) => item.username === username);
  assert.ok(application, 'Registration should be visible to administrators');

  const decision = await fetch(`${base}/api/users/registrations/${application.id}/decision/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ status: 'VERIFIED' }),
  });
  await expectStatus(decision, 200);
  return login(username, password, csrf);
}

test('Mongo-backed API verifies auth, CSRF, resident ownership, responder permissions and GPS privacy', { timeout: 60000 }, async () => {
  const health = await fetch(`${base}/api/health/`);
  assert.equal(health.status, 200);
  const healthData = await health.json();
  assert.equal(healthData.database, 'connected');
  assert.equal(healthData.persistence, 'ok');

  const csrf = await getCsrf();
  const adminCookie = await login(process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD, csrf);

  const profile = await fetch(`${base}/api/users/profile/`, { headers: { Cookie: adminCookie } });
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).role, 'ADMINISTRATOR');

  const createResponder = await fetch(`${base}/api/users/staff/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({
      username: 'ci_responder',
      password: process.env.TEST_RESPONDER_PASSWORD,
      role: 'RESPONDER',
      email: 'ci_responder@example.invalid',
      contact_number: '09170000002',
      specialization: 'GENERAL',
      assigned_area: 'Barangay Bignay',
    }),
  });
  await expectStatus(createResponder, 201);

  const responderListForAdmin = await fetch(`${base}/api/responders/`, { headers: { Cookie: adminCookie } });
  assert.equal(responderListForAdmin.status, 200);
  const responderRecords = await responderListForAdmin.json();
  const responder = responderRecords.find((item) => item.username === 'ci_responder');
  assert.ok(responder);
  assert.equal(typeof responder.latitude, 'number');

  const residentOnePassword = process.env.TEST_RESIDENT_ONE_PASSWORD;
  const residentOneCookie = await registerAndApprove('ci_resident_one', residentOnePassword, adminCookie, csrf);
  const incidentResponse = await fetch(`${base}/api/incidents/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: residentOneCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({
      incident_type: 'MEDICAL',
      priority: 'HIGH',
      description: 'CI test incident',
      location: 'Barangay Bignay test location',
      latitude: 14.7462,
      longitude: 121.0045,
    }),
  });
  if (incidentResponse.status !== 201) throw new Error(await incidentResponse.text());
  const incident = await incidentResponse.json();

  const residentTwoPassword = process.env.TEST_RESIDENT_TWO_PASSWORD;
  const residentTwoCookie = await registerAndApprove('ci_resident_two', residentTwoPassword, adminCookie, csrf);
  const unauthorizedMessages = await fetch(`${base}/api/incidents/${incident.id}/messages/`, {
    headers: { Cookie: residentTwoCookie },
  });
  assert.equal(unauthorizedMessages.status, 403);

  const residentResponderList = await fetch(`${base}/api/responders/`, { headers: { Cookie: residentTwoCookie } });
  assert.equal(residentResponderList.status, 200);
  const residentResponder = (await residentResponderList.json()).find((item) => item.username === 'ci_responder');
  assert.ok(residentResponder);
  assert.equal('latitude' in residentResponder, false);
  assert.equal('longitude' in residentResponder, false);

  const responderCookie = await login('ci_responder', process.env.TEST_RESPONDER_PASSWORD, csrf);
  const unauthorizedStatus = await fetch(`${base}/api/incidents/${incident.id}/status/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: responderCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ status: 'EN_ROUTE' }),
  });
  assert.equal(unauthorizedStatus.status, 403);

  const assignment = await fetch(`${base}/api/incidents/${incident.id}/assign/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ responder_id: responder.id }),
  });
  await expectStatus(assignment, 200);

  const acceptedStatus = await fetch(`${base}/api/incidents/${incident.id}/status/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: responderCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ status: 'ACCEPTED' }),
  });
  await expectStatus(acceptedStatus, 200);

  const invalidGpsUpdate = await fetch(`${base}/api/responders/me/location/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: responderCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ latitude: 91, longitude: 121.0046 }),
  });
  await expectStatus(invalidGpsUpdate, 400);

  const reporterSocket = await connectWebSocket(residentOneCookie);
  const unrelatedSocket = await connectWebSocket(residentTwoCookie);
  const unrelatedEvents = [];
  unrelatedSocket.on('message', (data) => {
    try { unrelatedEvents.push(JSON.parse(data.toString())); } catch { /* ignore malformed frame */ }
  });
  const reporterLocationEvent = waitForMessage(
    reporterSocket,
    (message) => message.type === 'responder:location',
  );

  const gpsUpdate = await fetch(`${base}/api/responders/me/location/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: responderCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ latitude: 14.7463, longitude: 121.0046 }),
  });
  await expectStatus(gpsUpdate, 200);
  const locationEvent = await reporterLocationEvent;
  assert.equal(locationEvent.payload.latitude, 14.7463);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(
    unrelatedEvents.some((message) => message.type === 'responder:location'),
    false,
    'unrelated residents must not receive precise responder GPS events',
  );
  reporterSocket.close();
  unrelatedSocket.close();

  const reporterResponderList = await fetch(`${base}/api/responders/`, { headers: { Cookie: residentOneCookie } });
  assert.equal(reporterResponderList.status, 200);
  const reporterResponder = (await reporterResponderList.json()).find((item) => item.id === responder.id);
  assert.equal(reporterResponder.latitude, 14.7463, 'reporter should see GPS for the responder assigned to their active incident');

  const unrelatedResponderList = await fetch(`${base}/api/responders/`, { headers: { Cookie: residentTwoCookie } });
  const unrelatedResponder = (await unrelatedResponderList.json()).find((item) => item.id === responder.id);
  assert.equal('latitude' in unrelatedResponder, false, 'other residents must not see precise responder GPS');

  const residentTwoProfileResponse = await fetch(`${base}/api/users/profile/`, { headers: { Cookie: residentTwoCookie } });
  await expectStatus(residentTwoProfileResponse, 200);
  const residentTwoProfile = await residentTwoProfileResponse.json();
  const deactivateResident = await fetch(`${base}/api/users/residents/${residentTwoProfile.user_id}/active/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CSRFToken': csrf.token },
    body: JSON.stringify({ is_active: false }),
  });
  await expectStatus(deactivateResident, 200);
  const revokedProfile = await fetch(`${base}/api/users/profile/`, { headers: { Cookie: residentTwoCookie } });
  assert.equal(revokedProfile.status, 401, 'deactivated resident session must be revoked');
  const revokedSocket = new WebSocket(base.replace(/^http/, 'ws') + '/ws', { headers: { Cookie: residentTwoCookie } });
  const revokedSocketCode = await new Promise((resolve, reject) => {
    revokedSocket.once('close', (code) => resolve(code));
    revokedSocket.once('error', reject);
  });
  assert.equal(revokedSocketCode, 4001, 'deactivated residents must not reconnect to WebSocket');

  const noCsrf = await fetch(`${base}/api/users/logout/`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(noCsrf.status, 403);

  const badOrigin = await fetch(`${base}/api/health/`, { headers: { Origin: 'https://untrusted.example' } });
  assert.equal(badOrigin.status, 403);

  const adminSocket = await connectWebSocket(adminCookie);
  const logoutResponse = await fetch(`${base}/api/users/logout/`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'X-CSRFToken': csrf.token, 'Content-Type': 'application/json' },
    body: '{}',
  });
  await expectStatus(logoutResponse, 200);
  const logoutCloseCode = await new Promise((resolve, reject) => {
    adminSocket.once('close', (code) => resolve(code));
    adminSocket.once('error', reject);
  });
  assert.equal(logoutCloseCode, 4001, 'logout should close the authenticated WebSocket');
  const loggedOutProfile = await fetch(`${base}/api/users/profile/`, { headers: { Cookie: adminCookie } });
  assert.equal(loggedOutProfile.status, 401);
});
