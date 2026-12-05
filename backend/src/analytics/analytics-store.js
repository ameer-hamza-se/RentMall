import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Listing, publishedSahiwal } from '../listings/listing-model.js';

export const clickWindowMs = 5 * 60 * 1000;
const dayMs = 86400000;
export function pakistanDay(date) {
  return new Date(date.getTime() + 5 * 3600000).toISOString().slice(0, 10);
}
const gateSchema = new mongoose.Schema({
  _id: String, last: Date, expiresAt: Date,
}, { bufferCommands: false, versionKey: false });
gateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const AnalyticsGate = mongoose.model('AnalyticsGate', gateSchema);
const dailySchema = new mongoose.Schema({
  _id: String, ownerUid: String, slug: String, day: String, title: String, adId: String,
  impressions: { type: Number, default: 0 }, clicks: { type: Number, default: 0 },
}, { bufferCommands: false, versionKey: false });
dailySchema.index({ ownerUid: 1, day: 1, slug: 1 });
dailySchema.index({ slug: 1 });
export const AnalyticsDaily = mongoose.model('AnalyticsDaily', dailySchema);

export function createAnalyticsStore({ listings = Listing, gates = AnalyticsGate, dailyStats = AnalyticsDaily, connection = mongoose.connection } = {}) {
  return {
    async record({ kind, slug, actor, uid, visit }, now = new Date()) {
      const item = await listings.findOne({ ...publishedSahiwal, slug }).select('ownerUid title adId').lean();
      if (!item?.ownerUid || item.ownerUid === uid) return false;
      const id = createHash('sha256').update(JSON.stringify([kind, slug, actor, kind === 'impression' ? visit : ''])).digest('hex');
      // A shared document locks concurrent tabs before updating the daily counter.
      try {
        await gates.updateOne({ _id: id }, { $setOnInsert: { last: new Date(0), expiresAt: new Date(now.getTime() + dayMs) } }, { upsert: true });
      } catch (error) { if (error.code !== 11000) throw error; }
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          return await connection.transaction(async (session) => {
            const cutoff = kind === 'click' ? new Date(now.getTime() - clickWindowMs) : new Date(0);
            const claimed = await gates.updateOne({ _id: id, last: { $lte: cutoff } }, {
              $set: { last: now, expiresAt: new Date(now.getTime() + dayMs) },
            }, { session });
            if (!claimed.modifiedCount) return false;
            const day = pakistanDay(now);
            await dailyStats.updateOne({ _id: slug + ':' + day }, {
              $set: { ownerUid: item.ownerUid, slug, day, title: item.title, adId: item.adId },
              $inc: { [kind === 'click' ? 'clicks' : 'impressions']: 1 },
            }, { session, upsert: true });
            return true;
          });
        } catch (error) {
          // Independent visitors can create the first daily counter concurrently.
          if (error.code !== 11000 || attempt === 2) throw error;
        }
      }
    },
    async dashboard(uid, days, now = new Date()) {
      const first = new Date(now.getTime() - (days - 1) * dayMs);
      const start = pakistanDay(first);
      const end = pakistanDay(now);
      const [ads, daily] = await Promise.all([
        listings.find({ ownerUid: uid }).select('slug title adId category available status').lean(),
        dailyStats.find({ ownerUid: uid, day: { $gte: start, $lte: end } }).lean(),
      ]);
      const items = new Map(ads.map(ad => [ad.slug, { slug: ad.slug, title: ad.title, adId: ad.adId,
        category: ad.category, available: ad.available !== false, status: ad.status, impressions: 0, clicks: 0 }]));
      const series = new Map(Array.from({ length: days }, (_, i) => {
        const day = pakistanDay(new Date(first.getTime() + i * dayMs));
        return [day, { day, impressions: 0, clicks: 0 }];
      }));
      const totals = { impressions: 0, clicks: 0 };
      for (const entry of daily) {
        if (!items.has(entry.slug)) items.set(entry.slug, { slug: entry.slug, title: entry.title, adId: entry.adId, status: 'deleted', impressions: 0, clicks: 0 });
        for (const metric of ['impressions', 'clicks']) {
          const count = entry[metric] || 0;
          totals[metric] += count;
          items.get(entry.slug)[metric] += count;
          series.get(entry.day)[metric] += count;
        }
      }
      return { days, start, end, timezone: 'Asia/Karachi', totals, series: [...series.values()], items: [...items.values()], updatedAt: now.toISOString() };
    },
  };
}

export const analyticsStore = createAnalyticsStore();
