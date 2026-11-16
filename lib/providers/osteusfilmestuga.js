'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const { isValidMediaUrl, createSignedProxyParams } = require('../security');
const { formatStreamCard } = require('../languages');

const httpAgent = new http.Agent({ keepAlive: true, timeout: 7000 });
const httpsAgent = new https.Agent({ keepAlive: true, timeout: 7000 });

const BASE_URL = 'https://osteusfilmestuga.com';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-PT,pt;q=0.9,en-US;q=0.8'
};

// Known IMDb to Portuguese title mapping for precision
const KNOWN_TITLES = {
  'tt0944834': 'Caçadores de Dragões', // Dragon Hunters (2008)
  'tt0110357': 'O Rei Leão',
  'tt0126029': 'Shrek',
  'tt0298148': 'Shrek 2',
  'tt0413267': 'Shrek o Terceiro',
  'tt0892791': 'Shrek Para Sempre',
  'tt0266543': 'À Procura de Nemo',
  'tt0449088': 'Madagáscar',
  'tt0477348': 'Carros',
  'tt0198781': 'Monstros e Companhia',
  'tt0114709': 'Toy Story - Os Rivais',
  'tt7093904': 'Dragonkeeper - Ping e o Dragão'
};

/**
 * Resolves Streamtape embed to high-speed direct MP4 URL.
 */
async function resolveStreamtape(embedUrl) {
  try {
    const res = await axios.get(embedUrl, {
      headers: { ...HEADERS, 'Referer': BASE_URL },
      timeout: 4500,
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
 * Scrapes Os Teus Filmes Tuga for European Portuguese (PT-PT) animation and movies.
 */
async function getStreams({ type, imdbId, rawId, title, ptTitle, year, season, episode, serverUrl, signal }) {
  try {
    const streams = [];
    const cleanImdb = (imdbId || '').toLowerCase().trim();

    // 1. Determine Search Title
    let searchTitle = KNOWN_TITLES[cleanImdb] || ptTitle;
    if (!searchTitle && title) {
      // Clean title: remove year, symbols, and subtitles
      searchTitle = title
        .replace(/\(\d{4}\)/g, '')
        .replace(/[:\-_/].*$/g, '')
        .trim();
    }

    if (!searchTitle) return [];

    const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(searchTitle)}`;
    const searchRes = await axios.get(searchUrl, {
      headers: HEADERS,
      timeout: 5000,
      signal,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const html = searchRes.data;
    if (typeof html !== 'string') return [];

    // Parse display items
    const candidates = [];
    const itemBoxes = html.split('class="display-item"');

    for (let i = 1; i < itemBoxes.length; i++) {
      const box = itemBoxes[i];
      const linkMatch = box.match(/<a\s+href="([^"]+)"/);
      const titleMatch = box.match(/<h2[^>]*class="entry-title"[^>]*>([^<]+)<\/h2>/) ||
                         box.match(/alt="([^"]+)"/);

      if (linkMatch && titleMatch) {
        const itemUrl = linkMatch[1];
        const itemTitle = titleMatch[1].trim();

        // Check if item matches movie or series type
        if (type === 'series' && !itemUrl.includes('/series/')) continue;
        if (type === 'movie' && itemUrl.includes('/series/')) continue;

        candidates.push({ url: itemUrl, title: itemTitle });
      }
    }

    if (candidates.length === 0) return [];

    // Pick best match (exact or first candidate)
    let best = candidates[0];
    const targetNorm = searchTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const c of candidates) {
      const cNorm = c.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cNorm.includes(targetNorm) || targetNorm.includes(cNorm)) {
        best = c;
        break;
      }
    }

    // Fetch movie/series details page
    const pageRes = await axios.get(best.url, {
      headers: HEADERS,
      timeout: 5000,
      signal,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const pageHtml = pageRes.data;
    if (typeof pageHtml !== 'string') return [];

    // Extract post ID
    const postMatch = pageHtml.match(/data-post=['"](\d+)['"]/);
    if (!postMatch) return [];
    const postId = postMatch[1];

    // Extract available player numbers
    const numeMatches = [...pageHtml.matchAll(/data-nume=['"](\d+)['"]/g)].map(m => m[1]);
    const uniqueNumes = [...new Set(numeMatches)].filter(n => n !== 'fake');

    const mvType = type === 'series' ? 'tv' : 'mv';

    // Resolve available player options
    for (const nume of uniqueNumes.slice(0, 3)) {
      try {
        const playerApi = `${BASE_URL}/wp-json/zetaplayer/v2/${postId}/${mvType}/${nume}`;
        const pRes = await axios.get(playerApi, {
          headers: { ...HEADERS, 'Referer': best.url },
          timeout: 4000,
          signal,
          validateStatus: s => s === 200
        });

        const embedHtml = pRes.data?.embed_url || '';
        const iframeMatch = embedHtml.match(/src=["']([^"']+)["']/);
        if (!iframeMatch) continue;

        const embedUrl = iframeMatch[1].replace(/\\\//g, '/');

        if (embedUrl.includes('streamtape')) {
          const directUrl = await resolveStreamtape(embedUrl);
          if (directUrl && isValidMediaUrl(directUrl)) {
            // Direct high-speed CDN Stream
            const directCard = formatStreamCard({
              quality: '1080p',
              isPtPt: true,
              isFastLoad: true,
              streamType: 'HTTP CDN Direto (Os Teus Filmes Tuga)',
              audio: '🇵🇹 Áudio: Português (PT-PT / Dobrado)',
              provider: 'Os Teus Filmes Tuga',
              server: `Player ${nume}`
            });

            streams.push({
              name: directCard.name,
              title: directCard.title,
              url: directUrl,
              behaviorHints: {
                notWebReady: false
              }
            });
          }
        }
      } catch {
        // Individual player failure ignored
      }
    }

    return streams;
  } catch {
    return [];
  }
}

module.exports = {
  name: 'Os Teus Filmes Tuga',
  getStreams
};
