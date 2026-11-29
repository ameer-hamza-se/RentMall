import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { pakistanDay } from '../src/analytics/analytics-store.js';

let server, url;
const recorded = [];
const queries = [];
before(async () => {
  server = createApp({ allowedOrigins: [], getDatabaseStatus: () => 'connected', accounts: {
    isReady: () => true, profiles: {},
    async verifyToken(token) {
      if (!['owner', 'visitor'].includes(token)) throw Object.assign(new Error('Invalid'), { code: 'auth/invalid-id-token' });
      return { uid: token };
    },
  }, analytics: {
    record: async event => recorded.push(event),
    dashboard: async (uid, days) => { queries.push({ uid, days }); return { items: [], totals: { clicks: 0, impressions: 0 } }; },
  } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(() => new Promise(resolve => server.close(resolve)));
const event = () => ({ kind: 'click', slug: '123456', visit: randomUUID() });
function send(body, token) {
  return fetch(url + '/analytics/events', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
}

test('tracking requires a guest identifier or valid token and rejects impersonation and malformed events', async () => {
  assert.equal((await send(event())).status, 400);
  assert.equal((await send(event(), 'invalid')).status, 401);
  assert.equal((await send({ ...event(), uid: 'owner' }, 'visitor')).status, 400);
  assert.equal((await send({ ...event(), slug: { $ne: '' } }, 'visitor')).status, 400);
  assert.equal((await send({ ...event(), kind: 'impression' })).status, 400);
  assert.equal(recorded.length, 0);
});
test('analytics accepts impressions and clicks from guests and uses Firebase identity when signed in', async () => {
  assert.equal((await send(event(), 'visitor')).status, 204);
  assert.equal(recorded.at(-1).actor, 'user:visitor');
  assert.equal(recorded.at(-1).uid, 'visitor');
  const guest = randomUUID();
  for (const kind of ['impression', 'click']) {
    assert.equal((await send({ ...event(), kind, guest })).status, 204);
    assert.equal(recorded.at(-1).kind, kind);
    assert.equal(recorded.at(-1).uid, undefined);
    assert.equal(recorded.at(-1).actor, 'guest:' + guest);
  }
});
test('dashboard is private, never cached, and cannot request another owner or unlimited dates', async () => {
  assert.equal((await fetch(url + '/account/me/analytics')).status, 401);
  for (const suffix of ['?days=365', '?ownerUid=owner', '?days=7&days=90']) {
    assert.equal((await fetch(url + '/account/me/analytics' + suffix, { headers: { Authorization: 'Bearer visitor' } })).status, 400);
  }
  const response = await fetch(url + '/account/me/analytics?days=7', { headers: { Authorization: 'Bearer visitor' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(queries, [{ uid: 'visitor', days: 7 }]);
});
test('event bursts are rate limited', async () => {
  for (let i = 0; i < 120; i += 1) assert.equal((await send(event(), 'owner')).status, 204);
  const response = await send(event(), 'owner');
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '60');
});
test('daily statistics switch dates at midnight in Pakistan', () => {
  assert.equal(pakistanDay(new Date('2026-11-28T18:59:59Z')), '2026-11-28');
  assert.equal(pakistanDay(new Date('2026-11-28T19:00:00Z')), '2026-11-29');
});
