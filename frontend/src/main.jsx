import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './stitch-layout.css'
import App from './App.jsx'
import { AdminEntry } from './features/account/admin-entry.jsx'

const legacyUnlock = new URLSearchParams(window.location.search).get('admin') === 'unlock';
const adminEntry = /^\/admin\/?$/.test(window.location.pathname) || legacyUnlock;
if (legacyUnlock) window.history.replaceState(null, '', '/admin');
if (adminEntry) document.title = 'RentMall Admin Portal';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {adminEntry ? <AdminEntry /> : <App />}
  </StrictMode>,
)
