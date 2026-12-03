import { useState } from 'react';
import { Dialog } from '../../components/dialog.jsx';
import { adminRequest } from '../../api/admin-request.js';

export function AdminAccess({ user, mode, onClose }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
          verifyBeforeUpdateEmail,
        } = await import('firebase/auth');
        if (user.providerData.some((p) => p.providerId === 'password'))
          await reauthenticateWithCredential(
            user,
            EmailAuthProvider.credential(user.email, form.get('current')),
          );
        else await reauthenticateWithPopup(user, new GoogleAuthProvider());
        const email = form.get('email').trim(),
          password = form.get('password');
        if (!email && !password) throw Error('Enter a new email or password.');
        if (password) await updatePassword(user, password);
        if (email) await verifyBeforeUpdateEmail(user, email);
        await adminRequest('logout');
        setError(
          email
            ? 'Check your new email for the verification link.'
            : 'Password updated.',
        );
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
      busy={busy}
      onClose={onClose}
    >
      <form className="account-form" onSubmit={submit}>
        <label>
          Six-digit PIN
          <input
            required
            type="password"
            name="pin"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoFocus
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
              New email
              <input name="email" type="email" />
            </label>
            <label>
              New password
              <input
                name="password"
                type="password"
                minLength={8}
                autoComplete="new-password"
              />
            </label>
          </>
        )}
        {error && <p role="status">{error}</p>}
        <button className="primary-button" disabled={busy}>
          {mode === 'credentials' ? 'Save changes' : 'Unlock'}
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
