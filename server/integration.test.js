import test from 'node:test';
import assert from 'node:assert/strict';

const base = process.env.BIGNAY_API_URL || 'http://127.0.0.1:3217';

function cookiePair(headers, name) {
  const values = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [headers.get('set-cookie') || ''];
  const line = values.find((value) => value.startsWith(`${name}=`));
  assert.ok(line, `Missing ${name} cookie`);
  return line.split(';')[0];
}

test('Mongo-backed API admin flow and request protections', { timeout: 30000 }, async () => {
  const health = await fetch(`${base}/api/health/`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).database, 'connected');

  const csrfResponse = await fetch(`${base}/api/csrf/`);
  const csrfCookie = cookiePair(csrfResponse.headers, 'csrftoken');
  const csrfToken = csrfCookie.slice('csrftoken='.length);

  const loginResponse = await fetch(`${base}/api/users/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: csrfCookie, 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }),
  });
  assert.equal(loginResponse.status, 200, await loginResponse.text());
  const sessionCookie = cookiePair(loginResponse.headers, 'sessionid');
  const cookie = `${csrfCookie}; ${sessionCookie}`;

  const profile = await fetch(`${base}/api/users/profile/`, { headers: { Cookie: cookie } });
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).role, 'ADMINISTRATOR');

  const noCsrf = await fetch(`${base}/api/users/logout/`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(noCsrf.status, 403);

  const badOrigin = await fetch(`${base}/api/health/`, { headers: { Origin: 'https://untrusted.example' } });
  assert.equal(badOrigin.status, 403);
});
