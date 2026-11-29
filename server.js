'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const manifest = require('./manifest');
const { parseStremioId, resolveMetadata } = require('./lib/metadata');
const { getCatalog } = require('./lib/catalogs');
const { aggregateStreams } = require('./lib/providers');
const { handlePlaylist, handleKey, handleSegment, handleSubtitle } = require('./lib/proxy');
const { createRateLimiter, sanitizeStremioInput } = require('./lib/security');
const cache = require('./lib/cache');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 7000;

// Trust reverse proxies (Vercel, Render, Cloudflare)
app.set('trust proxy', 1);

// Resolve server base URL safely
function getServerBase(req) {
  if (process.env.SERVER_URL) {
    return process.env.SERVER_URL.replace(/\/$/, '');
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '');
  }
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const reqHost = req ? req.get('host') : null;
  const rawHost = reqHost || vercelHost || `127.0.0.1:${PORT}`;
  const host = String(rawHost).replace(/[^a-zA-Z0-9\.\-:]/g, '');
  const isHttps = req ? (req.secure || req.headers['x-forwarded-proto'] === 'https') : Boolean(vercelHost || process.env.RENDER_EXTERNAL_URL);
  const protocol = isHttps ? 'https' : 'http';
  return `${protocol}://${host}`;
}

// Global middlewares
app.use(cors({ origin: '*' }));
app.use(express.json());

// In-memory rate limiters
const streamRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 50,
  message: 'Demasiados pedidos de stream. Por favor aguarde um momento.'
});
const proxyRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 200,
  message: 'Demasiados pedidos de proxy.'
});

app.use('/stream/', streamRateLimiter);
app.use('/hls/', proxyRateLimiter);
app.use('/video-proxy', proxyRateLimiter);
app.use('/subtitles.vtt', proxyRateLimiter);

// Security & Privacy Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Privacy: Prevent web crawler indexing of dynamic streaming routes
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send('User-agent: *\nDisallow: /stream/\nDisallow: /hls/\n');
});

// 1. Addon Manifest Route
app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');

  const serverUrl = getServerBase(req);
  res.json({
    ...manifest,
    logo: `${serverUrl}/logo.png`,
    background: `${serverUrl}/background.jpg`
  });
});

// Helper to parse Stremio catalog extra string (e.g. search=nemo&skip=100)
function parseExtra(extraStr) {
  const extra = {};
  if (!extraStr) return extra;
  const parts = extraStr.split('&');
  for (const p of parts) {
    const idx = p.indexOf('=');
    if (idx !== -1) {
      const k = decodeURIComponent(p.substring(0, idx));
      const v = decodeURIComponent(p.substring(idx + 1));
      extra[k] = v;
    }
  }
  return extra;
}

// 2. Addon Catalog Route: /catalog/:type/:id.json & /catalog/:type/:id/:extra.json
async function handleCatalogRoute(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'max-age=300, public');

  const { type, id, extra: extraParam } = req.params;
  const queryExtra = {
    search: req.query.search || '',
    genre: req.query.genre || '',
    skip: req.query.skip || '0'
  };

  const pathExtra = extraParam ? parseExtra(extraParam.replace(/\.json$/, '')) : {};
  const mergedExtra = { ...queryExtra, ...pathExtra };

  try {
    const metas = await getCatalog(id, type, mergedExtra);
    return res.json({ metas: metas || [] });
  } catch (err) {
    return res.json({ metas: [] });
  }
}

app.get('/catalog/:type/:id.json', handleCatalogRoute);
app.get('/catalog/:type/:id/:extra.json', handleCatalogRoute);

// 3. Addon Meta Route: /meta/:type/:id.json
app.get('/meta/:type/:id.json', async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'max-age=3600, public');

  const { type, id } = req.params;

  try {
    const meta = await resolveMetadata(id, type);
    return res.json({ meta: meta || null });
  } catch (err) {
    return res.json({ meta: null });
  }
});

// 4. Addon Stream Route: /stream/:type/:id.json
app.get('/stream/:type/:id.json', async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'max-age=120, public');

  const { type, id } = req.params;
  const serverUrl = getServerBase(req);
  const bypassCache = req.query.nocache === '1' || req.headers['cache-control']?.includes('no-cache');

  try {
    const parsed = sanitizeStremioInput(id, type);
    const cacheKey = `stream:${parsed.rawId}:${parsed.type}:${parsed.season || ''}:${parsed.episode || ''}`;

    const fetchStreams = async () => {
      // Step 1: Resolve metadata (Title, TMDB ID, Year)
      const meta = await resolveMetadata(parsed.rawId, parsed.type);

      let cleanTitle = meta?.name || '';
      let cleanYear = meta?.year ? String(meta.year) : '';

      const ym = cleanTitle.match(/\((\d{4})\)/);
      if (ym && !cleanYear) {
        cleanYear = ym[1];
      }
      cleanTitle = cleanTitle.replace(/\(\d{4}\)/g, '').trim();

      let ptTitle = cleanTitle;
      let origTitle = cleanTitle;
      if (cleanTitle.includes('/')) {
        const parts = cleanTitle.split('/').map(p => p.trim());
        ptTitle = parts[0]; // e.g. "Caçadores de Dragões"
        origTitle = parts[1] || parts[0]; // e.g. "Dragon Hunters"
        cleanTitle = ptTitle;
      }

      // Step 2: Fetch streams from providers
      const foundStreams = await aggregateStreams({
        type: parsed.type,
        rawId: parsed.rawId,
        imdbId: parsed.imdbId,
        title: cleanTitle,
        ptTitle,
        originalTitle: origTitle,
        year: cleanYear,
        season: parsed.season,
        episode: parsed.episode,
        serverUrl
      });

      return foundStreams;
    };

    let streams;
    if (bypassCache) {
      streams = await fetchStreams();
      cache.set(cacheKey, streams, 60000);
    } else {
      streams = await cache.getOrFetch(cacheKey, fetchStreams, parseInt(process.env.CACHE_TTL_MS, 10) || 120000);
    }

    return res.json({ streams: streams || [] });
  } catch (err) {
    return res.json({ streams: [] });
  }
});

// 5. Protected HLS Proxy Routes (SSRF validation + HMAC signature)
app.get('/hls/manifest.m3u8', async (req, res) => {
  const serverUrl = getServerBase(req);
  return handlePlaylist(req, res, serverUrl);
});

app.get('/hls/key', async (req, res) => {
  return handleKey(req, res);
});

app.get('/hls/segment.ts', async (req, res) => {
  return handleSegment(req, res);
});

app.get('/video-proxy', async (req, res) => {
  return handleSegment(req, res);
});

// 6. Subtitle Proxy Route (Protected with SSRF validation, WebVTT formatting & CORS)
app.get('/subtitles.vtt', async (req, res) => {
  return handleSubtitle(req, res);
});
app.options('/subtitles.vtt', async (req, res) => {
  return handleSubtitle(req, res);
});

// 7. Status Route
app.get('/status', (req, res) => {
  res.json({
    status: 'online',
    addon: manifest.name,
    version: manifest.version,
    activeCatalogs: manifest.catalogs.map(c => c.name),
    providers: [
      'Cotonet PT-PT Cloud (Direct CDN)',
      'Vidlink Network',
      'Videasy Network',
      'Cinejoy Multi-CDN',
      'VixSrc Network',
      'DirectWeb Open Cinema'
    ],
    protocol: 'pure-http'
  });
});

// Start listening if run directly
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`  ${manifest.name} v${manifest.version}`);
    console.log(`=======================================================`);
    console.log(`  Web Panel:      http://127.0.0.1:${PORT}`);
    console.log(`  Manifest URL:   http://127.0.0.1:${PORT}/manifest.json`);
    console.log(`  Stremio Link:   stremio://127.0.0.1:${PORT}/manifest.json`);
    console.log(`=======================================================`);
  });
}

module.exports = app;
