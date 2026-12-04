import { createHash } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { getFirestore } from 'firebase-admin/firestore';
import { moderationData } from './data.js';

const digest = (value) => createHash('sha256').update(value).digest('hex');
export function moderationRouter({
  firestore = () => getFirestore(),
  database = () => mongoose.connection.db,
} = {}) {
  const router = express.Router();
  router.post(
    '/',
    express.raw({ type: 'application/json', limit: '24kb' }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      const match = /^Bearer ([a-f0-9]{64})$/.exec(
        req.get('Authorization') || '',
      );
      if (!match || !Buffer.isBuffer(req.body))
        return res.status(403).json({ error: 'Access denied.' });
      const store = firestore(),
        ref = store
          .collection('rentmallPrivateDataTickets')
          .doc(digest(match[1]));
      const grant = await store.runTransaction(async (transaction) => {
        const record = (await transaction.get(ref)).data();
        if (
          !record ||
          record.expires.toMillis() <= Date.now() ||
          record.payloadHash !== digest(req.body)
        )
          return null;
        transaction.delete(ref);
        return record;
      });
      if (!grant) return res.status(403).json({ error: 'Access denied.' });
      const body = JSON.parse(req.body.toString('utf8'));
      if (!body || typeof body.action !== 'string')
        return res.status(400).json({ error: 'Invalid action.' });
      if (!['report', 'reportStatus'].includes(body.action) && !['owner', 'admin'].includes(grant.role))
        return res.status(403).json({ error: 'Admin access required.' });
      try {
        return await moderationData(
          database(),
          body,
          { uid: grant.uid, email: grant.email },
          { role: grant.role },
          res,
          process.env.RENDER_EXTERNAL_URL ||
            'https://rentmall-api.onrender.com',
        );
      } catch (error) {
        if (error.status)
          return res.status(error.status).json({ error: error.message });
        throw error;
      }
    },
  );
  return router;
}
