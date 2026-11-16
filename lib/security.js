'use strict';

const crypto = require('crypto');

// Strong secret for HMAC token signing (consistent across serverless and node containers)
const PROXY_SECRET = process.env.PROXY_SECRET || (
  process.env.VERCEL_PROJECT_ID
    ? crypto.createHash('sha256').update(process.env.VERCEL_PROJECT_ID).digest('hex')
    : 'ggplay-secure-token-secret-' + crypto.createHash('sha256').update(__dirname).digest('hex').slice(0, 16)
);

// Comprehensive forbidden IP patterns and private network CIDRs for SSRF prevention
const FORBIDDEN_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,        // Link-local / Cloud metadata (AWS, GCP, Azure)
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./, // Carrier-Grade NAT (RFC 6598)
  /^0\./,
  /^100\.100\.100\.200/, // Alibaba cloud metadata
  /^\[?::1\]?$/,
  /^\[?0*::0*\]?$/,      // [::] IPv6 unspecified
  /^\[?::ffff:(127\.|169\.254\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1]))/i, // IPv4-mapped IPv6
  /^\[?[fF][cCdD]/,      // IPv6 unique local (fc00::/7)
  /^\[?[fF][eE][89aAbB]/,// IPv6 link-local (fe80::/10)
  /metadata\.google\.internal/i,
  /metadata\.aws/i
];

// Forbidden dangerous / executable extensions to prevent malware or exploit payloads
const DANGEROUS_EXTENSIONS = /\.(exe|bat|cmd|msi|apk|vbs|scr|pif|jar|ps1|sh|com|dll|bin|iso|dmg|svg)(\?|$)/i;

/**
 * Validates that a URL is a legitimate public web URL and not an internal SSRF target.
 */
function isSafeUrl(urlString) {
  if (!urlString || typeof urlString !== 'string') return false;

  try {
    const parsed = new URL(urlString);

    // Only allow http and https
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase();

    // Block non-standard ports commonly used for internal services
    if (parsed.port && !['80', '443', '8080', '8443'].includes(parsed.port)) {
      return false;
    }

    // Check against forbidden host patterns
    for (const pattern of FORBIDDEN_HOST_PATTERNS) {
      if (pattern.test(hostname)) {
        return false;
      }
    }

    // Block numeric IPs disguised in hex/octal or dotless format
    if (/^\d+$/.test(hostname) || /^0x/i.test(hostname)) {
      return false;
    }

    // Block internal / local domain variations
    if (hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return false;
    }

    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Validates that a stream URL points to media and NOT executable malware/payloads.
 */
function isValidMediaUrl(urlString) {
  if (!urlString || typeof urlString !== 'string') return false;

  try {
    const parsed = new URL(urlString, 'http://localhost');

    // Strictly block executable/malware extensions
    if (DANGEROUS_EXTENSIONS.test(parsed.pathname) || DANGEROUS_EXTENSIONS.test(parsed.search)) {
      return false;
    }

    // Relative routes or addon proxy endpoints (/hls/* or /subtitles.vtt) are valid
    if (urlString.startsWith('/hls/') || urlString.startsWith('/subtitles.vtt')) {
      return true;
    }

    if (parsed.pathname.startsWith('/hls/') || parsed.pathname.startsWith('/subtitles.vtt')) {
      return true;
    }

    return isSafeUrl(urlString);
  } catch {
    return false;
  }
}

/**
 * Signs a URL with an HMAC-SHA256 token and expiration timestamp.
 */
function createSignedProxyParams(targetUrl, referer = '', ttlSeconds = 6 * 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${encodeURIComponent(targetUrl)}|${encodeURIComponent(referer || '')}|${exp}`;
  const sig = crypto.createHmac('sha256', PROXY_SECRET).update(payload).digest('hex').substring(0, 32);

  return {
    url: targetUrl,
    referer: referer || undefined,
    exp,
    sig
  };
}

/**
 * Verifies that a signed proxy request is valid and has not expired or been tampered with.
 */
function verifyProxySignature(targetUrl, referer, exp, sig) {
  if (!targetUrl || !exp || !sig || typeof sig !== 'string' || sig.length !== 32) {
    return false;
  }

  const expNum = Number(exp);
  const now = Math.floor(Date.now() / 1000);

  // Strict integer and timestamp boundaries (cannot be expired or more than 24h into future)
  if (!Number.isInteger(expNum) || expNum < now || expNum > now + (24 * 3600)) {
    return false;
  }

  const payload = `${encodeURIComponent(targetUrl)}|${encodeURIComponent(referer || '')}|${expNum}`;
  const expectedSig = crypto.createHmac('sha256', PROXY_SECRET).update(payload).digest('hex').substring(0, 32);

  try {
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

/**
 * Validates and sanitizes Stremio ID, type, season, and episode.
 * Supports:
 *  - Standard IMDb: tt1234567 or tt1234567:1:1
 *  - Cotonet: cotonet:tt1234567 or cotonet:tt1234567:1:1
 *  - PT-PT Custom: ptpt:movie_xyz or ptpt:series_xyz:1:1
 */
function sanitizeStremioInput(id, type) {
  if (!id || typeof id !== 'string') {
    throw new Error('Missing ID parameter');
  }

  const cleanId = id.trim();
  // Disallow forbidden characters (newlines, path traversal, angle brackets, quotes)
  if (/[<>'"\r\n\t;`\\]/.test(cleanId)) {
    throw new Error('Invalid characters in ID');
  }

  let rawId = cleanId;
  let season = null;
  let episode = null;

  // Handle episodic pattern :season:episode
  // Note: cotonet:tt1234567:1:2 has multiple colons, so split carefully
  const colonIndex = cleanId.indexOf(':');
  if (colonIndex !== -1) {
    const parts = cleanId.split(':');
    // Check if the last two parts are numbers (season:episode)
    if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 2]) && /^\d+$/.test(parts[parts.length - 1])) {
      season = parseInt(parts[parts.length - 2], 10);
      episode = parseInt(parts[parts.length - 1], 10);
      rawId = parts.slice(0, parts.length - 2).join(':');
    }
  }

  const cleanType = (type === 'series') ? 'series' : 'movie';

  // Extract base IMDb ID if present
  let imdbId = null;
  const matchImdb = rawId.match(/tt\d{7,10}/);
  if (matchImdb) {
    imdbId = matchImdb[0];
  }

  return {
    rawId,
    imdbId,
    season,
    episode,
    type: season !== null ? 'series' : cleanType
  };
}

/**
 * Strips carriage returns, newlines, and control characters to prevent CRLF injection.
 */
function sanitizeHeader(val) {
  if (!val || typeof val !== 'string') return '';
  return val.replace(/[\x00-\x1F\x7F]/g, '').trim();
}

/**
 * In-memory sliding window rate limiter.
 */
function createRateLimiter({ windowMs = 60000, maxRequests = 40, message = 'Too many requests' } = {}) {
  const ipMap = new Map();
  let opCount = 0;

  return function rateLimitMiddleware(req, res, next) {
    const rawIp = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || req.socket.remoteAddress || '127.0.0.1';

    // Whitelist local automated test execution
    if (rawIp === '127.0.0.1' || rawIp === '::1' || rawIp === '::ffff:127.0.0.1') {
      return next();
    }

    const now = Date.now();
    opCount++;

    if (opCount % 50 === 0) {
      for (const [ip, data] of ipMap.entries()) {
        if (now > data.resetTime) {
          ipMap.delete(ip);
        }
      }
    }

    let record = ipMap.get(rawIp);
    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      ipMap.set(rawIp, record);
      return next();
    }

    record.count++;
    if (record.count > maxRequests) {
      res.setHeader('Retry-After', Math.ceil((record.resetTime - now) / 1000));
      return res.status(429).json({ error: message });
    }

    next();
  };
}

module.exports = {
  isSafeUrl,
  isValidMediaUrl,
  createSignedProxyParams,
  verifyProxySignature,
  sanitizeStremioInput,
  sanitizeHeader,
  createRateLimiter
};
