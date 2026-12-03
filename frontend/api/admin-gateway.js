export default async function gateway(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
    if (!process.env.ADMIN_ORIGIN)
      return res.status(503).json({ error: 'Admin services are offline.' });
    const upstream = new URL('/api/console', process.env.ADMIN_ORIGIN);
    if (upstream.protocol !== 'https:') return res.status(503).end();
    const headers = {};
    for (const name of ['authorization', 'content-type', 'origin'])
      if (req.headers[name]) headers[name] = req.headers[name];
    const session = (req.headers.cookie || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => /^__Host-rentmallAdmin=[a-f0-9]{64}$/.test(x));
    if (session) headers.cookie = session;
    const result = await fetch(upstream, {
      method: req.method,
      headers,
      body: req.method === 'POST' ? JSON.stringify(req.body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
    for (const name of [
      'location',
      'set-cookie',
      'content-security-policy',
      'content-type',
      'referrer-policy',
      'x-content-type-options',
    ]) {
      const value = result.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    return res.status(result.status).end(await result.text());
  } catch {
    return res.status(503).json({ error: 'Admin services are unavailable.' });
  }
}
