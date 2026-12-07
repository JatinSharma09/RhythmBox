/**
 * Vercel Serverless Function: JioSaavn API Edge Proxy
 * Proxies client requests to avoid direct third-party origin dependencies,
 * adds edge caching headers (s-maxage=3600, stale-while-revalidate=86400),
 * and handles CORS.
 */

export default async function handler(req, res) {
  // Handle CORS preflight
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const upstreamBase = process.env.SAAVN_API_URL || 'https://saavanapi-mu.vercel.app/api';
    
    // Extract subpath from req.url (e.g., /api/search?query=abc -> /search?query=abc)
    const urlObj = new URL(req.url, 'http://localhost');
    let subpath = urlObj.pathname.replace(/^\/api(\/proxy)?/, '');
    if (!subpath.startsWith('/')) {
      subpath = `/${subpath}`;
    }

    const targetUrl = `${upstreamBase.replace(/\/$/, '')}${subpath}${urlObj.search}`;

    const upstreamRes = await fetch(targetUrl, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'RhythmBox/2.0'
      }
    });

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).json({
        error: `Upstream error: ${upstreamRes.statusText}`,
        status: upstreamRes.status
      });
    }

    const data = await upstreamRes.json();

    // Cache responses at edge for 1 hour, serve stale while revalidating for 24 hours
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(data);
  } catch (error) {
    console.error('Proxy Error:', error);
    return res.status(502).json({
      error: 'Failed to proxy request to upstream service',
      message: error.message
    });
  }
}
