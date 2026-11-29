'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const { isValidMediaUrl } = require('../security');
const { formatStreamCard } = require('../languages');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 32 });

const BASE_URL = 'https://tugaflix.run';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const HEADERS = {
  'User-Agent': USER_AGENT,
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-PT,pt;q=0.9,en;q=0.8',
  'Referer': `${BASE_URL}/`
};

/**
 * Resolves Streamtape embed link to direct playable MP4 URL.
 */
async function resolveStreamtape(embedUrl) {
  try {
    const res = await axios.get(embedUrl, {
      headers: { ...HEADERS, 'Referer': 'https://tuga.best/' },
      timeout: 3500,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const html = res.data;
    if (typeof html !== 'string') return null;

    const m = html.match(/getElementById\(\s*'robotlink'\s*\)\.innerHTML\s*=\s*'([^']*)'\s*\+\s*\(\s*'([^']*)'\s*\)((?:\.substring\(\d+\))*)/);
    if (!m) return null;

    let tail = m[2];
    for (const n of m[3].matchAll(/\d+/g)) {
      tail = tail.substring(Number(n[0]));
    }

    const videoUrl = `https:${m[1]}${tail}&stream=1`.replace(/^https:\/\/\//, 'https://');
    return videoUrl;
  } catch {
    return null;
  }
}

/**
 * Resolves Mixdrop embed link to direct playable MP4 URL.
 */
async function resolveMixdrop(embedUrl) {
  try {
    const res = await axios.get(embedUrl, {
      headers: { ...HEADERS, 'Referer': 'https://tuga.best/' },
      timeout: 3500,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const html = res.data;
    if (typeof html !== 'string') return null;

    // Unpack p,a,c,k,e,d JavaScript
    const match = html.match(/\}\('((?:\\'|[^'])*)',\s*(\d+),\s*(\d+),\s*'((?:\\'|[^'])*)'\.split\('\|'\)/);
    if (!match) return null;

    const p = match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    const a = Number(match[2]);
    const k = match[4].split('|');
    const enc = (c) => (c < a ? '' : enc(Math.floor(c / a))) + ((c %= a) > 35 ? String.fromCharCode(c + 29) : c.toString(36));
    const dict = new Map();
    for (let c = Number(match[3]) - 1; c >= 0; c--) dict.set(enc(c), k[c] || enc(c));
    const unpacked = p.replace(/\b\w+\b/g, (w) => (dict.has(w) ? dict.get(w) : w));

    const wurlMatch = unpacked.match(/MDCore\.wurl\s*=\s*"([^"]+)"/);
    if (!wurlMatch || !wurlMatch[1]) return null;

    let wurl = wurlMatch[1];
    return wurl.startsWith('//') ? `https:${wurl}` : wurl;
  } catch {
    return null;
  }
}

/**
 * Searches Tugaflix for a movie title and extracts stream options.
 */
async function getStreams({ type, imdbId, title, year, signal }) {
  if (!title) return [];
  const streams = [];

  try {
    // Search tugaflix with clean title
    const cleanTitle = title.replace(/[^\w\sÀ-ÿ]/gi, ' ').trim();
    const searchUrl = `${BASE_URL}/filmes/?s=${encodeURIComponent(cleanTitle)}`;

    const searchRes = await axios.get(searchUrl, {
      headers: HEADERS,
      timeout: 4000,
      signal,
      maxRedirects: 3,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const html = searchRes.data;
    if (typeof html !== 'string') return streams;

    // Look for matching poster blocks
    const linkMatches = [...html.matchAll(/href="(https:\/\/tugaflix\.run\/filmes\/[^"]+)"[^>]*>([\s\S]*?)<\/div>/g)];
    if (!linkMatches || linkMatches.length === 0) return streams;

    // Prefer links with VP (Portuguese Version) or exact title match
    let targetPageUrl = null;
    let isVp = false;

    for (const match of linkMatches) {
      const pageUrl = match[1];
      const snippet = match[0];

      if (snippet.includes('/pt.png') || pageUrl.includes('-vp/') || snippet.includes(' VP')) {
        targetPageUrl = pageUrl;
        isVp = true;
        break;
      }
      if (!targetPageUrl) {
        targetPageUrl = pageUrl;
      }
    }

    if (!targetPageUrl) return streams;

    // Fetch detail page
    const detailRes = await axios.get(targetPageUrl, {
      headers: HEADERS,
      timeout: 4000,
      signal,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const detailHtml = detailRes.data;
    if (typeof detailHtml !== 'string') return streams;

    // Extract streamtape or mixdrop iframes / URLs
    const streamtapeMatches = detailHtml.match(/https:\/\/streamtape\.com\/e\/[a-zA-Z0-9_-]+/g) || [];
    const mixdropMatches = detailHtml.match(/https:\/\/(?:mixdrop|mxdrop)\.[a-z]+\/e\/[a-zA-Z0-9_-]+/g) || [];

    // Resolve Streamtape
    for (const stUrl of streamtapeMatches.slice(0, 1)) {
      const directVideo = await resolveStreamtape(stUrl);
      if (directVideo && isValidMediaUrl(directVideo)) {
        const card = formatStreamCard({
          quality: '1080p',
          isPtPt: isVp,
          isNational: false,
          streamType: 'Stream Direto MP4 (Tugaflix)',
          audio: isVp ? '🇵🇹 Áudio: Versão Portuguesa (PT-PT)' : 'Áudio Original',
          provider: 'Tugaflix PT'
        });

        streams.push({
          name: card.name,
          title: card.title,
          url: directVideo,
          behaviorHints: { notWebReady: false }
        });
      }
    }

    // Resolve Mixdrop
    for (const mdUrl of mixdropMatches.slice(0, 1)) {
      const directVideo = await resolveMixdrop(mdUrl);
      if (directVideo && isValidMediaUrl(directVideo)) {
        const card = formatStreamCard({
          quality: '1080p',
          isPtPt: isVp,
          isNational: false,
          streamType: 'Stream Direto MP4 (Tugaflix)',
          audio: isVp ? '🇵🇹 Áudio: Versão Portuguesa (PT-PT)' : 'Áudio Original',
          provider: 'Tugaflix PT'
        });

        streams.push({
          name: card.name,
          title: card.title,
          url: directVideo,
          behaviorHints: { notWebReady: false }
        });
      }
    }
  } catch (err) {
    // Ignore timeout / scraper errors
  }

  return streams;
}

module.exports = {
  name: 'Tugaflix PT',
  getStreams
};
