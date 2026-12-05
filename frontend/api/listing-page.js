const site = 'https://rentmall.vercel.app';
const catalog = 'https://rentmall-api.onrender.com/api/v1/listings';
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);

function withMetadata(html, tags) {
  return html.replace(/<meta name="description"[^>]*>/, '').replace(/<title>.*?<\/title>/, () => tags);
}

export default async function listingPage(req, res) {
  const slug = req.query.listing;
  const about = slug === undefined && req.query.about === '1';
  const valid = typeof slug === 'string' && /^[a-zA-Z0-9_-]{1,180}$/.test(slug);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const [shell, listing] = await Promise.all([
      fetch(site + '/index.html', { signal: AbortSignal.timeout(8000) }),
      valid ? fetch(catalog + '/' + encodeURIComponent(slug), { signal: AbortSignal.timeout(14000) }) : null,
    ]);
    if (!shell.ok) throw Error('Page unavailable');
    const html = (await shell.text()).replace(/<link\b[^>]*rel="preload"[^>]*station-(small|wide)\.webp"[^>]*>/g, '')
      .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, '');
    if (about) {
      const aboutTags = [
        '<title>About RentMall · Local Rentals in Sahiwal</title>',
        '<meta name="description" content="Learn how RentMall connects renters with local owners of vehicles, rooms, sports grounds and equipment in Sahiwal.">',
        '<link rel="canonical" href="' + site + '/?about=1">',
      ].join('\n');
      return res.status(200).end(withMetadata(html, aboutTags));
    }
    if (!listing || listing.status === 404) {
      res.setHeader('X-Robots-Tag', 'noindex');
      return res.status(404).end(html.replace(/<title>.*?<\/title>/, '<title>Listing not found · RentMall</title>'));
    }
    if (!listing.ok) return res.status(503).end(html);
    const { item } = await listing.json();
    const title = escape(item.title + ' · RentMall Sahiwal');
    const description = escape([item.area, item.summary].filter(Boolean).join(' · ').slice(0,180));
    const canonical = site + '/?listing=' + encodeURIComponent(item.slug);
    const photo = item.imageCount ? catalog + '/' + encodeURIComponent(item.slug) + '/photos/0' : site + '/rentmall-tab-icon.png';
    const tags = [
      '<title>' + title + '</title>',
      '<meta name="description" content="' + description + '">',
      '<link rel="canonical" href="' + canonical + '">',
      '<meta property="og:title" content="' + title + '">',
      '<meta property="og:description" content="' + description + '">',
      '<meta property="og:url" content="' + canonical + '">',
      '<meta property="og:image" content="' + photo + '">',
      '<meta name="twitter:card" content="summary_large_image">',
    ].join('\n');
    return res.status(200).end(withMetadata(html, tags));
  } catch {
    res.setHeader('Retry-After', '5');
    return res.status(503).end('<title>RentMall</title><p>Listing temporarily unavailable. Please try again.</p><a href="/">Browse rentals</a>');
  }
}
