import { useCallback, useEffect, useMemo, useRef } from 'react';
import { requestJson } from '../../api/api-client.js';

let guestId;
function guestIdentity() {
  if (guestId) return guestId;
  try {
    guestId = localStorage.getItem('rentmall:analytics-visitor');
    if (!/^[0-9a-f-]{36}$/.test(guestId || '')) {
      guestId = crypto.randomUUID();
      localStorage.setItem('rentmall:analytics-visitor', guestId);
    }
  } catch { guestId = crypto.randomUUID(); }
  return guestId;
}

export function useAnalytics({ location, user, ready, detailSlug }) {
  const visit = useMemo(() => ({ id: crypto.randomUUID(), sent: new Set(), location }), [location]);
  const record = useCallback(async (kind, slug) => {
    if (!ready || !slug) return;
    const key = kind + ':' + slug;
    if (visit.sent.has(key)) return;
    visit.sent.add(key);
    try {
      const token = user ? await user.getIdToken() : null;
      await requestJson('/analytics/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify({ kind, slug, visit: visit.id, ...(!token ? { guest: guestIdentity() } : {}) }),
      });
    } catch {
      // Analytics never blocks browsing. A later visible visit can try again.
      visit.sent.delete(key);
    }
  }, [ready, user, visit]);
  useEffect(() => {
    if (!detailSlug) return;
    function visible() {
      if (document.visibilityState !== 'visible') return;
      // The ad detail is visible even when the visitor skipped the catalog card.
      void record('impression', detailSlug);
      void record('click', detailSlug);
    }
    visible();
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [detailSlug, record]);
  return record;
}

export function useImpression(slug, record) {
  const element = useRef(null);
  useEffect(() => {
    if (!record || !element.current || !globalThis.IntersectionObserver) return;
    let timer;
    let visible = false;
    let done = false;
    function update() {
      clearTimeout(timer);
      if (visible && !done && document.visibilityState === 'visible') {
        timer = setTimeout(() => { done = true; void record('impression', slug); }, 1000);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: [0, 0.5] });
    observer.observe(element.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [slug, record]);
  return element;
}
