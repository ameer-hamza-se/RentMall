import { useEffect, useRef, useState } from 'react';
import { getOwnerAdPhoto } from './marketplace-api.js';

export function OwnerListingPhoto({ item, user, index = 0 }) {
  if (!item.adminHidden || !(item.imageCount > index)) return <ListingPhoto item={item} index={index} />;
  return <PrivatePhoto key={item.slug + ':' + index + ':' + item.updatedAt} slug={item.slug} user={user} index={index} />;
}

function PrivatePhoto({ slug, user, index }) {
  const [source, setSource] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getOwnerAdPhoto(user, slug, index, controller.signal).then((photo) => {
      if (!controller.signal.aborted) setSource(photo);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [user, slug, index]);

  return source
    ? <img className="listing-photo" src={source} alt="" />
    : <span className="listing-photo photo-empty">{failed ? 'Photo unavailable' : 'Loading photo…'}</span>;
}

export function UploadedPhoto({ file, alt = '', ...props }) {
  const image = useRef(null);

  useEffect(() => {
    const node = image.current;
    const url = URL.createObjectURL(file);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <img ref={image} alt={alt} {...props} />;
}

export function ListingPhoto({ item, index = 0, loading = 'lazy' }) {
  if (item.photos?.[index] instanceof Blob) return <UploadedPhoto file={item.photos[index]} className="listing-photo" />;
  const origin = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const version = item.updatedAt ? '?v=' + encodeURIComponent(item.updatedAt) : '';
  const source = item.imageCount > index
    ? origin + '/api/v1/listings/' + encodeURIComponent(item.slug) + '/photos/' + index + version
    : item.photoUrl;
  if (source) return <img className="listing-photo" src={source} alt="" loading={loading} decoding="async" />;
  return <div className="listing-photo photo-empty">No photo added</div>;
}
