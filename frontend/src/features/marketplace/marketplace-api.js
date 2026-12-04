import { requestJson } from '../../api/api-client.js';

async function accountData(user, path, method = 'GET', body, signal) {
  return requestJson('/account/me' + path, {
    method,
    headers: { Authorization: 'Bearer ' + await user.getIdToken(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
}

export async function getOwnerAds(user, signal) {
  return (await accountData(user, '/ads', 'GET', undefined, signal)).items;
}

export async function getOwnerAdPhoto(user, slug, index, signal) {
  const { photo } = await accountData(user, '/ads/' + encodeURIComponent(slug) + '/photos/' + index, 'GET', undefined, signal);
  return photo;
}

export async function getListingContact(user, slug, signal) {
  const { contact } = await accountData(user, '/listings/' + encodeURIComponent(slug) + '/contact', 'GET', undefined, signal);
  return contact;
}

async function decodePhoto(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { image: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // A browser can support a format in an image element but not in ImageBitmap.
    }
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return { image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error(`Could not read “${file.name}”. Remove it and choose a valid JPG, PNG, or WebP photo.`);
  }
}

async function encodePhoto(file) {
  const { image, width, height, close } = await decodePhoto(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context || !width || !height) throw new Error('Image canvas unavailable');

    // Leave room for five base64 photos and the listing fields in the JSON request.
    for (const edge of [1000, 800, 600]) {
      const scale = Math.min(1, edge / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL('image/jpeg', .75);
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= 450_000) return jpeg;
    }
    throw new Error('Could not fit the photo within the upload limit');
  } catch {
    throw new Error(`Could not prepare “${file.name}”. Try a smaller copy of that photo.`);
  } finally {
    close();
  }
}

async function encodePhotos(files) {
  const images = [];
  for (const file of files) {
    try {
      images.push(await encodePhoto(file));
    } catch (error) {
      throw Object.assign(new Error(error.message, { cause: error }), { code: 'LISTING_PHOTO_INVALID' });
    }
  }
  return images;
}

export async function publishAd(user, ad) {
  const { photos, ...fields } = ad;
  const images = await encodePhotos(photos);
  const { adId } = await accountData(user, '/ads/' + encodeURIComponent(ad.slug), 'PUT', { ...fields, imageCount: images.length, images });
  return { ...ad, adId, available: true };
}

export async function editAd(user, slug, fields, photos) {
  const body = photos === undefined ? fields : { ...fields, images: await encodePhotos(photos) };
  const { item } = await accountData(user, '/ads/' + encodeURIComponent(slug), 'PATCH', body);
  return item;
}

export function editAvailability(user, slug, available) {
  return accountData(user, '/ads/' + encodeURIComponent(slug), 'PATCH', { available });
}

export function deleteAd(user, slug) {
  return accountData(user, '/ads/' + encodeURIComponent(slug), 'DELETE');
}
