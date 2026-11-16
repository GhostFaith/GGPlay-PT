'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const { isValidMediaUrl } = require('../security');
const { formatStreamCard } = require('../languages');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 32 });

const COTONET_BASE = 'https://cotonetnet-cotonet.hf.space';

/**
 * Extracts video quality (4K, 1080p, 720p) from a stream URL or title string.
 */
function detectQuality(text) {
  const s = String(text || '').toLowerCase();
  if (s.includes('2160p') || s.includes('4k') || s.includes('uhd')) return '4K';
  if (s.includes('1080p') || s.includes('fhd') || s.includes('bluray')) return '1080p';
  if (s.includes('720p') || s.includes('hd')) return '720p';
  if (s.includes('480p') || s.includes('dvdrip')) return '480p';
  return '1080p';
}

/**
 * Fetches PT-PT streams from Cotonet Cloudflare CDN network.
 */
async function getStreams({ type, imdbId, rawId, season, episode, signal }) {
  const streams = [];

  // Determine target identifier for Cotonet
  let targetId = imdbId || rawId;
  if (!targetId) return streams;

  // Cotonet accepts both 'tt1234567' and 'cotonet:tt1234567'
  const isSeries = type === 'series' || Boolean(season && episode);
  const pathType = isSeries ? 'series' : 'movie';
  const queryParam = isSeries ? `${targetId}:${season || 1}:${episode || 1}` : targetId;

  try {
    const res = await axios.get(`${COTONET_BASE}/stream/${pathType}/${queryParam}.json`, {
      timeout: 4500,
      signal,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    if (res.data && Array.isArray(res.data.streams) && res.data.streams.length > 0) {
      for (const st of res.data.streams) {
        if (!st || !st.url || !isValidMediaUrl(st.url)) continue;

        // Extract filename from URL
        let filename = '';
        try {
          const decoded = decodeURIComponent(st.url);
          filename = decoded.split('/').pop() || '';
        } catch {
          filename = st.url.split('/').pop() || '';
        }

        const quality = detectQuality(filename || st.title);
        const card = formatStreamCard({
          quality,
          isPtPt: true,
          isNational: false,
          streamType: 'HTTP CDN Direto',
          audio: '🇵🇹 Áudio: Português de Portugal (PT-PT)',
          provider: 'Cotonet Cloud',
          filename
        });

        streams.push({
          name: card.name,
          title: card.title,
          url: st.url,
          behaviorHints: {
            notWebReady: false
          }
        });
      }
    }
  } catch (err) {
    // Graceful error handling
  }

  return streams;
}

module.exports = {
  name: 'Cotonet PT-PT',
  getStreams
};
