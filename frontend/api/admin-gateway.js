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
      signal: AbortSignal.timeout(req.body?.action === 'report' ? 50000 : 20000),
    });
    if (req.method === 'GET' && result.status === 303) {
      await result.body?.cancel();
      const shell = await fetch('https://rentmall.vercel.app/', {
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (!shell.ok) throw Error('Admin entry is unavailable.');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex');
      return res.status(200).end(await shell.text());
    }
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
