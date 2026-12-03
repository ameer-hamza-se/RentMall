import { useEffect, useState } from 'react';
import { adminRequest } from '../../api/admin-request.js';
import { MarketIcon } from '../marketplace/market-icon.jsx';
import { AdminAccess } from './admin-access.jsx';

export function AdminEntry() {
  const [access, setAccess] = useState({ status: 'checking' });

  useEffect(() => {
    let active = true;
    let current = 0;
    let unsubscribe;

    import('./account-api.js').then(({ watchAccount }) => {
      if (!active) return;
      unsubscribe = watchAccount(async user => {
        const attempt = ++current;
        if (!user?.emailVerified) {
          setAccess({ status: 'denied' });
          return;
        }
        setAccess({ status: 'checking' });
        try {
          const { admin } = await adminRequest('role', user);
          if (active && attempt === current)
            setAccess(admin ? { status: 'allowed', user } : { status: 'denied' });
        } catch (error) {
          if (active && attempt === current) {
            const denied = error.status === 401 || error.status === 403;
            setAccess({ status: denied ? 'denied' : 'unavailable' });
          }
        }
      });
    }).catch(() => {
      if (active) setAccess({ status: 'unavailable' });
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const close = () => window.location.replace('/');
  return (
    <main className="admin-entry">
      <section className="admin-entry-card" aria-labelledby="admin-entry-title">
        <span className="admin-access-mark"><MarketIcon name="lock" /></span>
        <h1 id="admin-entry-title">
          {access.status === 'denied' ? 'Access denied' : access.status === 'unavailable' ? 'Admin access unavailable' : 'RentMall Admin Portal'}
        </h1>
        {access.status === 'checking' && <p role="status">Checking access…</p>}
        {access.status === 'denied' && <p>This page is restricted to authorized RentMall admins.</p>}
        {access.status === 'unavailable' && <p>Refresh the page to try again.</p>}
        <a href="/" className="primary-button">Back to marketplace</a>
      </section>
      {access.status === 'allowed' && <AdminAccess user={access.user} mode="unlock" onClose={close} />}
    </main>
  );
}
