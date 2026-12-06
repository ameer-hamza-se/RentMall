import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../../components/dialog.jsx';
import { adminRequest } from '../../api/admin-request.js';
import { MarketIcon } from '../marketplace/market-icon.jsx';

export function AdminAccess({ user, mode, onClose }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const [updated, setUpdated] = useState(false);
  const credentials = mode === 'credentials';
  async function submit(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setError('');
    try {
      await adminRequest('unlock', user, { pin: form.get('pin') });
      if (mode === 'credentials') {
        const {
          browserPopupRedirectResolver,
          EmailAuthProvider,
          GoogleAuthProvider,
          reauthenticateWithPopup,
          reauthenticateWithCredential,
          updatePassword,
        } = await import('firebase/auth');
        if (user.providerData.some((p) => p.providerId === 'password'))
          await reauthenticateWithCredential(
            user,
            EmailAuthProvider.credential(user.email, form.get('current')),
          );
        else await reauthenticateWithPopup(user, new GoogleAuthProvider(), browserPopupRedirectResolver);
        await updatePassword(user, form.get('password'));
        await adminRequest('logout');
        element.reset();
        setPin('');
        setUpdated(true);
        return;
      }
      if (window.location.pathname === '/admin') window.location.reload();
      else window.location.replace('/admin');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={
        mode === 'credentials'
          ? 'Change admin password'
          : 'Unlock admin dashboard'
      }
      className={credentials ? 'market-form-dialog admin-credentials-dialog' : 'admin-access-dialog admin-pin-dialog'}
      headingMark={<span className={credentials ? 'market-form-mark' : 'admin-access-mark'}><MarketIcon name="lock" /></span>}
      subtitle={credentials ? user.email : 'Enter your 6-digit administrator PIN to continue'}
      busy={busy}
      onClose={onClose}
    >
      {updated ? (
        <div className="dialog-body account-form">
          <p role="status">Password updated.</p>
          <button type="button" className="primary-button" onClick={onClose}>Done</button>
        </div>
      ) : <form className={credentials ? 'ad-form account-form dialog-body' : 'account-form dialog-body'} onSubmit={submit}>
        <label className={credentials ? undefined : 'admin-pin-slots'}>
          {credentials ? 'Six-digit PIN' : (
            <span className="admin-pin-boxes" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} data-next={index === pin.length}>{index < pin.length ? '•' : ''}</span>
              ))}
            </span>
          )}
          <input
            aria-label="Six-digit administrator PIN"
            required
            type="password"
            name="pin"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="off"
            data-initial-focus
            className={credentials ? undefined : 'admin-pin-input'}
            value={pin}
            onChange={(event) => setPin(event.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 6))}
          />
        </label>
        {mode === 'credentials' && (
          <>
            {user.providerData.some((p) => p.providerId === 'password') && (
              <label>
                Current password
                <input
                  required
                  name="current"
                  type="password"
                  autoComplete="current-password"
                />
              </label>
            )}
            <label>
              New password
              <input
                required
                name="password"
                type="password"
                minLength={8}
                autoComplete="new-password"
              />
            </label>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {credentials ? (
          <div className="admin-credentials-footer">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
          </div>
        ) : <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Verifying…' : 'Unlock'}</button>}
      </form>}
    </Dialog>
  );
}
export function ListingReport({ user, item, onSignIn, notify }) {
  const [reported, setReported] = useState(false);
  const [open, setOpen] = useState(false);
  const revision = useRef(0);
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function checkStatus() {
      if (document.hidden) return;
      const request = ++revision.current;
      try {
        const result = await adminRequest('reportStatus', user, { adId: item.adId });
        if (active && request === revision.current) setReported(result.reported);
      } catch { /* Keep the last confirmed status until the next check. */ }
    }
    void checkStatus();
    const timer = setInterval(checkStatus, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', checkStatus);
    window.addEventListener('focus', checkStatus);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkStatus);
      window.removeEventListener('focus', checkStatus);
    };
  }, [user, item.adId]);
  return <>
    <button className="report-listing-link" type="button" disabled={reported}
      onClick={() => user ? setOpen(true) : onSignIn()}>
      <MarketIcon name="flag" />{reported ? 'Ad reported' : 'Report this ad'}
    </button>
    {open && !reported && <ReportAd user={user} item={item} onClose={() => setOpen(false)}
      onSubmitted={(duplicate) => {
        revision.current++;
        setReported(true);
        setOpen(false);
        notify(duplicate ? 'You already reported this ad.' : 'Report submitted.');
      }} />}
  </>;
}

function ReportAd({ user, item, onClose, onSubmitted }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Report ad" subtitle={`${item.title} · ${item.adId}`} className="market-form-dialog"
      headingMark={<span className="market-form-mark"><MarketIcon name="flag" /></span>} busy={busy} onClose={onClose}>
      <form
        className="account-form ad-form dialog-body"
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const data = new FormData(e.currentTarget);
          setError('');
          setBusy(true);
          try {
            await adminRequest('report', user, {
              adId: item.adId,
              ...Object.fromEntries(data),
            });
            onSubmitted();
          } catch (err) {
            if (err.status === 409) onSubmitted(true);
            else setError(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Reason
          <select name="reason" disabled={busy}>
            {[
              'Misleading photos',
              'Suspected scam',
              'Prohibited item',
              'Other',
            ].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Details
          <textarea name="detail" maxLength={500} disabled={busy} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="primary-button" disabled={busy}>
          {busy && <span className="save-spinner" aria-hidden="true" />}
          {busy ? 'Submitting report…' : 'Submit report'}
        </button>
      </form>
    </Dialog>
  );
}
