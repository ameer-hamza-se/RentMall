import { useRef, useState } from 'react';
import { ListingPhoto } from './listing-photo.jsx';
import { MarketIcon } from './market-icon.jsx';

export function ListingGallery({ item }) {
  const track = useRef(null);
  const [active, setActive] = useState(0);
  const count = item.photos?.length ?? item.imageCount ?? 0;
  const index = Math.min(active, Math.max(0, count - 1));

  if (count < 2) return <div className="detail-image"><ListingPhoto item={item} loading="eager" /></div>;

  function moveTo(next) {
    if (next < 0 || next >= count) return;
    const element = track.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({ left: next * element.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  }

  return (
    <div className="detail-image listing-gallery" role="region" aria-label="Listing photos">
      <div className="gallery-track" ref={track} tabIndex={0} onScroll={(event) => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setActive(Math.max(0, Math.min(count - 1, Math.round(scrollLeft / clientWidth))));
      }} onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        moveTo(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }}>
        {Array.from({ length: count }, (_, photoIndex) => (
          <div className="gallery-slide" key={photoIndex}>
            <ListingPhoto item={item} index={photoIndex} loading={photoIndex === 0 ? 'eager' : 'lazy'} />
          </div>
        ))}
      </div>
      <button className="gallery-arrow gallery-previous" type="button" aria-label="Previous photo" disabled={index === 0}
        onClick={() => moveTo(index - 1)}><MarketIcon name="chevron" /></button>
      <button className="gallery-arrow gallery-next" type="button" aria-label="Next photo" disabled={index === count - 1}
        onClick={() => moveTo(index + 1)}><MarketIcon name="chevron" /></button>
      <span className="gallery-counter" role="status" aria-label={`Photo ${index + 1} of ${count}`}>{index + 1} / {count}</span>
    </div>
  );
}
