import { randomUUID } from 'node:crypto';

const collections = ['listings', 'adminReports', 'adminActivity', 'accountprofiles'];
const feeds = new WeakMap();

export function publishModerationUpdate(db) {
  const feed = feeds.get(db);
  if (!feed) return;
  feed.revision = randomUUID();
  for (const listener of feed.listeners) listener();
}

export async function moderationUpdates(db, since) {
  let feed = feeds.get(db);
  if (!feed) {
    feed = { revision: randomUUID(), stream: null, ready: false, retryAt: 0, listeners: new Set() };
    feeds.set(db, feed);
  }
  if (!feed.stream && Date.now() >= feed.retryAt) {
    const stream = db.watch([{ $match: { 'ns.coll': { $in: collections } } }], { maxAwaitTimeMS: 1000 });
    feed.stream = stream;
    const publish = () => publishModerationUpdate(db);
    const consume = async () => {
      try {
        while (!stream.closed) {
          const event = await stream.tryNext();
          if (event || !feed.ready) {
            feed.ready = true;
            publish();
          }
        }
      } catch (error) {
        console.warn('Moderation change stream unavailable', error.name);
      } finally {
        feed.ready = false;
        feed.stream = null;
        feed.retryAt = Date.now() + 5000;
        publish();
        await stream.close().catch(() => {});
      }
    };
    void consume();
  }
  if (feed.ready && since === feed.revision) {
    await new Promise((resolve) => {
      const end = () => {
        clearTimeout(timeout);
        feed.listeners.delete(end);
        resolve();
      };
      const timeout = setTimeout(end, 9000);
      feed.listeners.add(end);
    });
  }
  return { revision: feed.revision, realtime: feed.ready };
}
