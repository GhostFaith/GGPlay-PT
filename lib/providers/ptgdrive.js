'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const { isValidMediaUrl, createSignedProxyParams } = require('../security');
const { formatStreamCard } = require('../languages');

const httpAgent = new http.Agent({ keepAlive: true, timeout: 6000 });
const httpsAgent = new https.Agent({ keepAlive: true, timeout: 6000 });

const BASE_URL = 'https://pt-pt-gdrive.newptdrive.workers.dev';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'application/json'
};

/**
 * Fetches verified PT-PT animation and movie streams from PTGDrive.
 */
async function getStreams({ type, imdbId, rawId, season, episode, serverUrl, signal }) {
  try {
    const cleanImdb = (imdbId || '').trim();
    if (!cleanImdb || !cleanImdb.startsWith('tt')) return [];

    let endpoint = '';
    if (type === 'movie') {
      endpoint = `${BASE_URL}/stream/movie/${cleanImdb}.json`;
    } else if (type === 'series') {
      const s = season || 1;
      const e = episode || 1;
      endpoint = `${BASE_URL}/stream/series/${cleanImdb}:${s}:${e}.json`;
    } else {
      return [];
    }

    const res = await axios.get(endpoint, {
      headers: HEADERS,
      timeout: 5000,
      signal,
      httpAgent,
      httpsAgent,
      validateStatus: s => s === 200
    });

    const data = res.data;
    if (!data || !Array.isArray(data.streams) || data.streams.length === 0) {
      return [];
    }

    const streams = [];

    for (const st of data.streams) {
      if (!st || !st.url || !isValidMediaUrl(st.url)) continue;

      const desc = st.description || '';
      const isPtPt = desc.includes('Português') || desc.includes('Portugal') || desc.includes('🇵🇹');
      const is4k = desc.includes('4K') || desc.includes('2160');
      const is1080 = desc.includes('1080p') || (!is4k && !desc.includes('720p'));
      const is720 = desc.includes('720p');

      let quality = '1080p';
      if (is4k) quality = '4k';
      else if (is720) quality = '720p';

      const filename = st.behaviorHints?.filename || '';

      const card = formatStreamCard({
        quality,
        isPtPt,
        isFastLoad: true,
        streamType: 'HTTP CDN Direto (PTGDrive)',
        audio: '🇵🇹 Áudio: Português (PT-PT / Dobrado)',
        provider: 'PTGDrive',
        filename,
        server: 'Cloudflare Edge'
      });

      // 1. Direct High-Speed Stream
      streams.push({
        name: card.name,
        title: card.title,
        url: st.url,
        behaviorHints: {
          notWebReady: false,
          videoSize: st.behaviorHints?.videoSize,
          filename: st.behaviorHints?.filename
        }
      });
    }

    return streams;
  } catch {
    return [];
  }
}

module.exports = {
  name: 'PTGDrive',
  getStreams
};
