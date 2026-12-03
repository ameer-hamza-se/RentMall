import { useState } from 'react';
import { Dialog } from '../../components/dialog.jsx';
import { adminRequest } from '../../api/admin-request.js';
import { MarketIcon } from '../marketplace/market-icon.jsx';

export function AdminAccess({ user, mode, onClose }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const credentials = mode === 'credentials';
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await adminRequest('unlock', user, { pin: form.get('pin') });
      if (mode === 'credentials') {
        const {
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
        else await reauthenticateWithPopup(user, new GoogleAuthProvider());
        await updatePassword(user, form.get('password'));
        await adminRequest('logout');
        setError('Password updated.');
        return;
      }
      window.location.replace('/admin');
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
          ? 'Admin account settings'
          : 'Unlock admin dashboard'
      }
      className={credentials ? 'admin-access-dialog' : 'admin-access-dialog admin-pin-dialog'}
      headingMark={<span className="admin-access-mark"><MarketIcon name="lock" /></span>}
      subtitle={credentials ? 'Verify your PIN before changing your password.' : 'Enter your 6-digit administrator PIN to continue'}
      busy={busy}
      onClose={onClose}
    >
      <form className="account-form dialog-body" onSubmit={submit}>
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
            className="admin-pin-input"
            value={pin}
            onChange={(event) => setPin(event.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 6))}
          />
        </label>
        {mode === 'credentials' && (
          <>
            {user.providerData.some((p) => p.providerId === 'password') && (
              <label>
                Current Firebase password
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
        {error && <p className="admin-access-message" role="status">{error}</p>}
        <button className="primary-button" disabled={busy}>
          {busy ? 'Verifying…' : credentials ? 'Save changes' : 'Unlock'}
        </button>
      </form>
    </Dialog>
  );
}
export function ReportAd({ user, item, onClose }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Report ad" busy={busy} onClose={onClose}>
      <form
        className="account-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await adminRequest('report', user, {
              adId: item.adId,
              ...Object.fromEntries(data),
            });
            setMessage('Report submitted.');
          } catch (err) {
            setMessage(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>
          {item.title} · {item.adId}
        </p>
        <label>
          Reason
          <select name="reason">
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
          <textarea name="detail" maxLength={500} />
        </label>
        {message && <p role="status">{message}</p>}
        <button
          className="primary-button"
          disabled={busy || message === 'Report submitted.'}
        >
          Submit report
        </button>
      </form>
    </Dialog>
  );
}
export function VerifyAccount({ user, onClose }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Verify your RentMall email" busy={busy} onClose={onClose}>
      <p>Confirm {user.email} before continuing.</p>
      <button
        className="primary-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { sendEmailVerification } = await import('firebase/auth');
            await sendEmailVerification(user);
            setMessage('Check your inbox, then sign in again.');
          } catch (error) {
            setMessage(error.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        Send verification email
      </button>
      {message && <p role="status">{message}</p>}
    </Dialog>
  );
}
