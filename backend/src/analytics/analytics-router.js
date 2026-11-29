import express from 'express';
import { analyticsStore } from './analytics-store.js';

export function createAnalyticsRouter({ verifyToken, isReady } = {}, store = analyticsStore) {
  const router = express.Router();
  const limits = new Map();
  router.use(express.json({ limit: '2kb', inflate: false }));
  router.post('/events', async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!verifyToken || !isReady?.()) return response.sendStatus(503);
    const body = request.body;
    if (!body || Array.isArray(body) || Object.keys(body).some(key => !['kind', 'slug', 'visit', 'guest'].includes(key))
      || !['click', 'impression'].includes(body.kind) || typeof body.slug !== 'string' || !/^[a-z0-9-]{1,180}$/.test(body.slug)
      || typeof body.visit !== 'string' || !/^[0-9a-f-]{36}$/.test(body.visit)) return response.sendStatus(400);
    let uid;
    const authorization = request.get('Authorization');
    if (authorization) {
      const token = authorization.match(/^Bearer ([^\s]+)$/i)?.[1];
      if (!token) return response.sendStatus(401);
      try { uid = (await verifyToken(token)).uid; }
      catch (error) { return response.sendStatus(error.code?.startsWith('auth/') ? 401 : 503); }
    }
    if (!uid && body.kind === 'click') return response.sendStatus(401);
    if (!uid && (typeof body.guest !== 'string' || !/^[0-9a-f-]{36}$/.test(body.guest))) return response.sendStatus(400);
    const actor = uid ? 'user:' + uid : 'guest:' + body.guest;
    const now = Date.now();
    if (limits.size > 10000) for (const [key, value] of limits) if (value.until <= now) limits.delete(key);
    let limit = limits.get(actor);
    if (!limit || limit.until <= now) {
      if (limits.size >= 20000 && !limit) return response.sendStatus(429);
      limit = { until: now + 60000, count: 0 };
      limits.set(actor, limit);
    }
    if (++limit.count > 120) return response.status(429).set('Retry-After', '60').end();
    await store.record({ ...body, uid, actor });
    return response.sendStatus(204);
  });
  return router;
}
