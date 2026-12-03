import { useEffect } from 'react';
import { MarketIcon } from '../features/marketplace/market-icon.jsx';

export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · RentMall';
  }, []);

  return (
    <div className="not-found-page">
      <header className="not-found-header">
        <div className="site-width">
          <a href="/" aria-label="RentMall home">
            <img src="/rentmall-tab-icon.png" alt="" width="36" height="36" />
            <span>RentMall<span className="storefront-dot" aria-hidden="true" /></span>
          </a>
        </div>
      </header>
      <main className="site-width not-found-main">
        <section aria-labelledby="not-found-title">
          <p className="not-found-code">404</p>
          <h1 id="not-found-title">Oops, page not found</h1>
          <p>Search listings in Sahiwal or head back to RentMall.</p>
          <form className="not-found-search" action="/">
            <input type="search" name="q" aria-label="Search rentals" placeholder="Search rentals…" required maxLength={80} />
            <button type="submit" className="primary-button"><MarketIcon name="search" />Search</button>
          </form>
          <a className="text-link" href="/">Back to marketplace</a>
        </section>
        <div className="not-found-art" aria-hidden="true"><MarketIcon name="search" /></div>
      </main>
    </div>
  );
}
