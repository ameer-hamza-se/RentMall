const site = 'https://rentmall.vercel.app';
export default async function sitemap(req, res) {
  const urls = new Set([site + '/', site + '/?about=1']);
  try {
    for (let page = 1; ; page++) {
      const response = await fetch('https://rentmall-api.onrender.com/api/v1/listings?limit=60&page=' + page, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw Error('Catalog unavailable');
      const { items, total } = await response.json();
      for (const item of items) urls.add(site + '/?listing=' + encodeURIComponent(item.slug));
      if (page * 60 >= total || !items.length) break;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=300');
    return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      [...urls].map(url => '<url><loc>' + url + '</loc></url>').join('') + '</urlset>');
  } catch {
    return res.status(503).end('Sitemap temporarily unavailable.');
  }
}
