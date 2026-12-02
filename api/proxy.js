// Proxy catre API-ul PUBG. Cheia API sta pe server (variabila PUBG_API_KEY in Vercel),
// deci utilizatorii nu mai trebuie sa-si introduca propria cheie.
const ALLOWED_HOSTS = ['api.pubg.com', 'telemetry-cdn.pubg.com'];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Retry-After, X-Ratelimit-Reset');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url param' });

  let target;
  try {
    target = new URL(url);
  } catch (e) {
    return res.status(400).json({ error: 'Invalid url' });
  }
  // Doar catre PUBG, ca sa nu poata fi folosit proxy-ul (si cheia) pentru alte site-uri
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.includes(target.hostname)) {
    return res.status(403).json({ error: 'Host not allowed' });
  }

  const headers = { 'Accept': 'application/vnd.api+json' };
  if (target.hostname === 'api.pubg.com') {
    const apiKey = process.env.PUBG_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'PUBG_API_KEY lipseste pe server' });
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  try {
    const fetchRes = await fetch(target.toString(), { headers });

    if (fetchRes.status === 429) {
      const reset = fetchRes.headers.get('x-ratelimit-reset');
      const waitSec = reset ? Math.max(1, Math.ceil(Number(reset) - Date.now() / 1000)) : 10;
      res.setHeader('Retry-After', String(Math.min(waitSec, 60)));
      return res.status(429).json({ error: 'Rate limit' });
    }

    const data = await fetchRes.json();

    // Cache pe CDN-ul Vercel: meciurile si telemetria nu se mai schimba,
    // restul (jucatori, sezoane) se pastreaza 2 minute. Economiseste cereri din limita cheii.
    if (fetchRes.ok) {
      const isImmutable = target.hostname === 'telemetry-cdn.pubg.com' || /\/matches\//.test(target.pathname);
      res.setHeader('Cache-Control', isImmutable
        ? 'public, s-maxage=86400, max-age=3600'
        : 'public, s-maxage=120, max-age=60');
    }

    return res.status(fetchRes.status).json(data);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
