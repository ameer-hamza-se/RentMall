import { adminRequest } from '../../api/admin-request.js';
import { AdminAccess, ListingReport } from '../account/admin-access.jsx';
import { useAnalytics, useImpression } from '../analytics/use-analytics.js';
import { validateDetails } from '../../../../shared/profile-details.js';
import { lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { categories, cities, rateUnits } from '../../../../shared/catalog.js';
import { listingSearchCriteria, listingSorts, matchesListingSearch, sortListings } from '../../../../shared/listing-discovery.js';
import { getOwnerAds, editAvailability, deleteAd } from './marketplace-api.js';
import { Dialog } from '../../components/dialog.jsx';
import { ListingPhoto, OwnerListingPhoto } from './listing-photo.jsx';
import { ListingGallery } from './listing-gallery.jsx';
import { MarketIcon } from './market-icon.jsx';
import { OwnerAvatar, ProfileAvatar } from './profile-avatar.jsx';
import { ListingContact } from './listing-contact.jsx';
import { useApi } from '../../api/use-api.js';

const money = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 });
const categoryLabels = Object.fromEntries(categories.map(({ id, label }) => [id, label]));
const categoryDetails = {
  vehicles: { icon: 'car', description: 'Cars, bikes and more' },
  'sports-grounds': { icon: 'sport', description: 'Turf and cricket nets' },
  rooms: { icon: 'room', description: 'Rooms and guest spaces' },
  wearables: { icon: 'shirt', description: 'Clothing and accessories' },
  events: { icon: 'calendar', description: 'Venues and event equipment' },
  tools: { icon: 'tool', description: 'Tools and machinery' },
};
const PostRental = lazy(() => import('./rental-dialogs.jsx').then(module => ({ default: module.PostRental })));
const Dashboard = lazy(() => import('../analytics/dashboard.jsx'));
const AccountDialog = lazy(() => import('../account/account-dialog.jsx'));

function changeUrl(params, changes) {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next.size ? `/?${next}` : '/';
}

function NavLink({ href, navigate, children, ...props }) {
  return (
    <a href={href} {...props} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      navigate(href);
    }}>{children}</a>
  );
}

const themePreferenceKey = 'rentmall-theme';

function readDarkMode() {
  try {
    return localStorage.getItem(themePreferenceKey) === 'dark';
  } catch {
    return false;
  }
}

function ProfileMenu({ isAdmin, user, photo, profileName, accountPending, onSignOut, onSignIn, onProfile, navigate, aboutPage, profilePage, dashboardPage }) {
  const [open, setOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(readDarkMode);
  const menu = useRef(null);
  const trigger = useRef(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
  }, [darkMode]);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (!menu.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnNavigation() {
      setOpen(false);
    }
    document.addEventListener('pointerdown', dismissOutside);
    window.addEventListener('popstate', dismissOnNavigation);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      window.removeEventListener('popstate', dismissOnNavigation);
    };
  }, [open]);

  function toggleTheme() {
    setDarkMode(!darkMode);
    try {
      localStorage.setItem(themePreferenceKey, darkMode ? 'light' : 'dark');
    } catch {
      // The current page can still switch themes when storage is unavailable.
    }
  }

  return (
    <div className="profile-menu" ref={menu} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        setOpen(false);
        trigger.current.focus();
      }
    }}>
      {accountPending ? (
        <span className="header-account-placeholder" role="status">
          <span className="save-spinner" aria-hidden="true" />
          <span className="sr-only">Loading profile…</span>
        </span>
      ) : user ? (
        <button ref={trigger} type="button" className="profile-button account-pill" aria-label="Profile menu"
          aria-expanded={open} aria-controls="profile-options" onClick={() => setOpen(!open)}>
          <ProfileAvatar className="profile-avatar" photo={photo} />
          <span className="account-name">{profileName || 'Profile'}</span>
          <span className="profile-chevron"><MarketIcon name="chevron" /></span>
        </button>
      ) : (
        <div className="guest-account">
          <button type="button" className="header-signin" onClick={() => { setOpen(false); onSignIn(); }}>Sign in</button>
          <button ref={trigger} type="button" className="profile-button guest-options" aria-label="Site options"
            aria-expanded={open} aria-controls="profile-options" onClick={() => setOpen(!open)}>
            <span className="profile-chevron"><MarketIcon name="chevron" /></span>
          </button>
        </div>
      )}
      <div id="profile-options" className="profile-menu-panel" hidden={!open || accountPending}>
        {user && <button type="button" className="profile-menu-item" aria-current={profilePage ? 'page' : undefined} onClick={() => {
          setOpen(false);
          onProfile();
        }}><MarketIcon name="user" />Profile</button>}
        {user && <NavLink href="/?dashboard=1" className="profile-menu-item" aria-current={dashboardPage ? 'page' : undefined} navigate={(url) => { setOpen(false); navigate(url); }}><MarketIcon name="chart" />Dashboard</NavLink>}
        {isAdmin && <a href="/admin" className="profile-menu-item menu-admin"><MarketIcon name="lock" />Admin Portal</a>}
        <button type="button" className="profile-menu-item" role="switch" aria-checked={darkMode} onClick={toggleTheme}>
          <MarketIcon name="moon" />Dark mode
          <span className="profile-menu-switch" aria-hidden="true" />
        </button>
        <NavLink href="/?about=1" className="profile-menu-item" aria-current={aboutPage ? 'page' : undefined} navigate={(url) => {
          setOpen(false);
          navigate(url);
        }}><MarketIcon name="info" />About us</NavLink>
        {user && <button type="button" className="profile-menu-item menu-signout" onClick={() => { setOpen(false); onSignOut(); }}><MarketIcon name="logout" />Sign out</button>}
      </div>
    </div>
  );
}

function AboutPage({ navigate }) {
  return (
    <main id="main-content" className="site-width about-page">
      <NavLink href="/" navigate={navigate} className="back-link inner-back-link">Back to rentals</NavLink>
      <header className="about-intro inner-heading">
        <h1>About RentMall</h1>
        <p>We built RentMall as a student project to make it easier to find local rentals in Sahiwal. Renters can browse available listings, and owners can post ads, manage availability, and update their listings in one place.</p>
      </header>
      <section className="about-team" aria-labelledby="about-team-title">
        <h2 id="about-team-title">Meet the team</h2>
        <p>We worked together on the design, development, and testing of the marketplace.</p>
        <ul>
          {['Ameer Hamza', 'Uzair Kaleem', 'Hamza'].map((name) => <li key={name}>{name}</li>)}
        </ul>
      </section>
    </main>
  );
}

function StorefrontBrand() {
  return <span className="storefront-brand"><span className="storefront-mark" aria-hidden="true">R</span><span>RentMall<span className="storefront-dot" aria-hidden="true" /></span></span>;
}

function Header({ isAdmin, city, query, category, showSearch, saved, savedCount, link, navigate, onPost, onSignOut, onSignIn, onProfile, accountPending, user, photo, profileName, aboutPage, profilePage, dashboardPage }) {
  function search(event) {
    event.preventDefault();
    navigate(link({ q: new FormData(event.currentTarget).get('q').trim(), listing: null, saved: null }));
  }

  function searchForm(className, placeholder) {
    return (
      <form className={`search-form ${className}`} role="search" onSubmit={search}>
        <span className="city-pin"><MarketIcon name="search" /></span>
        <input type="search" name="q" aria-label="Search rentals" placeholder={placeholder} key={query} defaultValue={query} maxLength={80} />
        <button type="submit" className="primary-button search-button">Find</button>
      </form>
    );
  }

  function cityPicker(className, showProvince = false) {
    return <label className={`city-selector ${className}`}>
      <span className="city-pin"><MarketIcon name="pin" /></span>
      <select aria-label="City" value={city} onChange={(event) => navigate(link({ city: event.target.value, listing: null, saved: null }))}>
        {cities.map(({ id, label }) => <option key={id} value={id}>{label}{id === 'sahiwal' ? (showProvince ? ' · Punjab' : '') : ' · Coming soon'}</option>)}
      </select>
    </label>;
  }

  return (
      <header className="site-header">
        <div className="site-width topbar">
          <NavLink className="brand" href="/" navigate={navigate} aria-label="RentMall home">
            <StorefrontBrand />
          </NavLink>
          {showSearch && cityPicker('header-city', true)}
          {showSearch && cityPicker('mobile-header-city')}
          {showSearch && searchForm('topbar-search', 'Search cars, rooms, tools…')}
          <div className="header-actions">
            <NavLink className="saved-link" href={link({ city: null, saved: saved ? null : '1', q: null, category: null, listing: null })} navigate={navigate} aria-label="Saved" aria-current={saved ? 'page' : undefined}>
              <MarketIcon name="heart" filled={saved} /><span className="saved-copy">Saved</span>
              {savedCount > 0 && <span className="saved-badge" title={`${savedCount} saved rentals`}>{savedCount}</span>}
            </NavLink>
            <button className="primary-button post-button" type="button" aria-label="List an Item" onClick={onPost} disabled={city !== 'sahiwal'}>
              <MarketIcon name="plus" />
              <span className="post-label-full">List an Item</span>
              <span className="post-label-short" aria-hidden="true">List an Item</span>
            </button>
            <ProfileMenu isAdmin={isAdmin} onSignOut={onSignOut} user={user} photo={photo} profileName={profileName} accountPending={accountPending} onSignIn={onSignIn} onProfile={onProfile} navigate={navigate} aboutPage={aboutPage} profilePage={profilePage} dashboardPage={dashboardPage} />
          </div>
        </div>
        {showSearch && <div className="site-width mobile-header-search">
          {cityPicker('tablet-city')}
          {searchForm('mobile-search-form', 'Search cars, tools, rooms…')}
          {city === 'sahiwal' && <a className="mobile-filter-button" href="#rental-results" aria-label="Rental filters"><MarketIcon name="filter" /></a>}
        </div>}
        <CategoryNav category={category} link={link} navigate={navigate} showFilters={showSearch && city === 'sahiwal'} />
      </header>
  );
}

function MobileNavigation({ navigate, onPost, onProfile, saved, savedCount, profilePage, dashboardPage, city }) {
  const rentalsHref = '/#rental-results';
  return (
    <nav className="mobile-navigation" aria-label="Mobile navigation">
      <div className="mobile-navigation-row">
        <NavLink href="/" navigate={navigate}><MarketIcon name="home" />Home</NavLink>
        <a href={rentalsHref}><MarketIcon name="search" />Explore</a>
        <button className="mobile-post" type="button" onClick={onPost} disabled={city !== 'sahiwal'}><span><MarketIcon name="plus" /></span>List an Item</button>
        <NavLink href="/?saved=1" navigate={navigate} aria-current={saved ? 'page' : undefined}>
          <MarketIcon name="heart" filled={saved} />Saved{savedCount > 0 && <span className="mobile-saved-dot" aria-label={`${savedCount} saved rentals`} />}
        </NavLink>
        <button type="button" onClick={onProfile} aria-current={profilePage || dashboardPage ? 'page' : undefined}><MarketIcon name="user" />Profile</button>
      </div>
    </nav>
  );
}

function CategoryNav({ category, link, navigate, showFilters }) {
  return (
    <nav className="category-strip" aria-label="Rental categories">
      <div className="site-width category-bar">
        <div className="category-links">
        <NavLink href={link({ category: null, listing: null, saved: null })} navigate={navigate} aria-current={!category ? 'page' : undefined}><MarketIcon name="grid" />All Items</NavLink>
        {categories.map(({ id, label }) => (
          <NavLink key={id} href={link({ category: id, listing: null, saved: null })} navigate={navigate} aria-current={category === id ? 'page' : undefined}><MarketIcon name={categoryDetails[id].icon} />{label}</NavLink>
        ))}
        </div>
        {showFilters && <a className="category-filters" href="#rental-results"><MarketIcon name="filter" />Filters</a>}
      </div>
    </nav>
  );
}

function Availability({ item, onChange }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const unavailable = item.available === false;
  const action = unavailable ? 'Mark available' : 'Mark unavailable';

  async function change() {
    setSaving(true);
    setError('');
    try {
      await onChange(item, unavailable);
    } catch {
      setError('Could not update availability. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="availability-row">
      <span className="availability" data-unavailable={unavailable} aria-live={onChange ? 'polite' : undefined}>
        {unavailable ? 'Unavailable' : 'Available now'}
      </span>
      {onChange && (
        <button type="button" className="ad-icon availability-toggle" aria-label={action} title={action} data-saving={saving} disabled={saving} onClick={change}>
          <MarketIcon name="refresh" />
        </button>
      )}
      {error && <p className="account-error availability-error" role="alert">{error}</p>}
    </div>
  );
}

function OwnerAdActions({ item, actions }) {
  if (item.adminRemoved) return (
    <div className="owner-review-controls">
      <details>
        <summary>View rejection reason</summary>
        <p>{item.moderationReason || 'No reason was recorded for this ad.'}</p>
      </details>
      {item.moderationReviewId
        ? <p className="muted">Your updated ad is waiting for admin approval.</p>
        : <button type="button" className="secondary-button" onClick={() => actions.edit(item)}><MarketIcon name="edit" />Resubmit ad</button>}
      <button type="button" className="signin-link" onClick={() => actions.remove(item)}>Delete ad</button>
    </div>
  );
  return (
    <div className="owner-ad-actions" role="group" aria-label={'Manage ' + item.title}>
      <button type="button" className="ad-icon edit-ad" aria-label={'Edit ad: ' + item.title} title="Edit ad" onClick={() => actions.edit(item)}>
        <MarketIcon name="edit" />
      </button>
      <button type="button" className="ad-icon delete-ad" aria-label={'Delete ad: ' + item.title} title="Delete ad" onClick={() => actions.remove(item)}>
        <MarketIcon name="trash" />
      </button>
    </div>
  );
}

function DeleteAdDialog({ item, user, onClose, onDeleted }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setSaving(true);
    setError('');
    try {
      await deleteAd(user, item.slug);
      onDeleted(item);
    } catch {
      setError('Could not delete your ad. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title="Delete ad?" className="delete-ad-dialog"
      headingMark={<span className="delete-dialog-icon" aria-hidden="true"><MarketIcon name="trash" /></span>}
      onClose={onClose} busy={saving}>
      <div className="dialog-body">
        <p><strong>{item.title}</strong> will be permanently removed from RentMall.</p>
        {error && <p className="account-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" data-initial-focus disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="primary-button delete-confirm" disabled={saving} onClick={confirm}>{saving ? 'Deleting…' : 'Delete ad'}</button>
        </div>
      </div>
    </Dialog>
  );
}

function FavoriteButton({ item, saved, pending, onToggle, showLabel = false }) {
  return (
    <button type="button" className={showLabel ? 'detail-favorite' : 'favorite'}
      aria-label={(saved ? 'Remove from' : 'Add to') + ' saved rentals: ' + item.title}
      aria-busy={!!pending} aria-pressed={saved} onClick={() => onToggle(item.slug)}>
      {pending ? <span className="save-spinner" aria-hidden="true" /> : <MarketIcon name="heart" filled={saved} />}
      {showLabel && <span>{saved ? 'Saved' : 'Save ad'}</span>}
    </button>
  );
}

function ListingCard({ item, href, navigate, favorite, pending, onFavorite, actions, owner, record }) {
  const card = useImpression(item.slug, record);
  return (
    <article className="listing-card rental-card" ref={card}>
      {owner ? <OwnerListingPhoto item={item} user={owner} variant="card" /> : <ListingPhoto item={item} variant="card" />}
      <div className="card-info">
        <span className="rental-category">{categoryLabels[item.category]}</span>
        <h3>{owner && item.adminHidden ? item.title : <NavLink className="card-link" href={href} navigate={navigate}>{item.title}</NavLink>}</h3>
        <p className="card-location">
          <span className="city-pin card-pin" aria-hidden="true"><MarketIcon name="pin" /></span>
          <span className="card-area">{[item.area, 'Sahiwal'].filter(Boolean).join(', ')}</span>
        </p>
        {actions && item.adminHidden ? <p className="owner-moderation-status" data-pending={!!item.moderationReviewId}>
          <strong>{item.moderationReviewId ? 'Pending review' : item.adminRemoved ? 'Removed by RentMall' : 'Hidden by RentMall'}</strong>
          {!item.adminRemoved && item.moderationReason && <span>{item.moderationReason}</span>}
        </p> : <Availability item={item} onChange={actions?.availability} />}
        <div className="card-bottom">
          <OwnerAvatar key={item.slug} slug={item.slug} />
          <p className="price"><strong>{money.format(item.priceMinor / 100)}</strong><span> / {item.rateUnit}</span></p>
        </div>
      </div>
      {actions && <OwnerAdActions item={item} actions={actions} />}
      {onFavorite && <FavoriteButton item={item} saved={favorite} pending={pending} onToggle={onFavorite} />}
    </article>
  );
}

function Hero({ listings, link, navigate, onPost }) {
  const popular = useApi('/listings/popular');
  const popularListings = popular.body?.items ?? [];
  const areas = [...new Set(listings.map((item) => item.area?.trim()).filter((area) => area && area.toLowerCase() !== 'sahiwal'))].sort();
  function findRentals(event) {
    event.preventDefault();
    const { area, category, rateUnit } = Object.fromEntries(new FormData(event.currentTarget));
    if (area || category || rateUnit) navigate(link({ q: area, category, rateUnit, maxPrice: null }));
    else document.getElementById('rental-results').scrollIntoView();
  }

  return (
    <section className="hero">
      <div className="hero-copy">
        <span className="hero-city"><MarketIcon name="pin" /><span className="desktop-hero-badge">Sahiwal’s local peer-to-peer rental network</span><span className="mobile-hero-badge">Sahiwal Local Hub</span></span>
        <h1>Rent anything in <span>Sahiwal</span></h1>
        <p className="desktop-hero-badge">Find cars, event venues, tools and guest rooms directly from local owners in Sahiwal.</p>
        <p className="mobile-hero-badge">Cars, tools, event gear &amp; spaces from local owners.</p>
        <div className="mobile-hero-actions">
          <a className="hero-button" href="#rental-results">Explore rentals <span aria-hidden="true">↓</span></a>
          <button type="button" className="secondary-button" onClick={onPost}><MarketIcon name="plus" /> List an Item</button>
        </div>
        <form className="hero-search" onSubmit={findRentals}>
          <label>Area<select name="area" defaultValue="">
            <option value="">All Sahiwal</option>
            {areas.map((area) => <option key={area} value={area}>{area}</option>)}
          </select></label>
          <label>Category<select name="category" defaultValue="">
            <option value="">All rentals</option>
            {categories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Rental type<select name="rateUnit" defaultValue="">
            <option value="">Any rate unit</option>
            {rateUnits.map((unit) => <option key={unit} value={unit}>Per {unit}</option>)}
          </select></label>
          <button type="submit" className="primary-button"><MarketIcon name="search" /> Search</button>
        </form>
        {popularListings.length > 0 && <div className="hero-listings"><span>Popular rentals</span>
          {popularListings.slice(0, 5).map(({ slug, title }) => <NavLink key={slug} href={link({ listing: slug })} navigate={navigate} title={title}>{title}</NavLink>)}
        </div>}
      </div>
      <figure className="hero-photo">
        <picture>
          <source media="(max-width: 37rem)" srcSet="/images/station-small.webp" />
          <img src="/images/station-wide.webp" alt="Sahiwal station sign and red railway signal beside the tracks" fetchPriority="high" />
        </picture>
        <figcaption><MarketIcon name="pin" /> Sahiwal railway station</figcaption>
      </figure>
    </section>
  );
}

function RentalGuide({ onPost }) {
  const steps = [
    { icon: 'search', title: 'Contact the owner', detail: 'Find a rental, then sign in to call or WhatsApp the owner.' },
    { icon: 'pin', title: 'Check before paying', detail: 'Meet in public and inspect the item before paying.' },
    { icon: 'refresh', title: 'Return the item', detail: 'Agree on a return time and place with the owner.' },
  ];
  return (
    <>
      <section className="rental-guide" aria-labelledby="rental-guide-title">
        <span className="section-kicker">Simple &amp; safe</span>
        <h2 id="rental-guide-title">How RentMall works in Sahiwal</h2>
        <p className="muted">Connect with local owners, inspect items in person and agree on a return time.</p>
        <ol className="rental-guide-steps">
          {steps.map(({ icon, title, detail }, index) => <li key={title}>
            <span className="guide-icon"><MarketIcon name={icon} /></span>
            <span className="guide-step"><span className="desktop-step-label">Step </span>{index + 1}</span>
            <h3>{title}</h3><p>{detail}</p>
          </li>)}
        </ol>
      </section>
      <section className="list-invite">
        <span className="invite-art" aria-hidden="true"><MarketIcon name="savings" /></span>
        <div className="invite-copy">
          <span className="hero-city"><MarketIcon name="savings" /> Earn with what you own</span>
          <h2>Have equipment or rooms sitting idle in Sahiwal?</h2>
          <p>List your unused cars, tools, event gear or guest rooms for local renters. Add photos and set your own rental rate.</p>
          <button type="button" className="hero-button" onClick={onPost}>List an item <MarketIcon name="arrow" /></button>
        </div>
      </section>
      <ul className="rental-highlights rental-safety-tips">
        <li><span className="guide-icon"><MarketIcon name="pin" /></span><div><strong>Meet in public</strong><p>Choose a busy place for pickup and return.</p></div></li>
        <li><span className="guide-icon"><MarketIcon name="search" /></span><div><strong>Inspect the item</strong><p>Check its condition and what’s included before renting.</p></div></li>
        <li><span className="guide-icon"><MarketIcon name="info" /></span><div><strong>Pay after inspection</strong><p>Avoid sending money before you’ve checked the item.</p></div></li>
      </ul>
      <section className="mobile-local-note">
        <h2>Rent locally in Sahiwal</h2>
        <p>Meet in public and inspect the item before paying.</p>
        <span>Sahiwal active · Lahore &amp; Faisalabad coming soon</span>
      </section>
    </>
  );
}

function RentalHighlights() {
  return (
    <ul className="rental-highlights">
      <li><span className="guide-icon"><MarketIcon name="pin" /></span><div><strong>Rent locally</strong><p>Browse listings from owners in Sahiwal.</p></div></li>
      <li><span className="guide-icon"><MarketIcon name="whatsapp" /></span><div><strong>Call or WhatsApp</strong><p>Sign in to contact the owner directly.</p></div></li>
      <li><span className="guide-icon"><MarketIcon name="info" /></span><div><strong>Check before you pay</strong><p>Inspect the item at a public meetup.</p></div></li>
    </ul>
  );
}

function Categories({ counts, link, navigate }) {
  const orderedCategories = counts
    ? [...categories].sort((a, b) => Number(!!counts[b.id]) - Number(!!counts[a.id]))
    : categories;
  return (
    <section className="categories-section" id="categories" aria-labelledby="categories-title">
      <div className="category-showcase-heading">
        <div><h2 id="categories-title">Explore by category</h2><p className="muted">Browse equipment and spaces for rent in Sahiwal.</p></div>
        <a href="#rental-results">Browse all <MarketIcon name="arrow" /></a>
      </div>
      <div className="category-grid">
        {orderedCategories.map(({ id, label }) => (
          <NavLink key={id} href={link({ category: id })} navigate={navigate} className="category-tile" data-category={id}>
            <span className="category-media">
              <picture>
                <source media="(max-width: 37rem)" srcSet={'/images/stitch/mobile-' + id + '.webp'} />
                <img src={'/images/stitch/' + id + '.webp'} alt="" loading="lazy" decoding="async" />
              </picture>
              {counts && <span className="category-count">{counts[id] ?? 0} {(counts[id] ?? 0) === 1 ? 'listing' : 'listings'}</span>}
            </span>
            <span className="category-title"><strong>{label}</strong><small>{categoryDetails[id].description}</small></span>
          </NavLink>
        ))}
      </div>
    </section>
  );
}

function ListingSkeletons({ count = 5 } = {}) {
  return (
    <div className="listing-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, card) => (
        <div className="skeleton-card" key={card}>
          <div className="listing-photo skeleton" />
          <div className="card-info">
          
            <span className="skeleton skeleton-line skeleton-short" />
            <span className="skeleton skeleton-line" />
            <span className="skeleton skeleton-line skeleton-caption" />
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailSkeleton({ backUrl, navigate, reconnecting }) {
  return (
    <main className="site-width detail-page" id="main-content">
      <NavLink className="back-link inner-back-link" href={backUrl} navigate={navigate}>Back to rentals</NavLink>
      <p className={reconnecting ? 'connection-note muted' : 'sr-only'} role="status">
        {reconnecting ? 'Reconnecting to RentMall…' : 'Loading rental details…'}
      </p>
      <div className="detail-layout" aria-hidden="true">
        <div className="detail-image"><div className="listing-photo skeleton" /></div>
        <div className="detail-content">
          <span className="skeleton skeleton-line skeleton-short" />
          <span className="skeleton skeleton-line skeleton-heading" />
          <span className="skeleton skeleton-line skeleton-caption" />
          <span className="skeleton skeleton-line skeleton-heading" />
        </div>
      </div>
    </main>
  );
}

function Filters({ units, maxPrice, sort, onApply }) {
  const [rateUnit, setRateUnit] = useState(units);
  const [amount, setAmount] = useState(maxPrice);
  const [order, setOrder] = useState(sort);
  return (
    <form className="filters" onSubmit={(event) => {
      event.preventDefault();
      onApply({ rateUnit, maxPrice: rateUnit ? amount : null, sort: order });
    }}>
      <label><span>Rate:</span>
        <select aria-label="Rate unit" value={rateUnit} onChange={(event) => {
          setRateUnit(event.target.value);
          setAmount('');
        }}>
          <option value="">Any unit</option>
          {rateUnits.map((unit) => <option key={unit} value={unit}>Per {unit}</option>)}
        </select>
      </label>
      <label><span>Max PKR:</span>
        <input aria-label="Maximum price (PKR)" type="number" min="1" max="9999999" step="1" disabled={!rateUnit} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="No limit" />
      </label>
      <label><span>Sort:</span>
        <select aria-label="Sort by" value={order} onChange={(event) => setOrder(event.target.value)}>
          {listingSorts.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button type="submit" className="secondary-button">Apply</button>
    </form>
  );
}

function Detail({ item, reportControl, onContact, favorite, pending, onFavorite, backUrl, navigate }) {
  return (
    <main className="site-width detail-page" id="main-content">
      <NavLink className="back-link inner-back-link" href={backUrl} navigate={navigate}>Back to rentals</NavLink>
      <div className="detail-layout">
        <ListingGallery key={item.slug} item={item} />
        <article className="detail-content">
          <div className="detail-meta">
            <p className="rental-category">{categoryLabels[item.category]}</p>
            <div className="detail-utilities">
              {item.adId && <small className="ad-id">Ad ID {item.adId}</small>}
              {reportControl}
            </div>
          </div>
          <h1>{item.title}</h1>
          <div className="detail-listing-actions">
            <Availability item={item} />
            {onFavorite && <FavoriteButton item={item} saved={favorite} pending={pending} onToggle={onFavorite} showLabel />}
          </div>
          <p className="muted">{[item.area, 'Sahiwal'].filter(Boolean).join(', ')} · {item.ownerType === 'business' ? 'Business' : 'Individual'}</p>
          <p className="price"><strong>{money.format(item.priceMinor / 100)}</strong><span> / {item.rateUnit}</span></p>
          {onContact && <button className="primary-button full-button" type="button" disabled={item.available === false} onClick={onContact}>Contact owner</button>}
          <h2>Description</h2>
          <p className="listing-description">{item.summary}</p>
          <h2>Safety measures</h2>
          <ul className="listing-safety">
            <li>Meet only in busy public places, such as metro stations or malls.</li>
            <li>Inspect the item carefully before renting it.</li>
            <li>Never pay or transfer money in advance before inspecting the item.</li>
          </ul>
        </article>
      </div>
    </main>
  );
}

function ProfileSkeleton({ reconnecting, dashboard = false }) {
  return (
    <main className="site-width profile-page" id="main-content" aria-busy="true">
      <header className="profile-heading inner-heading"><h1>{dashboard ? 'Ad performance' : 'My profile'}</h1></header>
      <p className={reconnecting ? 'connection-note muted' : 'sr-only'} role="status">
        {reconnecting ? 'Reconnecting to load your profile…' : 'Loading your profile…'}
      </p>
      <div className="profile-layout" aria-hidden="true">
        <div className="profile-sidebar profile-details">
          <span className="profile-avatar-skeleton profile-loading-avatar"><span className="save-spinner" /></span>
          <div className="skeleton skeleton-line skeleton-short" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line skeleton-caption" />
        </div>
        <ListingSkeletons count={2} />
      </div>
    </main>
  );
}

function ProfilePage({ logout, signingOut, user, profile, onPhoto, ads, adsFailed, retryAds, adActions, navigate, onEdit, onPost }) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const photoInput = useRef(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const details = [
    ['Email', profile.email],
    ['Mobile number', profile.phone],
    ['Address', profile.address],
    ['Account type', profile.accountType === 'business' ? 'Business' : 'Individual'],
    ...(profile.businessName ? [['Business name', profile.businessName]] : []),
  ];

  async function changePhoto(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    setUploading(true);
    try {
      const { resizeProfilePhoto } = await import('../account/profile-photo.js');
      const photo = await resizeProfilePhoto(file);
      const { saveProfilePhoto } = await import('../account/account-api.js');
      await saveProfilePhoto(user, photo);
      onPhoto(photo);
      setNotice('Profile photo updated.');
    } catch {
      setError('Could not save your photo. Choose a JPG, PNG or WebP image up to 10 MB and try again.');
    } finally {
      setUploading(false);
    }
  }



  return (
    <main className="site-width profile-page" id="main-content">
      <NavLink className="back-link inner-back-link" href="/" navigate={navigate}>Back to rentals</NavLink>
      <header className="profile-heading inner-heading"><h1>My profile</h1><p>Manage your account and rental listings</p></header>
      <div className="profile-layout">
        <aside className="profile-sidebar" aria-label="Profile details">
          <button className="profile-drawer-toggle secondary-button" type="button" aria-expanded={detailsOpen} aria-controls="profile-details" onClick={() => setDetailsOpen(!detailsOpen)}>
            {detailsOpen ? 'Hide profile details' : 'Show profile details'}
          </button>
          <div className="profile-details" id="profile-details" data-open={detailsOpen}>
            <div className="profile-identity">
              <div className="profile-photo-wrap">
                <ProfileAvatar className="profile-details-avatar" photo={profile.photo} />
                <button className="profile-photo-button" type="button" aria-label="Change profile photo" title="Change profile photo"
                  onClick={() => photoInput.current?.click()} disabled={uploading || signingOut}>
                  <MarketIcon name="edit" />
                </button>
              </div>
              <div className="profile-identity-copy">
                <h2>{profile.name}</h2>
                <button className="profile-edit" type="button" disabled={uploading || signingOut} onClick={onEdit}>Edit Profile</button>
              </div>
              <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={changePhoto} disabled={uploading || signingOut} hidden />
            </div>
            <p className="profile-photo-status" role="status">{notice}</p>
            <dl>
              {details.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <div className="profile-actions">
              <button className="profile-signout" type="button" disabled={signingOut || uploading} onClick={logout}>
                <MarketIcon name="logout" />
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
            {error && <p className="account-error" role="alert">{error}</p>}
          </div>
        </aside>
        <section className="profile-listings" aria-labelledby="my-ads">
          <div className="profile-listings-header">
            <div>
              <h2 id="my-ads">My ads</h2>
              {ads && <p className="muted">{ads.length} {ads.length === 1 ? 'ad' : 'ads'}</p>}
            </div>
            <button className="primary-button" type="button" onClick={onPost}>Post an ad</button>
          </div>
          {adsFailed && <div className="state-box" role="status">
            <p>Could not load your ads.</p>
            <button className="secondary-button" type="button" onClick={retryAds}>Try again</button>
          </div>}
          {ads === null ? !adsFailed && (
            <div aria-busy="true">
              <p className="sr-only" role="status">Loading your ads…</p>
              <ListingSkeletons count={2} />
            </div>
          ) : ads.length ? (
            <div className="listing-grid">
              {ads.map((item) => (
                <ListingCard key={item.slug} item={item} href={changeUrl([], { listing: item.slug, from: 'profile' })} navigate={navigate} actions={adActions} owner={user} />
              ))}
            </div>
          ) : <div className="state-box"><h3>You haven’t posted any ads yet.</h3></div>}
        </section>
      </div>
    </main>
  );
}

export function Marketplace() {
  const [signingOut, setSigningOut] = useState(false);
  const [toast, setToast] = useState(null);
  const toastNode = useRef(null);
  const previousUid = useRef(undefined);

  function notify(message) {
    setToast({ message });
  }

  useEffect(() => {
    if (!toast) return;
    toastNode.current?.showPopover?.();
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function logout() {
    if (signingOut || !window.confirm('Sign out of RentMall?')) return;
    setSigningOut(true);
    try {
      const { logoutAccount } = await import('../account/account-api.js');
      if(adminUid===user?.uid)await adminRequest('logout');
      await logoutAccount();
      navigate('/');
      notify('Signed out of RentMall.');
    } catch {
      notify('Could not sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  const [location, setLocation] = useState(window.location.search);
  const [ownerAds, setOwnerAds] = useState(null);
  const [adsAttempt, setAdsAttempt] = useState(0);
  const [modal, setModal] = useState(null);
  const handledSaveIntent = useRef(null);
  const favoriteWrites = useRef(new Map());
  const [favoriteChanges, setFavoriteChanges] = useState(() => new Map());
  const [favoriteError, setFavoriteError] = useState(null);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [session, setSession] = useState({ ready: false, user: null });

  useEffect(() => {
    let active = true;
    let unsubscribe;
    let profileRequest;
    import('../account/account-api.js').then(({ watchAccount, requestProfile }) => {
      let generation = 0;
      if (active) unsubscribe = watchAccount(async (user) => {
        if (previousUid.current !== undefined && user && previousUid.current !== user.uid) notify('Signed in to RentMall.');
        previousUid.current = user?.uid ?? null;
        const current = ++generation;
        profileRequest?.abort();
        setSession({ ready: !user, user });
        if (!user) return;
        try {
          profileRequest = new AbortController();
          const profile = await requestProfile(user, {
            signal: profileRequest.signal,
            onRetry: () => {
              if (!active || current !== generation) return;
              setSession((previous) => previous.reconnecting ? previous : { ...previous, reconnecting: true });
            },
          });
          if (!active || current !== generation) return;
          const complete = !!profile && !validateDetails(profile).error;
          setSession({ ready: true, user, complete, profile });
        } catch {
          if (active && current === generation) setSession({ ready: true, user, profileError: true });
        }
      });
    }).catch(() => {
      if (active) setSession({ ready: true, user: null });
    });
    return () => { active = false; profileRequest?.abort(); unsubscribe?.(); };
  }, [profileAttempt]);

  const { ready, user } = session;
  const [adminUid,setAdminUid]=useState(null);
  const adminMode=new URLSearchParams(location).get('admin');
  const checkingOwnerAds = new URLSearchParams(location).get('profile') === '1';
  useEffect(()=>{
    let active=true;
    if(user)adminRequest('role',user).then(data=>{if(active)setAdminUid(data.admin?user.uid:null);}).catch(()=>{if(active)setAdminUid(null);});
    return ()=>{active=false;};
  },[user]);

  const uid = session.complete ? user?.uid : null;
  const favorites = new Set(session.profile?.favorites);
  for (const [slug, save] of favoriteChanges.get(uid) ?? []) {
    if (save) favorites.add(slug);
    else favorites.delete(slug);
  }
  const ownerUid = user?.uid;
  const myAds = ownerUid && ownerAds?.uid === ownerUid ? ownerAds.items : null;
  const ownershipReady = user ? Array.isArray(myAds) : ready;
  const ownedLocal = myAds ?? [];
  const adsFailed = ownerAds?.uid === ownerUid && !!ownerAds?.failed;

  function updateOwnAds(update) {
    setOwnerAds((previous) => ({
      uid: ownerUid, items: update(previous?.uid === ownerUid ? previous.items : null),
    }));
  }

  function retryOwnAds() {
    setOwnerAds((previous) => previous?.uid === ownerUid ? { ...previous, failed: false } : previous);
    setAdsAttempt((attempt) => attempt + 1);
  }

  async function changeAvailability(item, available) {
    await editAvailability(user, item.slug, available);
    notify(available ? 'Ad marked available.' : 'Ad marked unavailable.');
    catalog.invalidate();
    updateOwnAds((ads) => ads?.map((ad) => ad.slug === item.slug ? { ...ad, available } : ad));
  }

  useEffect(() => {
    const onPop = () => setLocation(window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let checking = false;
    async function refreshOwnerAds(background = false) {
      if (checking || (background && document.hidden)) return;
      checking = true;
      try {
        const items = await getOwnerAds(user, controller.signal);
        if (!controller.signal.aborted) setOwnerAds({ uid: user.uid, items });
      } catch {
        if (!background && !controller.signal.aborted) setOwnerAds((previous) => ({
          uid: user.uid, items: previous?.uid === user.uid ? previous.items : null, failed: true,
        }));
      } finally {
        checking = false;
      }
    }
    refreshOwnerAds();
    const timer = checkingOwnerAds ? setInterval(() => refreshOwnerAds(true), 10000) : null;
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [user, adsAttempt, checkingOwnerAds]);

  function navigate(url) {
    if (url !== window.location.pathname + window.location.search) window.history.pushState(null, '', url);
    setLocation(window.location.search);
    window.scrollTo(0, 0);
  }

  function contactOwner(item) {
    if (item.available === false || !canInteractWithListing(item)) return;
    setModal(uid
      ? { name: 'contact', slug: item.slug }
      : { name: 'account', continuation: { name: 'contact', slug: item.slug, label: 'Continue to contact owner' } });
  }

  function showPosts() {
    setModal(uid ? { name: 'post' } : { name: 'account', continuation: { name: 'post', label: 'Continue to post an ad' } });
  }

  function toggleFavorite(slug) {
    if (ownedSlugs.has(slug)) return;
    const save = !favorites.has(slug);
    if (!uid) {
      setModal({ name: 'account', continuation: { name: 'favorite', slug, save, label: 'Save this rental' } });
      return;
    }
    void updateFavorite(slug, save);
  }

  function showFavoriteChange(slug, save) {
    setFavoriteChanges((previous) => {
      const accounts = new Map(previous);
      const changes = new Map(accounts.get(uid));
      if (save === undefined) changes.delete(slug);
      else changes.set(slug, save);
      if (changes.size) accounts.set(uid, changes);
      else accounts.delete(uid);
      return accounts;
    });
  }

  async function updateFavorite(slug, save) {
    const key = JSON.stringify([uid, slug]);
    const existing = favoriteWrites.current.get(key);
    setFavoriteError(null);
    showFavoriteChange(slug, save);
    if (existing) {
      existing.desired = save;
      return;
    }

    const write = { desired: save };
    favoriteWrites.current.set(key, write);
    try {
      const { requestProfile } = await import('../account/account-api.js');
      let sent;
      do {
        sent = write.desired;
        try {
          await requestProfile(user, {
            method: sent ? 'PUT' : 'DELETE',
            path: '/favorites/' + encodeURIComponent(slug),
          });
          const confirmedSave = sent;
          setSession((current) => {
            if (current.user?.uid !== uid || !current.profile) return current;
            // A response for one listing must not overwrite a newer change to another.
            const confirmed = new Set(current.profile.favorites);
            if (confirmedSave) confirmed.add(slug);
            else confirmed.delete(slug);
            return { ...current, profile: { ...current.profile, favorites: [...confirmed] } };
          });
        } catch (error) {
          if (sent === write.desired) throw error;
        }
      } while (sent !== write.desired);
      notify(sent ? 'Added to saved rentals.' : 'Removed from saved rentals.');
    } catch {
      setFavoriteError({ uid, message: 'Could not update your saved rentals. Try again.' });
    } finally {
      favoriteWrites.current.delete(key);
      showFavoriteChange(slug, undefined);
    }
  }

  function continueAfterSignIn() {
    const next = modal.continuation;
    if (next?.name === 'contact' && selected?.slug === next.slug && uid && selected.available !== false) {
      contactOwner(selected);
      return;
    }
    if (!next) navigate('/?profile=1');
    setModal(next?.name === 'post' ? { name: 'post' } : null);
  }

  const params = new URLSearchParams(location);
  const aboutPage = params.get('about') === '1';
  const dashboardPage = !aboutPage && params.get('dashboard') === '1';
  const profilePage = !aboutPage && !dashboardPage && params.get('profile') === '1';
  const link = (changes) => changeUrl(params, { about: null, profile: null, dashboard: null, from: null, ...changes });
  const city = cities.find(({ id }) => id === params.get('city')) ?? cities[0];
  const category = categories.find(({ id }) => id === params.get('category'));
  const query = params.get('q')?.trim().slice(0, 80) ?? '';
  const search = listingSearchCriteria(query);
  const sort = listingSorts.find(({ value }) => value === params.get('sort'))?.value ?? '';
  const unit = rateUnits.find((rate) => rate === params.get('rateUnit')) ?? '';
  const maxPrice = unit && /^[1-9]\d{0,6}$/.test(params.get('maxPrice') ?? '') ? params.get('maxPrice') : '';
  const saved = params.get('saved') === '1';
  const slug = params.get('listing');
  const browse = !aboutPage && !profilePage && !dashboardPage && city.id === 'sahiwal';
  const catalog = useApi('/listings?city=sahiwal&limit=60', { enabled: browse && !slug, paginate: true, cache: true });
  const detail = useApi(slug ? '/listings/' + encodeURIComponent(slug) : null, { enabled: browse && !!slug });
  const ownedSlugs = new Set(ownedLocal.map((ad) => ad.slug));
  const saveIntent = modal?.name === 'account' && modal.continuation?.name === 'favorite' ? modal.continuation : null;
  const resumeSave = useEffectEvent(async (intent) => {
    if (!ownedSlugs.has(intent.slug)) await updateFavorite(intent.slug, intent.save);
    setModal((current) => current?.continuation === intent ? null : current);
  });
  useEffect(() => {
    if (!uid || !ownershipReady || !saveIntent || handledSaveIntent.current === saveIntent) return;
    handledSaveIntent.current = saveIntent;
    void resumeSave(saveIntent);
  }, [uid, ownershipReady, saveIntent]);

  const all = catalog.body?.items ?? [];
  const selected = slug && detail.errorStatus !== 404 && (detail.body?.item
    ?? all.find((item) => item.slug === slug)
    ?? ownedLocal.find((item) => item.slug === slug));
  useEffect(() => {
    document.title = selected?.title ? selected.title + ' · RentMall Sahiwal'
      : aboutPage ? 'About RentMall' : saved ? 'Saved rentals · RentMall'
      : slug && detail.errorStatus === 404 ? 'Listing not found · RentMall' : 'RentMall · Rentals in Sahiwal';
  }, [selected?.title, aboutPage, saved, slug, detail.errorStatus]);
  const identityReady = !!user || ready;
  const recordAnalytics = useAnalytics({ location, user, ready: identityReady, detailSlug: browse && selected && !ownedSlugs.has(selected.slug) ? selected.slug : null });
  const detailBackUrl = params.get('from') === 'profile' ? '/?profile=1' : link({ listing: null });
  const adActions = {
    availability: changeAvailability,
    edit: (item) => setModal({ name: 'edit-ad', item }),
    remove: (item) => setModal({ name: 'delete-ad', item }),
  };
  function canInteractWithListing(item) {
    return ready && ownershipReady && !ownedSlugs.has(item.slug);
  }

  const ownershipRetry = adsFailed && !myAds && (
    <div role="status" className="connection-note">
      Could not load your ad controls. <button type="button" className="signin-link" onClick={retryOwnAds}>Try again</button>
    </div>
  );
  const loading = catalog.status === 'loading' && !catalog.body;
  const filtered = sortListings(all.filter((item) => (
    (!category || item.category === category.id)
    && matchesListingSearch(item, search)
    && (!unit || item.rateUnit === unit)
    && (!maxPrice || item.priceMinor <= Number(maxPrice) * 100)
    && (!saved || !ownedSlugs.has(item.slug) && favorites.has(item.slug))
  )), sort);
  function listingGrid(items) {
    return <div className="listing-grid">{items.map((item) => (
      <ListingCard key={item.slug} item={item} record={identityReady && !ownedSlugs.has(item.slug) ? recordAnalytics : undefined} href={link({ listing: item.slug })} navigate={navigate} pending={favoriteChanges.get(uid)?.has(item.slug)} favorite={favorites.has(item.slug)} onFavorite={canInteractWithListing(item) ? toggleFavorite : undefined} />
    ))}</div>;
  }
  const home = !category && !query && !unit && !sort && !saved;
  const counts = catalog.body && Object.groupBy(all, (item) => item.category);
  const categoryCounts = counts && Object.fromEntries(Object.entries(counts).map(([id, items]) => [id, items.length]));
  const resultsTitle = saved ? 'Saved rentals' : category?.label ?? (query ? `Search results for “${query}”` : 'Rentals in Sahiwal');

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header isAdmin={adminUid === user?.uid && !!user} onSignOut={logout} city={city.id} query={query} category={category?.id} showSearch={!aboutPage && !profilePage && !dashboardPage && !saved && !slug} saved={saved} savedCount={favorites.size} link={link} navigate={navigate} onPost={showPosts}
        onSignIn={() => setModal({ name: 'account', openProfile: true })} onProfile={() => navigate('/?profile=1')}
        accountPending={!ready} user={user} photo={session.profile?.photo} profileName={session.profile?.firstName || user?.displayName?.split(' ')[0]} aboutPage={aboutPage} profilePage={profilePage} dashboardPage={dashboardPage} />
      {favoriteError && favoriteError.uid === uid && <p className="site-width favorite-error" role="alert">{favoriteError.message}</p>}
      {aboutPage ? <AboutPage navigate={navigate} /> : (profilePage || dashboardPage) ? (
        uid && session.profile ? (
          dashboardPage ? <Suspense fallback={<ProfileSkeleton dashboard />}><Dashboard key={uid} user={user} navigate={navigate} onPost={showPosts} /></Suspense> : <ProfilePage logout={logout} signingOut={signingOut} key={uid} user={user} profile={session.profile} onPhoto={(photo) => {
            setSession((previous) => previous.user?.uid === uid ? { ...previous, profile: { ...previous.profile, photo } } : previous);
          }} ads={myAds} adsFailed={adsFailed} retryAds={retryOwnAds} adActions={adActions} navigate={navigate} onEdit={() => setModal({ name: 'account', editing: true })} onPost={showPosts} />
        ) : (
          !ready ? <ProfileSkeleton reconnecting={session.reconnecting} dashboard={dashboardPage} /> : <main className="site-width unavailable" id="main-content">
            <h1>{dashboardPage ? 'Ad performance' : 'My profile'}</h1>
            {session.profileError ? (
              <>
                <p role="alert">Could not load your saved profile.</p>
                <button className="secondary-button" type="button" onClick={() => setProfileAttempt((value) => value + 1)}>Try again</button>
              </>
            ) : (
              <button className="primary-button" type="button" onClick={() => setModal({ name: 'account', editing: !!user, continuation: { label: dashboardPage ? 'Open dashboard' : 'Open my profile' } })}>
                {user ? 'Complete your profile' : 'Sign in or create an account'}
              </button>
            )}
            <NavLink className="back-link" href="/" navigate={navigate}>Back to rentals</NavLink>
          </main>
        )
      ) : city.id !== 'sahiwal' ? (
        <main className="site-width unavailable" id="main-content">
          <p className="eyebrow">{city.label}</p>
          <h1>Coming soon</h1>
          <p className="muted">RentMall is currently available in Sahiwal.</p>
          <NavLink className="primary-button" href="/" navigate={navigate}>Browse Sahiwal</NavLink>
        </main>
      ) : !uid && saved && !slug ? (
        <main className="site-width unavailable" id="main-content">
          <h1>{session.profileError ? 'Could not load your saved profile' : !ready
            ? (session.reconnecting ? 'Reconnecting to load your profile…' : 'Checking your sign-in…')
            : 'Sign in to see saved rentals'}</h1>
          {session.profileError ? (
            <button type="button" className="secondary-button" onClick={() => setProfileAttempt((value) => value + 1)}>Try again</button>
          ) : ready && (
            <button type="button" className="primary-button" onClick={() => setModal({ name: 'account', continuation: { label: 'Continue to saved rentals' } })}>
              {user ? 'Complete your profile' : 'Sign in or create an account'}
            </button>
          )}
          <NavLink className="back-link" href={link({ listing: null, saved: null })} navigate={navigate}>Back to rentals</NavLink>
        </main>
      ) : slug ? (
        selected ? <><Detail reportControl={<ListingReport key={JSON.stringify([user?.uid, selected.adId])} user={user} item={selected} onSignIn={() => setModal({name:'account'})} notify={notify} />} key={slug} item={selected} pending={favoriteChanges.get(uid)?.has(selected.slug)} favorite={favorites.has(selected.slug)} onFavorite={canInteractWithListing(selected) ? toggleFavorite : undefined} onContact={canInteractWithListing(selected) ? () => contactOwner(selected) : undefined} backUrl={detailBackUrl} navigate={navigate} />{ownershipRetry}</> : detail.status === 'loading' ? (
          <DetailSkeleton backUrl={detailBackUrl} navigate={navigate} reconnecting={detail.reconnecting} />
        ) : (
          <main className="site-width unavailable" id="main-content">
            <h1>{detail.errorStatus === 404 ? 'Listing not found' : 'Unable to load rental'}</h1>
            {detail.errorStatus !== 404 && <button className="secondary-button" type="button" onClick={detail.retry}>Try again</button>}
            <NavLink className="primary-button" href={detailBackUrl} navigate={navigate}>Back to rentals</NavLink>
          </main>
        )
      ) : (
        <main className="site-width marketplace" id="main-content">
          {home && <><Hero listings={all} link={link} navigate={navigate} onPost={showPosts} /><RentalHighlights /><Categories counts={categoryCounts} link={link} navigate={navigate} /></>}
          {loading && <span className="sr-only" role="status">Loading rentals…</span>}
          <section className="results" id="rental-results" aria-label="Rentals in Sahiwal" aria-busy={loading}>
            <div className="results-toolbar">
              <div>
                {home ? <h2><span className="desktop-results-title">{resultsTitle}</span><span className="mobile-results-title">Featured Rentals</span></h2> : <h1>{resultsTitle}</h1>}
                {loading
                  ? <span className="skeleton skeleton-line skeleton-count" aria-hidden="true" />
                  : <p className="muted">{filtered.length} {filtered.length === 1 ? 'listing' : 'listings'}</p>}
              </div>
              <Filters key={`${unit}:${maxPrice}:${sort}`} units={unit} maxPrice={maxPrice} sort={sort} onApply={(changes) => navigate(link(changes))} />
            </div>
            {ownershipRetry}
            {catalog.reconnecting && <p className="connection-note muted" role="status">Reconnecting to RentMall…</p>}
            {loading && <ListingSkeletons />}
            {catalog.status === 'error' && <div className="state-box" role="status">
              <p>{catalog.body ? 'The latest listings could not load. Showing what was available earlier.' : catalog.message}</p>
              <button className="secondary-button" type="button" onClick={catalog.retry}>Try again</button>
            </div>}
            {!loading && catalog.status === 'ready' && filtered.length === 0 && <div className="state-box"><h3>{saved ? 'No saved rentals yet' : home ? 'No rentals listed yet' : 'No matching rentals'}</h3>{home
              ? <button className="secondary-button" type="button" onClick={showPosts}>Post the first ad</button>
              : <NavLink href="/" navigate={navigate}>Browse all rentals</NavLink>}</div>}
            {!loading && (home ? categories.map(({ id, label }) => {
              const items = filtered.filter((item) => item.category === id);
              if (!items.length) return null;
              return (
                <section className="catalog-category" key={id}>
                  <div className="catalog-category-heading">
                    <h3>{label}</h3>
                    <NavLink href={link({ category: id })} navigate={navigate} aria-label={`View more in ${label}`}>
                      View more <MarketIcon name="arrow" />
                    </NavLink>
                  </div>
                  {listingGrid(items.slice(0, 10))}
                </section>
              );
            }) : filtered.length > 0 && listingGrid(filtered))}
          </section>
          {home && <RentalGuide onPost={showPosts} />}
        </main>
      )}
      {toast && <div className="action-toast" ref={toastNode} popover="manual">
        <span className="action-toast-marker" aria-hidden="true">●</span><span role="status">{toast.message}</span>
        <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button>
      </div>}
      <footer className="site-footer">
        <div className="site-width footer-layout">
          <div className="footer-brand"><NavLink href="/" navigate={navigate}><StorefrontBrand /></NavLink><p>RentMall connects renters with local owners of vehicles, tools, equipment and spaces in Sahiwal.</p><span className="footer-status">Rentals open in Sahiwal</span></div>
          <div><h2>Popular categories</h2><div className="footer-links">
            {categories.map(({ id, label }) => <NavLink key={id} href={changeUrl([], { category: id })} navigate={navigate}>{label}</NavLink>)}
          </div></div>
          <div><h2>Local neighborhoods</h2><div className="footer-links">
            {['Farid Town', 'Tariq Bin Ziyad', 'Jinnah Town', 'High Street', 'Civil Lines'].map((area) => <NavLink key={area} href={changeUrl([], { q: area })} navigate={navigate}>{area}</NavLink>)}
          </div></div>
          <div><h2>Expansion &amp; support</h2><div className="footer-links">
            <NavLink href="/?about=1" navigate={navigate}>About us</NavLink>
            <a href="/#rental-guide-title">Rental safety</a>
            <span>Coming soon</span>
            <strong>Lahore · Faisalabad</strong>
          </div></div>
        </div>
        <div className="site-width footer-bottom"><span>© RentMall</span><span>English (PK) · PKR (Rs)</span></div>
      </footer>
      <MobileNavigation navigate={navigate} onPost={showPosts} onProfile={() => user ? navigate('/?profile=1') : setModal({ name: 'account', openProfile: true })}
        saved={saved} savedCount={favorites.size} profilePage={profilePage} dashboardPage={dashboardPage} city={city.id} />
      {modal?.name === 'account' && (!saveIntent || (ready && !uid)) && (
        <Suspense fallback={<span className="sr-only" role="status">Loading account options…</span>}>
          <AccountDialog
            onComplete={(id, profile) => {
              setSession((previous) => previous.user?.uid === id ? { ...previous, complete: true, profile: { ...previous.profile, ...profile } } : previous);
              if (modal.continuation?.name) setModal({ ...modal, editing: false, onboarding: false });
              else {
                setModal(null);
                if (modal.openProfile || (!slug && !saved && !dashboardPage)) navigate('/?profile=1');
              }
            }}
            onAuthenticated={async (isNew) => {
              const {auth}=await import('../account/account-api.js');
              if (!isNew && window.matchMedia('(width >= 48rem) and (hover: hover)').matches && auth?.currentUser && (await adminRequest('role', auth.currentUser).catch(() => null))?.admin) {
                setModal(null);
                window.location.assign('/admin');
                return;
              }
              if (!isNew && modal.openProfile) navigate('/?profile=1');
              setModal((previous) => {
                if (previous?.name !== 'account') return previous;
                if (isNew) return { ...previous, onboarding: true };
                return previous.continuation?.name ? previous : null;
              });
            }}
            ready={ready}
            profile={session.profile}
            profileError={session.profileError}
            onRetry={() => setProfileAttempt((value) => value + 1)}
            onboarding={modal.onboarding}
            onEdit={() => setModal({ ...modal, editing: true })}
            user={user}
            onClose={() => setModal(null)}
            continuation={modal.continuation}
            onContinue={continueAfterSignIn}
            editing={modal.editing}
          />
        </Suspense>
      )}
      <Suspense fallback={<span role="status" className="sr-only">Loading listing form…</span>}>
      {uid && modal?.name === 'post' && <PostRental user={user} ownerUid={uid} ownerAds={myAds} onClose={() => setModal(null)} onPosted={(ad) => {
        notify('Ad posted.');
        updateOwnAds((existing) => existing && [...existing.filter((item) => item.slug !== ad.slug), ad]);
        catalog.invalidate();
        setAdsAttempt((attempt) => attempt + 1);
      }} onView={(ad) => { setModal(null); navigate(link({ city: null, listing: ad.slug, saved: null, from: profilePage ? 'profile' : null })); }} />}
      {profilePage && ownerUid && modal?.name === 'edit-ad' && ownedSlugs.has(modal.item.slug) && (
        <PostRental key={modal.item.slug} user={user} listing={modal.item} ownerAds={myAds} onClose={() => setModal(null)} onUpdated={(item) => {
          notify(item.moderationReviewId ? 'Ad submitted for review.' : 'Ad updated.');
          updateOwnAds((ads) => ads?.map((ad) => ad.slug === item.slug ? { ...item, available: ad.available } : ad));
          setModal(null);
          setAdsAttempt((attempt) => attempt + 1);
          catalog.invalidate();
        }} />
      )}
      </Suspense>
      {profilePage && ownerUid && modal?.name === 'delete-ad' && ownedSlugs.has(modal.item.slug) && (
        <DeleteAdDialog item={modal.item} user={user} onClose={() => setModal(null)} onDeleted={(item) => {
          notify('Ad deleted.');
          updateOwnAds((ads) => ads?.filter((ad) => ad.slug !== item.slug));
          setModal(null);
          catalog.invalidate();
        }} />
      )}
      {user && adminUid===user.uid && adminMode==='credentials' && <AdminAccess user={user} mode={adminMode} onClose={()=>navigate('/')} />}
      {uid && modal?.name === 'contact'  && selected?.slug === modal.slug && selected.available !== false && <ListingContact key={slug} item={selected} user={user} onClose={() => setModal(null)} />}
    </>
  );
}
