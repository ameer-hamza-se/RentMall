import { useState } from 'react';
import { apiOrigin } from '../../api/api-client.js';
import { MarketIcon } from './market-icon.jsx';

export function ProfileAvatar({ photo, className }) {
  return (
    <span className={className} aria-hidden="true">
      {photo ? <img className="profile-photo" src={photo} alt="" /> : <MarketIcon name="user" />}
    </span>
  );
}

export function OwnerAvatar({ slug }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="listing-owner-avatar" aria-hidden="true">
      <MarketIcon name="user" />
      {!failed && <img src={apiOrigin + '/api/v1/listings/' + encodeURIComponent(slug) + '/owner-avatar'}
        alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />}
    </span>
  );
}
