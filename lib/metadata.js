'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const cache = require('./cache');
const { sanitizeStremioInput } = require('./security');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 32 });

const CINEMETA_URL = 'https://v3-cinemeta.strem.io/meta';
const COTONET_BASE = 'https://cotonetnet-cotonet.hf.space';

/**
 * Resolves metadata for movies or series.
 */
async function resolveMetadata(rawId, type = 'movie') {
  const parsed = sanitizeStremioInput(rawId, type);
  const cacheKey = `meta:${parsed.rawId}:${parsed.type}`;

  const cached = cache.get(cacheKey);
  if (cached && cached.name) {
    return cached;
  }

  // 1. If it's a cotonet ID or has IMDb ID, try Cotonet's meta first
  let cotonetMeta = null;
  const targetCotonetId = parsed.rawId.startsWith('cotonet:') ? parsed.rawId : (parsed.imdbId ? `cotonet:${parsed.imdbId}` : parsed.rawId);
  const cotonetType = parsed.type === 'series' ? 'series' : 'movie';

  try {
    const res = await axios.get(`${COTONET_BASE}/meta/${cotonetType}/${targetCotonetId}.json`, {
      timeout: 3500,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });
    if (res.data && res.data.meta) {
      cotonetMeta = res.data.meta;
    }
  } catch (err) {
    // Ignore cotonet meta timeout/fail
  }

  // 2. Fetch Cinemeta for international metadata if IMDb ID is available
  let cinemetaMeta = null;
  if (parsed.imdbId) {
    try {
      const cinemetaType = parsed.type === 'series' ? 'series' : 'movie';
      const res = await axios.get(`${CINEMETA_URL}/${cinemetaType}/${parsed.imdbId}.json`, {
        timeout: 3500,
        headers: { 'User-Agent': 'GGPlayPT-Stremio/1.0' },
        httpAgent,
        httpsAgent,
        validateStatus: s => s === 200
      });
      if (res.data && res.data.meta) {
        cinemetaMeta = res.data.meta;
      }
    } catch (err) {
      // Ignore cinemeta fail
    }
  }

  // Merge metadata, preferring Portuguese titles/descriptions from Cotonet when available
  const base = cotonetMeta || cinemetaMeta || {};
  const meta = {
    id: parsed.rawId,
    type: parsed.type,
    name: cotonetMeta?.name || cinemetaMeta?.name || 'Filme/Série PT-PT',
    description: cotonetMeta?.description || cinemetaMeta?.description || 'Conteúdo disponível com dobragem ou legendas em Português de Portugal.',
    poster: cotonetMeta?.poster || cinemetaMeta?.poster || '',
    background: cotonetMeta?.background || cinemetaMeta?.background || '',
    year: cotonetMeta?.year || cinemetaMeta?.year || (cinemetaMeta?.releaseInfo?.match(/\d{4}/)?.[0] || ''),
    genres: cotonetMeta?.genres || cinemetaMeta?.genres || ['Animação', 'PT-PT'],
    imdbRating: cotonetMeta?.imdbRating || cinemetaMeta?.imdbRating || '',
    cast: cotonetMeta?.cast || cinemetaMeta?.cast || [],
    director: cotonetMeta?.director || cinemetaMeta?.director || [],
    videos: cotonetMeta?.videos || cinemetaMeta?.videos || undefined
  };

  // If it's a series and has seasonNumbers but no videos list, generate standard episodes
  if (parsed.type === 'series' && (!meta.videos || meta.videos.length === 0)) {
    const seasons = cotonetMeta?.seasonNumbers || [1];
    const generatedVideos = [];
    for (const season of seasons) {
      for (let ep = 1; ep <= 24; ep++) {
        generatedVideos.push({
          id: `${parsed.rawId}:${season}:${ep}`,
          title: `Episódio ${ep}`,
          season: season,
          episode: ep,
          released: new Date().toISOString()
        });
      }
    }
    meta.videos = generatedVideos;
  }

  cache.set(cacheKey, meta, 24 * 60 * 60 * 1000); // 24h cache
  return meta;
}

module.exports = {
  resolveMetadata
};
