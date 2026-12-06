import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { moderationUpdates, publishModerationUpdate } from './live.js';

const reviewFields = { _id: 0, adId: 1, title: 1, category: 1, area: 1, summary: 1, priceMinor: 1, rateUnit: 1, imageCount: 1, photoUrl: 1, moderationReason: 1, moderationSubmittedAt: 1, moderationReviewId: 1 };

const activeReportStates = ['Open', 'In review'];
const reportIndexes = new WeakMap();

function ensureReportIndex(db) {
  if (!reportIndexes.has(db)) {
    const ready = db.collection('adminReports').createIndex(
      { reporter: 1, adId: 1 },
      { name: 'one_active_report_per_user', unique: true,
        partialFilterExpression: { state: { $in: activeReportStates } } },
    ).then(async () => {
      // Install the active-only constraint before retiring the legacy index.
      try {
        await db.collection('adminReports').dropIndex('one_unresolved_report_per_user');
      } catch (error) {
        if (error.code !== 27) throw error; // IndexNotFound on new or migrated databases.
      }
    }).catch((error) => {
      reportIndexes.delete(db);
      throw error;
    });
    reportIndexes.set(db, ready);
  }
  return reportIndexes.get(db);
}

function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
function value(text, max = 180) {
  if (typeof text !== 'string' || !text.trim() || text.length > max)
    fail(400, 'Invalid input.');
  return text.trim();
}
export async function moderationData(db, b, user, admin, res, publicOrigin) {
  if (b.action === 'reportStatus') {
    const record = await db.collection('adminReports').findOne(
      { adId: value(b.adId), reporter: user.uid, state: { $in: activeReportStates } },
      { projection: { _id: 1 } },
    );
    return res.json({ reported: !!record });
  }
  if (b.action === 'report') {
    const listings = db.collection('listings'),
      reports = db.collection('adminReports');
    const ad = await listings.findOne(
      { adId: value(b.adId), status: 'published' },
      { projection: { title: 1, ownerUid: 1, adId: 1 } },
    );
    if (!ad || ad.ownerUid === user.uid) fail(400, 'Choose another active ad.');
    const reason = value(b.reason, 100);
    if (
      ![
        'Suspected scam',
        'Misleading photos',
        'Prohibited item',
        'Other',
      ].includes(reason)
    )
      fail(400, 'Choose a report reason.');
    await ensureReportIndex(db);
    try {
      await reports.insertOne({
        _id: randomUUID(),
        adId: ad.adId,
        title: ad.title,
        owner: ad.ownerUid,
        reporter: user.uid,
        reason,
        detail: value(b.detail || reason, 500),
        state: 'Open',
        createdAt: new Date(),
      });
    } catch (error) {
      if (error.code === 11000) fail(409, 'You already reported this ad.');
      throw error;
    }
    publishModerationUpdate(db);
    return res.json({ ok: true });
  }
  const listings = db.collection('listings'),
    reports = db.collection('adminReports'),
    log = db.collection('adminActivity');
  const audit = (action, target, reason, session) =>
    log.insertOne({
      actor: user.email,
      action,
      target,
      ...(reason ? { reason } : {}),
      at: new Date(),
    }, { session });
  if (b.action === 'updates') {
    return res.json(await moderationUpdates(db, b.since));
  }
  if (b.action === 'reviewPhoto') {
    if (!Number.isInteger(b.index) || b.index < 0 || b.index > 4)
      fail(400, 'Choose a valid photo.');
    const item = await listings.findOne(
      { adId: value(b.adId), adminRemoved: true, moderationReviewId: value(b.reviewId) },
      { projection: { _id: 0, images: { $slice: [b.index, 1] } } },
    );
    if (!item?.images?.[0]) fail(404, 'Photo unavailable.');
    return res.json({ photo: item.images[0] });
  }
  if (b.action === 'overview') {
    const q = typeof b.q === 'string' ? b.q.trim().slice(0, 120) : '';
    const filter = q
      ? {
          adminRemoved: { $ne: true },
          $or: [
            { adId: q },
            {
              title: {
                $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i',
              },
            },
          ],
        }
      : { adminRemoved: { $ne: true } };
    if (b.ownerUid) {
      delete filter.adminRemoved;
      filter.ownerUid = value(b.ownerUid, 128);
    }
    const page = Math.max(
      0,
      Math.min(Number.isSafeInteger(b.page) ? b.page : 0, 100000),
    );
    const today = new Date();
    today.setTime(
      Math.floor((today.getTime() + 18000000) / 86400000) * 86400000 - 18000000,
    );
    const pending = { adminRemoved: true, moderationReviewId: { $type: 'string' } };
    const [ads, total, active, daily, queue, people, history, userCount, open, reviews, reviewCount] =
      await Promise.all([
        listings
          .find(filter, {
            projection: {
              adId: 1,
              title: 1,
              category: 1,
              area: 1,
              status: 1,
              adminRemoved: 1,
              createdAt: 1,
              summary: 1,
              photoUrl: 1,
              imageCount: 1,
              ownerUid: 1,
              slug: 1,
            },
          })
          .sort({ createdAt: -1, _id: -1 })
          .skip(page * 5)
          .limit(5)
          .toArray(),
        listings.countDocuments(filter),
        listings.countDocuments({ status: 'published' }),
        listings.countDocuments({ createdAt: { $gte: today } }),
        reports
          .find({ state: { $in: activeReportStates } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray(),
        db
          .collection('accountprofiles')
          .find({}, { projection: { firebaseUid: 1, name: 1, accountType: 1, photo: 1 } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray(),
        log.find().sort({ at: -1 }).limit(100).toArray(),
        db.collection('accountprofiles').countDocuments(),
        reports.countDocuments({ state: { $in: activeReportStates } }),
        listings.find(pending, { projection: reviewFields }).sort({ moderationSubmittedAt: 1, _id: 1 }).limit(50).toArray(),
        listings.countDocuments(pending),
      ]);
    const counts = await listings.aggregate([
      { $match: { ownerUid: { $in: people.map(person => person.firebaseUid) } } },
      { $group: { _id: '$ownerUid', count: { $sum: 1 } } },
    ]).toArray();
    const countsByOwner = new Map(counts.map(row => [row._id, row.count]));
    for (const person of people) person.adCount = countsByOwner.get(person.firebaseUid) || 0;
    const profiles = new Map(people.map(person => [person.firebaseUid, person]));
    const missing = [...new Set(ads.map(ad => ad.ownerUid).filter(uid => uid && !profiles.has(uid)))];
    if (missing.length) {
      const owners = await db.collection('accountprofiles').find({ firebaseUid: { $in: missing } },
        { projection: { firebaseUid: 1, name: 1, accountType: 1, photo: 1 } }).toArray();
      for (const owner of owners) profiles.set(owner.firebaseUid, owner);
    }
    for (const person of profiles.values()) {
      const original = person.photo;
      delete person.photo;
      if (typeof original !== 'string' || !original.startsWith('data:image/jpeg;base64,')) continue;
      try {
        const bytes = Buffer.from(original.slice(23), 'base64');
        const avatar = await sharp(bytes).rotate().resize(64, 64).webp({ quality: 76 }).toBuffer();
        person.photo = 'data:image/webp;base64,' + avatar.toString('base64');
      } catch { /* Legacy photos can be unavailable. */ }
    }
    for (const ad of ads) {
      ad.publisher = profiles.get(ad.ownerUid) || { firebaseUid: ad.ownerUid };
      if (ad.imageCount && ad.status === 'published' && publicOrigin)
        ad.photoUrl = new URL(
          '/api/v1/listings/' + encodeURIComponent(ad.slug) + '/photos/0',
          publicOrigin,
        ).href;
    }
    return res.json({
      ads,
      total,
      active,
      daily,
      queue,
      people,
      history,
      userCount,
      open,
      reviews,
      reviewCount,
      email: user.email,
      role: admin.role,
    });
  }
  if (b.action === 'category') {
    if (
      ![
        'vehicles',
        'sports-grounds',
        'rooms',
        'wearables',
        'events',
        'tools',
      ].includes(b.category)
    )
      fail(400, 'Invalid category.');
    const result = await listings.updateOne(
      { adId: value(b.adId), adminRemoved: { $ne: true } },
      { $set: { category: b.category } },
    );
    if (!result.matchedCount) fail(404, 'Ad unavailable.');
    await audit('Changed category', `${b.adId} · ${b.category}`);
  } else if (b.action === 'remove') {
    const id = value(b.adId);
    const result = await listings.updateOne(
      { adId: id, adminRemoved: { $ne: true } },
      {
        $set: {
          status: 'paused',
          adminRemoved: true,
          adminHidden: true,
          moderationReason: value(b.reason, 400),
          updatedAt: new Date(),
        },
      },
    );
    if (!result.modifiedCount) fail(409, 'Listing unavailable.');
    await audit('Removed ad', id, b.reason);
  } else if (b.action === 'approveReview' || b.action === 'rejectReview') {
    const id = value(b.adId);
    const approve = b.action === 'approveReview';
    const reason = approve ? undefined : value(b.reason, 400);
    const key = { adId: id, status: 'paused', adminRemoved: true, moderationReviewId: value(b.reviewId) };
    const review = { moderationReviewId: '', moderationSubmittedAt: '' };
    await db.client.withSession((session) => session.withTransaction(async () => {
      const result = await listings.updateOne(key, approve ? {
        $set: { status: 'published', updatedAt: new Date() },
        $unset: { ...review, adminRemoved: '', adminHidden: '', moderationReason: '' },
      } : {
        $set: { moderationReason: reason, updatedAt: new Date() },
        $unset: review,
      }, { session });
      if (!result.modifiedCount) fail(409, 'This review has changed. Open the latest submission.');
      await audit(approve ? 'Approved resubmission' : 'Rejected resubmission', id, reason, session);
    }));
  } else if (['hide', 'restore'].includes(b.action)) {
    const id = value(b.adId);
    const hide = b.action === 'hide';
    const result = await listings.updateOne(
      {
        adId: id,
        adminRemoved: { $ne: true },
        status: hide ? 'published' : 'paused',
        ...(hide ? {} : { adminHidden: true }),
      },
      hide
        ? {
            $set: {
              status: 'paused',
              adminHidden: true,
              moderationReason: value(b.reason, 400),
            },
          }
        : {
            $set: { status: 'published', updatedAt: new Date() },
            $unset: {
              adminHidden: '',
              adminRemoved: '',
              moderationReason: '',
            },
          },
    );
    if (!result.modifiedCount) fail(409, 'Listing status changed. Refresh.');
    await audit(b.action, id, b.reason);
  } else if (b.action === 'resolve') {
    const ids = Array.isArray(b.ids)
      ? b.ids.slice(0, 100).map((id) => value(id, 220))
      : [];
    if (!ids.length) fail(400, 'Choose a report.');
    const state = ['Dismissed', 'Resolved', 'In review'].includes(b.state)
      ? b.state
      : 'Resolved';
    await reports.updateMany(
      { _id: { $in: ids }, state: { $in: activeReportStates } },
      { $set: { state, actor: user.uid, updatedAt: new Date() } },
    );
    await audit(state, ids.join(', '));
  } else if (b.action === 'suspend' || b.action === 'reinstate') {
    const uid = value(b.uid);
    if (admin.role !== 'owner') fail(403, 'Owner access required.');
    await audit(b.action, uid);
  } else fail(400, 'Unknown action.');
  publishModerationUpdate(db);
  return res.json({ ok: true });
}
