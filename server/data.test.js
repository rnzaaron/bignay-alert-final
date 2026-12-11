import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDistanceKm, calculateEtaMinutes, createSeededStore, ROLES } from './data.js';

function withCleanAdminEnv(run) {
  const keys = ['SEED_DEMO_DATA', 'ADMIN_USERNAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  try { run(); }
  finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test('distance is zero for identical coordinates', () => {
  assert.equal(calculateDistanceKm(14.7, 120.9, 14.7, 120.9), 0);
});

test('distance is symmetric and rounded to two decimals', () => {
  const forward = calculateDistanceKm(14.7, 120.9, 14.71, 120.92);
  const reverse = calculateDistanceKm(14.71, 120.92, 14.7, 120.9);
  assert.equal(forward, reverse);
  assert.equal(Number(forward.toFixed(2)), forward);
});

test('missing coordinates return null', () => {
  assert.equal(calculateDistanceKm(null, 120.9, 14.7, 120.9), null);
});

test('ETA returns null without a distance and has a two-minute minimum', () => {
  assert.equal(calculateEtaMinutes(null), null);
  assert.equal(calculateEtaMinutes(0), 2);
});

test('demo accounts are not seeded by default', () => {
  withCleanAdminEnv(() => {
    const store = createSeededStore();
    assert.equal(store.users.size, 0);
    assert.ok(store.zones.size > 0);
  });
});

test('bootstrapAdmin creates one administrator with environment credentials', () => {
  withCleanAdminEnv(() => {
    const store = createSeededStore();
    process.env.ADMIN_USERNAME = 'first_admin';
    process.env.ADMIN_EMAIL = 'admin@example.invalid';
    process.env.ADMIN_PASSWORD = 'Strong-Unique-Password-2026!';
    assert.equal(store.bootstrapAdmin(), true);
    assert.equal(store.bootstrapAdmin(), false);
    assert.equal(store.users.size, 1);
    const profile = [...store.userProfiles.values()][0];
    assert.equal(profile.role, ROLES.ADMINISTRATOR);
  });
});
