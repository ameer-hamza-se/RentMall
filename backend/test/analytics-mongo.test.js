import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { Listing } from '../src/listings/listing-model.js';
import { AnalyticsGate, AnalyticsDaily, createAnalyticsStore } from '../src/analytics/analytics-store.js';
import { configuredMongoUri } from '../src/config/mongo-config.js';

// Opt in with RENTMALL_TEST_MONGO=1 and the backend environment file.
// Uses unique temporary collections, never the application's collections.
test('MongoDB analytics are atomic, isolated by owner, and obey a rolling five-minute window', { skip: process.env.RENTMALL_TEST_MONGO !== '1' }, async () => {
  const prefix = 'analytics_test_' + randomUUID().replaceAll('-', '') + '_';
  const connection = await mongoose.createConnection(configuredMongoUri(), { serverSelectionTimeoutMS: 8000 }).asPromise();
  const listings = connection.model('TestListing', Listing.schema, prefix + 'listings');
  const gates = connection.model('TestGate', AnalyticsGate.schema, prefix + 'gates');
  const dailyStats = connection.model('TestDaily', AnalyticsDaily.schema, prefix + 'daily');
  try {
    await Promise.all([listings.init(), gates.init(), dailyStats.init()]);
    // Insert minimal test records directly without changing production data.
    await listings.collection.insertMany([
      { slug: 'test-ad', ownerUid: 'owner', title: 'Test car', adId: '123456', status: 'published', city: 'sahiwal' },
      { slug: 'other-ad', ownerUid: 'other-owner', title: 'Other car', status: 'published', city: 'sahiwal' },
      { slug: 'draft-ad', ownerUid: 'owner', title: 'Draft', status: 'draft', city: 'sahiwal' },
    ]);
    const store = createAnalyticsStore({ listings, gates, dailyStats, connection });
    const start = new Date();
    const event = { kind: 'click', slug: 'test-ad', actor: 'user:visitor', uid: 'visitor', visit: randomUUID() };
    const simultaneous = await Promise.all(Array.from({ length: 12 }, () => store.record(event, start)));
    assert.equal(simultaneous.filter(Boolean).length, 1, 'concurrent tabs count once');
    assert.equal(await store.record(event, new Date(start.getTime() + 299999)), false);
    assert.equal(await store.record(event, new Date(start.getTime() + 300000)), true, 'ignored clicks do not extend the window');
    assert.equal(await store.record({ ...event, uid: 'owner', actor: 'user:owner' }, start), false);
    assert.equal(await store.record({ ...event, slug: 'draft-ad' }, start), false);
    assert.equal(await store.record({ ...event, slug: 'missing-ad' }, start), false);
    assert.equal(await store.record({ ...event, kind: 'impression', uid: 'owner', actor: 'user:owner' }, start), false);
    const guests = { ...event, kind: 'impression', actor: 'guest:one', uid: undefined };
    assert.equal(await store.record(guests, start), true);
    assert.equal(await store.record(guests, start), false, 'same page visit deduplicates');
    assert.equal(await store.record({ ...guests, visit: randomUUID() }, start), true);
    const guestClick = { ...guests, kind: 'click' };
    assert.equal(await store.record(guestClick, start), true);
    assert.equal(await store.record({ ...guestClick, visit: randomUUID() }, new Date(start.getTime() + 299999)), false);
    assert.equal(await store.record(guestClick, new Date(start.getTime() + 300000)), true);
    await Promise.all(Array.from({ length: 8 }, (_, i) => store.record({ ...event, uid: 'v' + i, actor: 'user:v' + i }, start)));
    let summary = await store.dashboard('owner', 7, new Date(start.getTime() + 300001));
    assert.deepEqual(summary.totals, { impressions: 2, clicks: 12 });
    assert.equal(summary.series.length, 7);
    assert.equal(summary.items.length, 2);
    assert.equal((await store.dashboard('other-owner', 7)).totals.clicks, 0);
    const broken = createAnalyticsStore({ listings, gates, connection, dailyStats: { updateOne: async () => { throw new Error('Simulated write failure'); } } });
    const retry = { ...event, actor: 'user:retry', uid: 'retry' };
    await assert.rejects(broken.record(retry, start), /Simulated write failure/);
    assert.equal(await store.record(retry, start), true, 'transaction rollback leaves the click eligible');
    await listings.deleteOne({ slug: 'test-ad' });
    summary = await store.dashboard('owner', 7, new Date(start.getTime() + 300001));
    assert.equal(summary.items.find(ad => ad.slug === 'test-ad').status, 'deleted');
    assert.equal(summary.totals.clicks, 13);
  } finally {
    for (const model of [listings, gates, dailyStats]) {
      assert.ok(model.collection.name.startsWith(prefix));
      await model.collection.drop().catch(error => { if (error.code !== 26) throw error; });
    }
    await connection.close();
  }
});
