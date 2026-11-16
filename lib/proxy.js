'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const { isSafeUrl, isValidMediaUrl, createSignedProxyParams, verifyProxySignature, sanitizeHeader } = require('./security');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });

const PROXY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MOVIEBOX_UA = 'com.community.mbox.in/50020130 (Linux; U; Android 14; en_US; Pixel 8; Build/UD1A.230803.041; Cronet/145.0.7582.0)';

/**
 * Validates proxy request security (SSRF protection and cryptographic signature check).
 */
function validateProxyRequest(req) {
  const targetUrl = req.query.url;
  const referer = req.query.referer || '';
  const exp = req.query.exp;
  const sig = req.query.sig;

  if (!targetUrl || typeof targetUrl !== 'string') {
    return { ok: false, status: 400, message: 'Missing url parameter' };
  }

  // 1. SSRF & Protocol Safety Check + Malware/Executable URL check
  if (!isSafeUrl(targetUrl) || !isValidMediaUrl(targetUrl)) {
    return { ok: false, status: 403, message: 'Forbidden target URL (SSRF or unsafe extension)' };
  }

  if (referer && !isSafeUrl(referer)) {
    return { ok: false, status: 403, message: 'Forbidden referer URL' };
  }

  // 2. Cryptographic signature verification
  if (!sig || !exp || !verifyProxySignature(targetUrl, referer, exp, sig)) {
    return { ok: false, status: 403, message: 'Invalid, missing, or expired proxy signature' };
  }

  return { ok: true, targetUrl, referer };
}

/**
 * Handles HLS Master & Media Playlists (.m3u8), rewriting key/segment URLs with HMAC signatures.
 */
async function handlePlaylist(req, res, serverUrl) {
  const check = validateProxyRequest(req);
  if (!check.ok) {
    return res.status(check.status).send(check.message);
  }

  const { targetUrl, referer } = check;

  try {
    const cleanReferer = sanitizeHeader(referer);
    const headers = {
      'User-Agent': PROXY_UA,
      'Accept': '*/*'
    };

    if (cleanReferer) {
      headers['Referer'] = cleanReferer;
      try {
        headers['Origin'] = new URL(cleanReferer).origin;
      } catch (e) {}
    }

    const cleanTargetUrl = targetUrl.split('#')[0];
    const baseTargetUrl = new URL(targetUrl);

    const upstream = await axios.get(cleanTargetUrl, {
      headers,
      timeout: 10000,
      responseType: 'text',
      maxContentLength: 10 * 1024 * 1024,
      maxBodyLength: 10 * 1024 * 1024,
      maxRedirects: 0,
      httpAgent,
      httpsAgent,
      validateStatus: s => s < 400
    });

    res.set('Content-Type', 'application/vnd.apple.mpegurl');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.set('Access-Control-Allow-Headers', '*');
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');

    const manifestText = upstream.data;
    const lines = manifestText.split('\n');
    let nextIsVariantPlaylist = false;

    const rewritten = lines.map(line => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      if (trimmed.startsWith('#EXT-X-STREAM-INF:')) {
        nextIsVariantPlaylist = true;
        return line;
      }

      // 1. Rewrite AES-128 key URIs
      if (trimmed.startsWith('#EXT-X-KEY:')) {
        return line.replace(/URI=["']([^"']+)["']/i, (match, keyUri) => {
          let absKeyUrl = keyUri;
          if (!keyUri.startsWith('http')) {
            absKeyUrl = new URL(keyUri, baseTargetUrl).href;
          }
          if (!isSafeUrl(absKeyUrl)) return match;
          const signed = createSignedProxyParams(absKeyUrl, cleanReferer || targetUrl);
          const proxiedKeyUrl = `${serverUrl}/hls/key?url=${encodeURIComponent(signed.url)}&referer=${encodeURIComponent(signed.referer || '')}&exp=${signed.exp}&sig=${signed.sig}`;
          return `URI="${proxiedKeyUrl}"`;
        });
      }

      // 2. Rewrite Audio & Subtitle rendition URIs
      if (trimmed.startsWith('#EXT-X-MEDIA:')) {
        return line.replace(/URI=["']([^"']+)["']/i, (match, mediaUri) => {
          let absMediaUrl = mediaUri;
          if (!mediaUri.startsWith('http')) {
            absMediaUrl = new URL(mediaUri, baseTargetUrl).href;
          }
          if (!isSafeUrl(absMediaUrl)) return match;

          const isSubtitleMedia = /TYPE=SUBTITLES/i.test(line);
          const signed = createSignedProxyParams(absMediaUrl, cleanReferer || targetUrl);
          const route = isSubtitleMedia ? '/subtitles.vtt' : '/hls/manifest.m3u8';
          const proxiedMediaUrl = `${serverUrl}${route}?url=${encodeURIComponent(signed.url)}&referer=${encodeURIComponent(signed.referer || '')}&exp=${signed.exp}&sig=${signed.sig}`;
          return `URI="${proxiedMediaUrl}"`;
        });
      }

      // 3. Skip comments
      if (trimmed.startsWith('#')) {
        return line;
      }

      // 4. Playlist or segment URI line
      let absUrl = trimmed;
      if (!trimmed.startsWith('http')) {
        absUrl = new URL(trimmed, baseTargetUrl).href;
      }

      if (!isSafeUrl(absUrl)) return line;

      const isSubPlaylist = nextIsVariantPlaylist || absUrl.includes('.m3u8') || absUrl.includes('/playlist');
      nextIsVariantPlaylist = false;

      const signed = createSignedProxyParams(absUrl, cleanReferer || targetUrl);

      if (isSubPlaylist) {
        return `${serverUrl}/hls/manifest.m3u8?url=${encodeURIComponent(signed.url)}&referer=${encodeURIComponent(signed.referer || '')}&exp=${signed.exp}&sig=${signed.sig}`;
      } else {
        // Direct segment URL from CDN (zero bandwidth on Vercel)
        return absUrl;
      }
    });

    return res.send(rewritten.join('\n'));
  } catch (err) {
    return res.status(502).send('Error proxying HLS playlist: ' + (err.message || 'Upstream error'));
  }
}

/**
 * Handles AES-128 HLS key fetching.
 */
async function handleKey(req, res) {
  const check = validateProxyRequest(req);
  if (!check.ok) {
    return res.status(check.status).send(check.message);
  }

  const { targetUrl, referer } = check;

  try {
    const cleanReferer = sanitizeHeader(referer);
    let ua = PROXY_UA;
    if (targetUrl.includes('hakunaymatata.com') || targetUrl.includes('inmoviebox.com')) {
      ua = MOVIEBOX_UA;
    }
    const headers = { 'User-Agent': ua };
    if (cleanReferer) {
      headers['Referer'] = cleanReferer;
      try {
        headers['Origin'] = new URL(cleanReferer).origin;
      } catch (e) {}
    }

    const upstream = await axios.get(targetUrl, {
      headers,
      timeout: 8000,
      responseType: 'arraybuffer',
      maxContentLength: 64 * 1024,
      httpAgent,
      httpsAgent,
      validateStatus: s => s < 400
    });

    res.set('Content-Type', 'application/octet-stream');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=3600');
    return res.send(upstream.data);
  } catch (err) {
    return res.status(502).send('Error proxying HLS key');
  }
}

/**
 * Zero-Bandwidth Segment / Video Proxy Handler for Vercel Serverless.
 * Performs an HTTP 307 Temporary Redirect to the upstream CDN URL.
 * Guarantees that 0 bytes of video media pass through Vercel, protecting
 * bandwidth quotas (10GB-100GB limits) and avoiding serverless timeout errors.
 */
async function handleSegment(req, res) {
  const check = validateProxyRequest(req);
  if (!check.ok) {
    return res.status(check.status).send(check.message);
  }

  const { targetUrl } = check;

  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'public, max-age=86400');
  return res.redirect(307, targetUrl);
}

/**
 * Proxies WebVTT subtitles, converting SRT if necessary and setting CORS.
 */
async function handleSubtitle(req, res) {
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.set('Access-Control-Allow-Headers', '*');
    return res.sendStatus(204);
  }

  const check = validateProxyRequest(req);
  if (!check.ok) {
    return res.status(check.status).send(check.message);
  }

  const { targetUrl, referer } = check;

  try {
    const cleanReferer = sanitizeHeader(referer);
    const headers = { 'User-Agent': PROXY_UA, 'Accept': '*/*' };
    if (cleanReferer) headers['Referer'] = cleanReferer;

    const upstream = await axios.get(targetUrl, {
      headers,
      timeout: 8000,
      responseType: 'text',
      maxContentLength: 5 * 1024 * 1024,
      httpAgent,
      httpsAgent,
      validateStatus: s => s < 400
    });

    let body = upstream.data;
    if (typeof body !== 'string') {
      body = body.toString('utf8');
    }

    // Convert SRT to WebVTT if missing WEBVTT header
    if (!body.trim().startsWith('WEBVTT')) {
      body = 'WEBVTT\n\n' + body.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    }

    res.set('Content-Type', 'text/vtt; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=86400');
    return res.send(body);
  } catch (err) {
    return res.status(502).send('Error proxying subtitles');
  }
}

module.exports = {
  validateProxyRequest,
  handlePlaylist,
  handleKey,
  handleSegment,
  handleSubtitle
};
